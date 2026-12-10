import os
import asyncio
import random
import time
import math
import logging
from datetime import datetime, timezone, timedelta
try:
    from zoneinfo import ZoneInfo
except ImportError:
    ZoneInfo = None
from threading import Thread, Lock
from uuid import uuid4
from flask import Flask, render_template, jsonify, request, session
from flask.json.provider import DefaultJSONProvider
from flask_socketio import SocketIO, emit
from bson import ObjectId, errors
from pymongo import MongoClient

from config import MONGO_CONNECTION_STRING
from modules.database import initialize_database
from modules.player.core import users_collection, clear_all_player_cache
from pvp.coliseum_event import get_event_status, get_ended_event_ids
from pvp.coliseum_rewards import (
    ensure_active_season,
    finalizar_eventos_encerrados,
    isoformat_utc,
    season_is_expired,
)
from pvp.entry_quota import DAILY_FREE_ENTRIES, consume_daily_entries, get_daily_entry_quota
from modules.webapp_api import webapp_bp
from modules.game_data.skills import SKILL_DATA
from modules.game_data.monsters import MONSTERS_DATA
from modules.game_data.season_pass import adicionar_xp_passe
from eventos_invasao import GerenciadorInvasao
from modules.mob_engine import GerenciadorCacada
from modules import player_manager
from modules.combat.party_engine import obter_grupo_do_jogador, sair_ou_desfazer_grupo
from modules.combat import group_combat_manager as gcm
from modules.social_chat import (
    classificar_destino_mensagem,
    mensagem_global_nao_lida,
    sids_online_do_cla,
)
# from modules.combat.web_battle_manager import WebBattleManager
# pyrefly: ignore [missing-import]
from telegram.ext import Application, CommandHandler
from telegram.error import NetworkError, TimedOut
from config import TELEGRAM_TOKEN
from start_handler import start_command
# ==============================================================================
# 🔇 CONTROLE DE LOGS EXTERNOS
# ==============================================================================
# Mantém o terminal limpo.
# WARNING e ERROR continuam aparecendo quando forem realmente importantes.
# ==============================================================================

logging.getLogger("werkzeug").setLevel(logging.WARNING)

logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

logging.getLogger("telegram").setLevel(logging.WARNING)
logging.getLogger("telegram.ext").setLevel(logging.WARNING)
logging.getLogger("start_handler").setLevel(logging.WARNING)
logging.getLogger("modules.crafting_registry").setLevel(logging.WARNING)
logging.getLogger("engineio").setLevel(logging.WARNING)
logging.getLogger("socketio").setLevel(logging.WARNING)

# 👇 IMPORTS CORRETOS DO NOVO SISTEMA DE PARTY 👇
from modules.combat.party_engine import parties_collection, criar_novo_grupo, adicionar_membro, obter_grupo
from modules.cooldowns import iniciar_turno, aplicar_cooldown
from modules.combat.combat_engine import processar_acao_combate
from modules.game_data.items_consumables import CONSUMABLES_DATA
from modules.player.combat_stats import get_combat_stats_sync, aplicar_combat_stats_no_player
from modules.socket_invites import SocketInviteRegistry

# ==============================================================================
# 🏰 EVENTOS DE DUNGEON
# ==============================================================================
from modules.dungeon_event_service import (
    is_dungeon_event_mob,
    validate_event_mob_owner,
)

# ==============================================================================
# 1. INICIALIZAÇÃO DO MOTOR E REGISTRO DE ROTAS
# ==============================================================================

class MongoJSONProvider(DefaultJSONProvider):
    """
    Permite enviar ObjectId do MongoDB em respostas JSON.
    O ObjectId permanece normal no banco e vira string apenas na resposta.
    """

    def default(self, obj):
        if isinstance(obj, ObjectId):
            return str(obj)

        return super().default(obj)


initialize_database()

app = Flask('')

# JSON global compatível com ObjectId do MongoDB.
app.json = MongoJSONProvider(app)

app.secret_key = os.getenv(
    "FLASK_SECRET_KEY"
)

if not app.secret_key:
    raise RuntimeError(
        "FLASK_SECRET_KEY não configurada."
    )

client = MongoClient(
    MONGO_CONNECTION_STRING
)

# --- REGISTRO DOS BLUEPRINTS ---
app.register_blueprint(webapp_bp)
from modules.portal_auth import portal_auth_bp
from datetime import timedelta
app.register_blueprint(portal_auth_bp)
from modules.app_auth import app_auth_bp
from modules.godot_web import godot_web_bp
app.register_blueprint(app_auth_bp)
app.register_blueprint(godot_web_bp)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax',
                  SESSION_COOKIE_SECURE=os.getenv('ELDORA_COOKIE_SECURE', '1') != '0',
                  PERMANENT_SESSION_LIFETIME=timedelta(days=7))


from rotas.admin import admin_bp
from rotas.passe import passe_bp
from rotas.character import character_bp
from rotas.loja_reino import registrar_loja_reino
from rotas.npc import npc_bp
from rotas.dungeon_events import dungeon_events_bp
from rotas.dynamic_events import dynamic_events_bp
from rotas.autohunt import autohunt_bp

app.register_blueprint(admin_bp)
app.register_blueprint(passe_bp)
app.register_blueprint(character_bp)
app.register_blueprint(npc_bp)
app.register_blueprint(dungeon_events_bp)
app.register_blueprint(dynamic_events_bp)
app.register_blueprint(autohunt_bp)


@app.after_request
def cache_arquivos_estaticos(resposta):
    """Deixa o navegador guardar os arquivos fixos do jogo.

    Cada pedido passa pelo worker da Cloudflare, que tem limite diário. Com
    "no-cache" o navegador baixava os ~116 arquivos de /static/ toda vez que o
    jogo abria. Arquivos com versão (?v=...) ficam 1 dia; sem versão, 1 hora.
    """
    if (
        request.method == 'GET'
        and request.path.startswith('/static/')
        and not request.path.endswith('.html')
        and resposta.status_code in (200, 304)
    ):
        idade = 86400 if request.query_string else 3600
        resposta.headers['Cache-Control'] = f'public, max-age={idade}'
    return resposta


def _legiao_necro_da_ficha(player):
    try:
        from modules.combat import legiao_necromante
        if not legiao_necromante.eh_necromante(player):
            return []
        return legiao_necromante.resumo(legiao_necromante.lista_persistente(player))
    except Exception:
        return []


@app.before_request
def enforce_selected_character_for_player_apis():
    """Bind legacy player-ID API calls to the character selected in this account session."""
    if not request.path.startswith('/api/') or request.path.startswith(('/api/auth/', '/api/app/v1/')):
        return None

    payload = request.get_json(silent=True) or {}
    candidates = []
    sources = (request.view_args or {}, request.args, request.form, payload)
    for source in sources:
        for key in ('user_id', 'char_id', 'jogador_id', 'player_id', 'character_id', 'personagem_id', 'id_personagem', 'id_jogador'):
            value = source.get(key) if hasattr(source, 'get') else None
            if value not in (None, ''):
                candidates.append(str(value))
    if not candidates:
        return None
    if len(set(candidates)) != 1:
        return jsonify(erro='A solicitação contém mais de um personagem.'), 403

    from modules.portal_auth import PlayerSessionError, require_player_identity
    try:
        require_player_identity(candidates[0])
    except PlayerSessionError as exc:
        return jsonify(erro=str(exc)), exc.status_code
    return None

# --- INICIALIZAÇÃO SOCKET E MONGO ---
socketio = SocketIO(
    app,
    cors_allowed_origins="*",
    async_mode="threading",
    logger=False,
    engineio_logger=False
)
conexoes_mapa = {}
url_do_jogo = "https://eldora-rpg.modappmania.workers.dev"

db = client["eldora_bot"]
chat_collection = db["chat_historico"]
# O histórico do chat fica disponível no período de mensagens privadas offline.
# Atualiza o TTL existente sem recriar índices quando a configuração já está certa.
CHAT_RETENCAO_SEGUNDOS = 2592000
for nome_indice, indice in chat_collection.index_information().items():
    if (
        indice.get("key") == [("data_envio", 1)]
        and indice.get("expireAfterSeconds") != CHAT_RETENCAO_SEGUNDOS
    ):
        chat_collection.drop_index(nome_indice)
chat_collection.create_index("data_envio", expireAfterSeconds=CHAT_RETENCAO_SEGUNDOS)
chat_leituras_collection = db["chat_leituras"]
chat_leituras_collection.create_index("char_id", unique=True)

# 📬 NOVA COLEÇÃO: Correios de Eldora (Mensagens Privadas Offline)
# 2592000 segundos = Exatamente 30 dias! Depois disso o Mongo apaga sozinho.
mensagens_offline_col = db["mensagens_offline"]
mensagens_offline_col.create_index("data_envio", expireAfterSeconds=2592000)


def obter_cursor_leitura_chat_global(char_id):
    char_id = str(char_id)
    estado = chat_leituras_collection.find_one({"char_id": char_id})
    cursor = (estado or {}).get("ultimo_id_lido")

    if isinstance(cursor, str):
        try:
            cursor = ObjectId(cursor)
        except Exception:
            cursor = None
    if isinstance(cursor, ObjectId):
        return cursor

    ultima_mensagem = chat_collection.find_one(
        {"alvo": "global"},
        sort=[("_id", -1)],
        projection={"_id": 1},
    )
    # A primeira entrada estabelece a linha de base. Assim, só avisamos sobre
    # mensagens que chegaram depois que o personagem começou a acompanhar o chat.
    cursor = (
        ultima_mensagem["_id"]
        if ultima_mensagem
        else ObjectId.from_datetime(datetime.utcnow())
    )
    chat_leituras_collection.update_one(
        {"char_id": char_id},
        {"$setOnInsert": {"char_id": char_id, "ultimo_id_lido": cursor}},
        upsert=True,
    )
    estado = chat_leituras_collection.find_one({"char_id": char_id}) or {}
    cursor_salvo = estado.get("ultimo_id_lido")
    if isinstance(cursor_salvo, str):
        try:
            cursor_salvo = ObjectId(cursor_salvo)
        except Exception:
            cursor_salvo = None
    return cursor_salvo if isinstance(cursor_salvo, ObjectId) else cursor

sistema_invasao_mapa = GerenciadorInvasao(socketio)

app.config[
    "SISTEMA_INVASAO_MAPA"
] = sistema_invasao_mapa

sistema_cacada = GerenciadorCacada(socketio)
sistema_cacada.app = app
# battle_manager = WebBattleManager(socketio)
app.config['SISTEMA_CACADA'] = sistema_cacada

# ==============================================================================
# 2. ROTAS PRINCIPAIS (TELA INICIAL E QUESTS)
# ==============================================================================

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/login')
def pagina_login():
    handoff_token = request.args.get('google_handoff_token')
    response = app.make_response(render_template('login.html'))
    response.headers['Cache-Control'] = 'no-store'
    if handoff_token is not None or request.args.get('google_handoff') in ('return', 'error'):
        response.headers['Referrer-Policy'] = 'no-referrer'
    return response


# ==============================================================================
# APP INSTALÁVEL (PWA / Android TWA)
# ==============================================================================

@app.route('/sw.js')
def service_worker_app():
    """Service worker na raiz para valer no site todo. Não guarda o jogo em cache."""
    from flask import send_from_directory
    resposta = send_from_directory(app.static_folder, 'sw.js', mimetype='application/javascript', max_age=0)
    resposta.headers['Service-Worker-Allowed'] = '/'
    resposta.headers['Cache-Control'] = 'no-cache'
    return resposta


@app.route('/.well-known/assetlinks.json')
def asset_links_android():
    """Vínculo do app Android (TWA) com o site; o conteúdo fica em static/.well-known/assetlinks.json."""
    from flask import send_from_directory
    pasta = os.path.join(app.static_folder, '.well-known')
    resposta = send_from_directory(pasta, 'assetlinks.json', mimetype='application/json', max_age=300)
    resposta.headers['Access-Control-Allow-Origin'] = '*'
    return resposta


@app.get('/api/pvp/coliseu/status')
def status_coliseu_pvp():
    limite = request.args.get("limite", default=5, type=int)
    limite = max(1, min(limite or 5, 60))
    agenda = get_event_status()
    finalizar_eventos_encerrados(users_collection, duelos_ativos)
    temporada = ensure_active_season(users_collection, duelos_ativos)
    ranking = []
    elos_temporada = []
    participantes_temporada = 0
    registros = []
    placar_evento = []
    try:
        from pvp.season_ranking import build_elo_standings

        numero_temporada = int(temporada.get("numero", 0)) if temporada else 0
        filtro_temporada = {
            "pvp_season_number": numero_temporada,
            "pvp_season_matches": {"$gt": 0},
            "$or": [
                {"character_name": {"$type": "string", "$ne": ""}},
                {"name": {"$type": "string", "$ne": ""}},
                {"nome": {"$type": "string", "$ne": ""}},
            ],
        }
        jogadores_db = users_collection.find(
            filtro_temporada,
            {
                "character_name": 1,
                "name": 1,
                "nome": 1,
                "level": 1,
                "pvp_points": 1,
                "pvp_season_wins": 1,
                "pvp_season_losses": 1,
            },
        )

        registros = [
            {
                "nome": _nome_personagem_db(jogador),
                "id": str(jogador.get("_id") or ""),
                "nivel": _safe_int(jogador.get("level"), 1),
                "pontos": _elo_points(jogador),
                "vitorias": _safe_int(jogador.get("pvp_season_wins"), 0),
                "derrotas": _safe_int(jogador.get("pvp_season_losses"), 0),
            }
            for jogador in jogadores_db
        ]
        elos_temporada, ranking, participantes_temporada = build_elo_standings(registros, ranking_limit=limite)

        placar_event_id = agenda.get("event_id")
        if not agenda.get("active"):
            eventos_encerrados = get_ended_event_ids()
            if eventos_encerrados:
                placar_event_id = eventos_encerrados[0]
        if placar_event_id:
            eventos = list(users_collection.database["coliseu_evento_pvp"].find(
                {"event_id": placar_event_id},
                {"nome": 1, "vitorias": 1, "partidas": 1, "derrotas": 1},
            ))
            eventos.sort(key=lambda doc: (
                -int(doc.get("vitorias", 0) or 0),
                -(int(doc.get("vitorias", 0) or 0) / max(1, int(doc.get("partidas", 0) or 0))),
                int(doc.get("derrotas", 0) or 0),
                str(doc.get("nome", "")).casefold(),
            ))
            placar_evento = [
                {"posicao": i, "nome": doc.get("nome", "Herói"),
                 "vitorias": int(doc.get("vitorias", 0)),
                 "partidas": int(doc.get("partidas", 0))}
                for i, doc in enumerate(eventos, 1)
            ]
    except Exception:
        app.logger.exception("Não foi possível carregar os placares do Coliseu")

    minha_patente = None
    historico_pessoal = None
    personagem_selecionado = str(session.get('portal_character') or '')
    if temporada and ObjectId.is_valid(personagem_selecionado):
        try:
            from modules.portal_auth import PlayerSessionError, require_player_identity
            jogador_atual = require_player_identity(personagem_selecionado)
            numero_temporada = int(temporada.get('numero', 0))
            participou = (
                _safe_int(jogador_atual.get('pvp_season_number'), 0) == numero_temporada
                and _safe_int(jogador_atual.get('pvp_season_matches'), 0) > 0
            )
            from pvp.season_history import build_player_match_history
            try:
                partidas = users_collection.database['coliseu_pvp_partidas'].find(
                    {'jogadores': str(jogador_atual['_id'])},
                    {'jogadores': 1, 'nomes': 1, 'vencedor': 1, 'alteracoes': 1, 'temporada': 1, 'criado_em': 1},
                ).sort('criado_em', -1).limit(10)
                historico_pessoal = build_player_match_history(jogador_atual['_id'], partidas)
                for partida in historico_pessoal:
                    partida['data'] = isoformat_utc(partida.get('data'))
            except Exception:
                app.logger.exception('Não foi possível carregar o histórico pessoal do Coliseu')

            minha_patente = {"participou": participou, "temporada": numero_temporada}
            if participou:
                from pvp.season_ranking import build_player_season_rank, find_player_season_position
                posicao = find_player_season_position(registros, jogador_atual["_id"])
                if posicao:
                    minha_patente.update(posicao)
                minha_patente["patente"] = build_player_season_rank({
                    "nome": _nome_personagem_db(jogador_atual),
                    "nivel": _safe_int(jogador_atual.get("level"), 1),
                    "pontos": _elo_points(jogador_atual),
                    "vitorias": _safe_int(jogador_atual.get("pvp_season_wins"), 0),
                    "derrotas": _safe_int(jogador_atual.get("pvp_season_losses"), 0),
                })
        except PlayerSessionError:
            # O placar público continua disponível mesmo sem uma sessão válida.
            minha_patente = None
            historico_pessoal = None

    return jsonify({
        "evento": agenda,
        "event_id_placar": placar_event_id if "placar_event_id" in locals() else agenda.get("event_id"),
        "temporada": {
            "numero": temporada.get("numero"),
            "inicio": isoformat_utc(temporada.get("inicio")),
            "fim": isoformat_utc(temporada.get("fim")),
            "status": temporada.get("status"),
            "dias": 35,
            "recompensas": {"1": 50, "2": 20, "3": 5},
        } if temporada else None,
        "ranking": ranking,
        "elos_temporada": elos_temporada,
        "participantes_temporada": participantes_temporada,
        "minha_patente": minha_patente,
        "historico_pessoal": historico_pessoal,
        "placar_evento": placar_evento,
    })

@app.route('/api/recent_premium')
def obter_recent_premium():
    try:
        cursor = users_collection.find(
            {"premium_tier": {"$ne": "free"}}, 
            {"character_name": 1, "premium_tier": 1, "_id": 0}
        ).sort("_id", -1).limit(5)
        
        colaboradores = [{"nome": c.get("character_name", "Aventureiro"), "tier": str(c.get("premium_tier", "VIP")).upper()} for c in cursor]
        return jsonify(colaboradores)
    except Exception:
        return jsonify([])

@app.route('/api/eventos_ativos/<user_id>', methods=['GET'])
def api_eventos_ativos_seguro(user_id):
    try:
        eventos = [
            {
                "id": "world_boss",
                "nome": "👹 World Boss",
                "descricao": "A fera está dormindo.",
                "tempo_texto": "⏰ 08h, 14h, 19h e 23h",
                "cor": "#475569",
                "botao_texto": "DORMINDO",
                "funcao_click": "console.log('Boss dormindo')",
                "btn_estilo": "background: #1e293b; border-color: #0f172a; color: #64748b; cursor: not-allowed;"
            }
        ]
        return jsonify(eventos)
    except Exception:
        return jsonify([])

@app.route('/api/quest/completar', methods=['POST'])
def completar_quest():
    try:
        data = request.json
        uid = data.get('user_id')
        qid = data.get('quest_id')

        from modules.missoes import QUESTS_DATA
        if qid in QUESTS_DATA:
            return jsonify({
                "sucesso": False,
                "erro": "Esta missão deve ser entregue pelo registro oficial do NPC, que valida nível, pré-requisitos e objetivos."
            }), 400
        
        player = users_collection.find_one({"_id": ObjectId(uid)})
        
        if player:
            quest_atual = player.get('quests', {}).get(qid, {})
            if quest_atual.get('status') == 'resgatada':
                return jsonify({"sucesso": False, "erro": "A missão já foi paga antes!"})
            
            users_collection.update_one(
                {"_id": ObjectId(uid)},
                {
                    "$set": {f"quests.{qid}.status": "resgatada"},
                    "$inc": {"gold": 100}
                }
            )
            return jsonify({"sucesso": True})
                
        return jsonify({"sucesso": False, "erro": "O servidor não encontrou este personagem pelo ObjectId."})
        
    except Exception as e:
        print("Erro crítico na API de quests:", str(e))
        return jsonify({"sucesso": False, "erro": f"Erro interno: {str(e)}"}), 500
      
@app.route('/api/quest/iniciar', methods=['POST'])
def iniciar_quest():
    try:
        data = request.json
        uid = data.get('user_id')
        qid = data.get('quest_id')
        qdata = data.get('quest_data')

        from modules.missoes import QUESTS_DATA
        if qid in QUESTS_DATA:
            return jsonify({
                "sucesso": False,
                "erro": "Esta missão deve ser aceita pelo registro oficial do NPC."
            }), 400

        if not uid or not qid or not qdata:
            return jsonify({"sucesso": False, "erro": "Dados incompletos enviados ao servidor."}), 400

        player = users_collection.find_one({"_id": ObjectId(uid)})
        
        if player:
            users_collection.update_one(
            {"_id": ObjectId(uid)},
            {"$set": {f"quests.{qid}": qdata}}
            )
            return jsonify({"sucesso": True})
            
        return jsonify({"sucesso": False, "erro": f"Herói com ID {uid} não encontrado!"})
        
    except Exception as e:
        print("Erro ao iniciar quest:", str(e))
        return jsonify({"sucesso": False, "erro": str(e)}), 500

@app.route('/api/player/escolher_classe', methods=['POST'])
def escolher_classe():
    try:
        data = request.json
        user_id = data.get('user_id')
        nova_classe = data.get('nova_classe')

        player = users_collection.find_one({"_id": ObjectId(user_id)})
        if not player:
            return jsonify({"sucesso": False, "erro": "Jogador não encontrado!"})

        if player.get("level", 1) < 5:
            return jsonify({"sucesso": False, "erro": "Você precisa do Nível 5 para o ritual!"})

        from modules.game_data.classes import CLASSES_DATA, get_class_avatar
        nova_classe = str(nova_classe or "").strip().lower()
        dados_classe = CLASSES_DATA.get(nova_classe)

        if not dados_classe:
            return jsonify({"sucesso": False, "erro": "Esta classe não existe nos pergaminhos."})

        classe_atual = str(
            player.get("class_key") or player.get("class") or player.get("classe") or "aventureiro"
        ).strip().lower()
        classe_inicial = classe_atual in ("", "aventureiro", "aprendiz")
        jornada = player.get("quests", {}) or {}
        if (jornada.get("q3_varek_provacao", {}) or {}).get("status") != "resgatada":
            return jsonify({"sucesso": False, "erro": "Conclua a provação da caravana antes do despertar da classe."}), 403
        if nova_classe != "necromante" and not classe_inicial:
            return jsonify({"sucesso": False, "erro": "Seu despertar de classe já foi concluído."}), 409

        if nova_classe == "necromante":
            quests = player.get("quests", {}) or {}
            caravana = quests.get("q3_varek_provacao", {}) or {}
            caminho_revelado = (
                caravana.get("status") == "resgatada"
                and caravana.get("decisao_alma") == "escutar"
                and caravana.get("decisao_foco") == "acolher"
            )
            caminho_epico = (
                (quests.get("q8_selene_eco_das_catacumbas", {}) or {}).get("status") == "resgatada"
            )
            if classe_atual == "necromante":
                return jsonify({"sucesso": False, "erro": "Você já despertou como Necromante."}), 409
            if not caminho_epico and not (caminho_revelado and classe_inicial):
                return jsonify({
                    "sucesso": False,
                    "erro": "Conclua o ritual de Selene ou revele a Centelha na jornada da caravana para despertar como Necromante."
                }), 403

        mods = dados_classe.get("stat_modifiers", {})
        level_atual = player.get("level", 5)
        
        # Fórmula: Base inicial + (Ganhos por level * multiplicador da classe)
        novo_max_hp = int(50 + (level_atual * 10 * mods.get('hp', 1.0)))
        novo_max_mp = int(50 + (level_atual * 5 * mods.get('max_mana', 1.0)))
        
        genero = player.get("gender", "masculino")
        nova_skin = f"{nova_classe}_{genero}" 
        novo_avatar_url = get_class_avatar(nova_classe, genero, "web")

        # 👇 1. Cria os IDs curtos para os cosméticos (Ex: guerreiro_m)
        genero_curto = "f" if genero == "feminino" else "m"
        nova_skin_id = f"{nova_classe}_{genero_curto}"
        novo_avatar_id = f"{nova_classe}_{genero_curto}"

        atualizacao_classe = {
            "class": nova_classe,
            "class_key": nova_classe,
            "skin": nova_skin,
            "avatar": novo_avatar_url,
            "equipped_skin": nova_skin_id,
            "avatar_customizado": novo_avatar_id,
            "max_hp": novo_max_hp,
            "current_hp": novo_max_hp,
            "max_mana": novo_max_mp,
            "current_mp": novo_max_mp,
            "quests.q4_selene_classe.status": "resgatada",
        }

        # Ritual tardio: quem troca outra classe pelo Necromante deixa para trás
        # as habilidades, a evolução e os equipamentos exclusivos da classe
        # antiga (a janela de confirmação mostra a lista antes). O que sai fica
        # guardado em "ritual_classe_anterior".
        ritual_tardio = nova_classe == "necromante" and caminho_epico and not classe_inicial
        if ritual_tardio:
            from modules.ritual_necromante import campos_do_ritual, equipar_habilidade_inicial
            campos_ritual = campos_do_ritual(player)
            atualizacao_classe.update(campos_ritual)
            for campo_skill in ("skills", "skills_desbloqueadas", "database_skills"):
                if campo_skill in campos_ritual:
                    player[campo_skill] = campos_ritual[campo_skill]
            atualizacao_classe["equipped_skills"] = equipar_habilidade_inicial(
                campos_ritual.get("equipped_skills", player.get("equipped_skills")),
                "necromante_levantar_esqueletos",
            )

        # Quem desperta pelo ritual tardio já concluiu q6 com outra classe.
        # Entregue a habilidade inicial do Necromante nesse caminho também.
        if nova_classe == "necromante" and caminho_epico:
            habilidade_necromante = {
                "unlocked": True,
                "rarity": "comum",
                "level": 1,
            }
            for campo_skill in ("skills", "skills_desbloqueadas", "database_skills"):
                habilidades = player.get(campo_skill, {})
                habilidades = dict(habilidades) if isinstance(habilidades, dict) else {}
                habilidades.setdefault("necromante_levantar_esqueletos", habilidade_necromante)
                atualizacao_classe[campo_skill] = habilidades

        filtro_classe = {"_id": ObjectId(user_id)}
        if ritual_tardio:
            # O ritual acontece uma vez só, mesmo com dois pedidos ao mesmo tempo.
            filtro_classe["ritual_classe_anterior"] = {"$exists": False}
        operacao_classe = {
            "$set": atualizacao_classe,
            # 👇 3. DESBLOQUEIA PARA SEMPRE NO GUARDA-ROUPA 👇
            "$addToSet": {
                "unlocked_skins": nova_skin_id,
                "unlocked_avatars": novo_avatar_id
            }
        }

        # O prêmio do despertar (q4) é pago uma única vez, junto com a troca
        # de classe. Quem desperta pelo ritual tardio já concluiu a q4 antes,
        # então não recebe de novo. O filtro impede pagamento duplo quando
        # dois pedidos chegam ao mesmo tempo.
        premio_q4 = {}
        if ((jornada.get("q4_selene_classe", {}) or {}).get("status")) != "resgatada":
            from modules.missoes import QUESTS_DATA, inventario_com_itens
            premio_q4 = (QUESTS_DATA.get("q4_selene_classe", {}) or {}).get("recompensas", {}) or {}
            filtro_classe["quests.q4_selene_classe.status"] = {"$ne": "resgatada"}
            if premio_q4.get("itens"):
                atualizacao_classe["inventory"] = inventario_com_itens(
                    player.get("inventory") or {}, premio_q4.get("itens", {})
                )
            ouro_q4 = int(premio_q4.get("gold", 0) or 0)
            if ouro_q4 > 0:
                operacao_classe["$inc"] = {"gold": ouro_q4}

        resultado_classe = users_collection.update_one(filtro_classe, operacao_classe)
        if not resultado_classe.matched_count:
            return jsonify({"sucesso": False, "erro": "Seu despertar de classe já foi concluído."}), 409

        if premio_q4:
            from modules.game_data.items import ITEMS_DATA as _itens_premio
            partes = []
            if int(premio_q4.get("gold", 0) or 0) > 0:
                partes.append(f"{int(premio_q4['gold'])} de ouro")
            for item_id, qtd in (premio_q4.get("itens", {}) or {}).items():
                nome_item = ((_itens_premio.get(item_id) or {}).get("display_name") or item_id).strip()
                partes.append(f"{int(qtd)}× {nome_item}")
            return jsonify({
                "sucesso": True,
                "recompensas_entregues": premio_q4,
                "mensagem_premio": "Selene entrega para o seu caminho: " + ", ".join(partes) + ".",
            })

        return jsonify({"sucesso": True})
        
    except Exception as e:
        print(f"Erro na transmutação de classe: {str(e)}")
        return jsonify({"sucesso": False, "erro": "Falha na magia do servidor."})


@app.route('/api/player/previa_ritual_necromante', methods=['GET'])
def previa_ritual_necromante():
    """Mostra, antes da confirmação, o que o ritual tardio leva embora."""
    user_id = str(request.args.get('user_id') or '')
    if not ObjectId.is_valid(user_id):
        return jsonify({"sucesso": False, "erro": "Herói inválido."}), 400
    player = users_collection.find_one({"_id": ObjectId(user_id)})
    if not player:
        return jsonify({"sucesso": False, "erro": "Jogador não encontrado!"}), 404
    from modules.ritual_necromante import previa
    return jsonify({"sucesso": True, **previa(player)})
        
def _buscar_sids_por_char_ids(char_ids):
    encontrados = {}
    alvo_set = set(str(x) for x in char_ids)

    for sid, info in jogadores_online.items():
        if str(info.get("char_id")) in alvo_set:
            encontrados[str(info.get("char_id"))] = sid

    return encontrados


def _ids_participantes_grupo(grupo):
    ids = []

    def adicionar(valor):
        if not valor:
            return

        if isinstance(valor, dict):
            valor = valor.get("char_id") or valor.get("_id") or valor.get("id")

        valor = str(valor)

        if valor and valor not in ids:
            ids.append(valor)

    adicionar(grupo.get("lider"))

    for membro_id in grupo.get("membros", []) or []:
        adicionar(membro_id)

    return ids[:5]


def _montar_equipe_herois_grupo(grupo, regiao_atual):
    from bson import ObjectId
    from modules.player.combat_stats import get_combat_stats_sync, aplicar_combat_stats_no_player

    equipe = []
    pendentes = []

    participantes_ids = _ids_participantes_grupo(grupo)

    online_por_char = {}

    for sid, info in list(jogadores_online.items()):
        char_id = str(info.get("char_id") or "")

        if char_id in participantes_ids:
            online_por_char[char_id] = info

    for membro_id_str in participantes_ids:
        online_info = online_por_char.get(membro_id_str)

        if not online_info:
            pendentes.append({
                "char_id": membro_id_str,
                "motivo": "offline_ou_webapp_nao_carregado"
            })
            continue

        try:
            player_db = users_collection.find_one({"_id": ObjectId(membro_id_str)})
        except Exception:
            player_db = None

        if not player_db:
            pendentes.append({
                "char_id": membro_id_str,
                "motivo": "personagem_nao_encontrado"
            })
            continue

        regiao_online = (
            online_info.get("regiao")
            or online_info.get("current_location")
            or player_db.get("current_location")
        )

        if regiao_online != regiao_atual:
            pendentes.append({
                "char_id": membro_id_str,
                "nome": player_db.get("character_name", "Herói"),
                "motivo": f"regiao_diferente:{regiao_online}"
            })
            continue

        stats = get_combat_stats_sync(player_db)
        player_db = aplicar_combat_stats_no_player(player_db, stats)

        equipe.append({
            "char_id": membro_id_str,
            "nome": player_db.get("character_name", "Herói"),
            "level": player_db.get("level", 1),
            "current_hp": stats.get("current_hp", stats.get("max_hp", 100)),
            "current_mp": stats.get("current_mp", stats.get("max_mana", 50)),
            "max_hp": stats.get("max_hp", 100),
            "max_mana": stats.get("max_mana", 50),
            "attack": stats.get("attack", 5),
            "defense": stats.get("defense", 0),
            "initiative": stats.get("initiative", 5),
            "luck": stats.get("luck", 0),
            "magic_attack": stats.get("magic_attack", 0),
        })

    return equipe, pendentes, participantes_ids

@app.route('/api/combate/iniciar', methods=['POST'])
def iniciar_combate():
    inicio_perf_inicio = time.perf_counter()
    ultima_marcacao_inicio = [inicio_perf_inicio]
    fases_perf_inicio = []

    def marcar_fase_inicio(nome):
        agora = time.perf_counter()
        fases_perf_inicio.append((nome, round((agora - ultima_marcacao_inicio[0]) * 1000)))
        ultima_marcacao_inicio[0] = agora

    sistema_cacada.atualizar_evento_corrupcao(force=False)
    marcar_fase_inicio("atualizar eventos")
    try:
        data = request.json
        user_id = data.get('user_id')
        if data.get('sala_id'):
            sala_convocada = gcm.obter_sala(data['sala_id'])
            if (not sala_convocada or sala_convocada.get('retorno_mapa') or
                    str(user_id) not in list(map(str, sala_convocada.get('membros_ids', [])))):
                return jsonify({'erro': 'Convocação expirada ou jogador fora desta caçada.'}), 403
        else:
            sala_em_curso = gcm.obter_sala_do_jogador(str(user_id))
            if sala_em_curso and sala_em_curso.get('spawn_id') != data.get('spawn_id'):
                return jsonify({'erro': 'Seu grupo já está em outra caçada.'}), 409

        spawn_id = data.get('spawn_id')

        # 🔍 Busca o jogador no banco de dados
        player = users_collection.find_one({"_id": ObjectId(user_id)})
        marcar_fase_inicio("ler personagem")
        if not player:
            return jsonify({"erro": "Herói não encontrado nos registros."})

        if data.get('auto_cacada') is True:
            premium = player.get("eldora_premium") or {}
            expira_em = premium.get("expires_at")

            if not isinstance(expira_em, datetime):
                return jsonify({
                    "erro": "Auto Caçada é exclusiva do Eldora Premium."
                }), 403

            if expira_em.tzinfo is None:
                expira_em = expira_em.replace(
                    tzinfo=timezone.utc
                )

            if expira_em <= datetime.now(timezone.utc):
                return jsonify({
                    "erro": "Auto Caçada é exclusiva do Eldora Premium."
                }), 403

        # 💥 FONTE ÚNICA DE STATUS DE COMBATE
        # ==========================================
        player_stats_calculados = get_combat_stats_sync(player)
        marcar_fase_inicio("calcular atributos")
        player = aplicar_combat_stats_no_player(player, player_stats_calculados)

        hp_max_real = int(player_stats_calculados.get("max_hp", 50))
        mp_max_real = int(player_stats_calculados.get("max_mana", 50))

        player_hp = int(player_stats_calculados.get("current_hp", hp_max_real))
        player_mp = int(player_stats_calculados.get("current_mp", mp_max_real))

        # Determina a região e o monstro
        regiao_atual = player.get('current_location', 'capital_eldora')
        for sid, info in jogadores_online.items():
            if str(info.get('char_id')) == str(user_id):
                regiao_atual = info.get('regiao', regiao_atual)
                break
                
        monster_id_real = "slime_verde"
        mob_vivo = None 
        
        # Prova de evolução: o guardião fica numa arena própria, fora dos mapas.
        from modules.prova_evolucao import REGIAO_PROVA, eh_spawn_de_prova
        if eh_spawn_de_prova(spawn_id):
            regiao_atual = REGIAO_PROVA

        if regiao_atual in sistema_cacada.mobs_vivos and spawn_id in sistema_cacada.mobs_vivos[regiao_atual]:
            mob_vivo = sistema_cacada.mobs_vivos[regiao_atual][spawn_id]
            monster_id_real = mob_vivo.get("monster_id", "slime_verde")

        if (
            mob_vivo
            and mob_vivo.get("quest_event_id")
            and str(mob_vivo.get("event_owner_id")) != str(user_id)
        ):
            return jsonify({"erro": "Esse encontro pertence a outro aventureiro."}), 403

        eh_prova_evolucao = bool(mob_vivo and mob_vivo.get("evolution_trial"))
        if eh_prova_evolucao:
            prova_personagem = player.get("evolution_trial") or {}
            if (
                str(mob_vivo.get("evolution_trial_owner_id") or "") != str(user_id)
                or str(prova_personagem.get("monster_id") or "") != str(mob_vivo.get("monster_id") or "")
                or prova_personagem.get("status") != "started"
            ):
                return jsonify({"erro": "Esta prova de evolução não pertence ao seu personagem ou não está ativa."}), 403

        # ==========================================
        # 🏰 MOB ESPECIAL DE EVENTO DA DUNGEON
        # ==========================================
        eh_evento_dungeon = is_dungeon_event_mob(
            mob_vivo
        )
        eh_evento_caravana = bool(
            mob_vivo
            and mob_vivo.get("quest_event_id") == "q3_varek_provacao"
        )

        # O Mímico criado pelo puzzle pertence somente
        # ao jogador que despertou aquele encontro.
        if (
            eh_evento_dungeon
            and not validate_event_mob_owner(
                mob_vivo,
                user_id
            )
        ):
            return jsonify({
                "erro": "Esse encontro pertence a outro jogador."
            }), 403

        # ==========================================
        # 🏰 SEGURANÇA DA INSTÂNCIA DA DUNGEON
        # ==========================================
        if regiao_atual == "dungeon_01":

            # Spawn inexistente não pode virar um
            # monstro padrão por acidente.
            if not mob_vivo:

                return jsonify({
                    "erro": (
                        "Esse monstro não existe "
                        "nesta execução da dungeon."
                    )
                }), 404

            # ======================================
            # ⚔️ MOB NORMAL / BOSS
            # ======================================
            #
            # Mímico já foi validado acima pelo dono
            # do evento individual.
            #
            # Para mobs normais e o Rei Caído,
            # jogador e monstro precisam pertencer
            # exatamente à mesma instância.
            # ======================================
            if not eh_evento_dungeon:

                instancia_jogador = str(
                    sistema_cacada
                    .dungeon_jogador_instancia
                    .get(
                        str(user_id)
                    )
                    or ""
                )

                instancia_mob = str(
                    mob_vivo.get(
                        "dungeon_instance_id"
                    )
                    or ""
                )

                if (
                    not instancia_jogador
                    or not instancia_mob
                    or instancia_jogador
                    != instancia_mob
                ):

                    return jsonify({
                        "erro": (
                            "Esse monstro pertence "
                            "a outra execução da dungeon."
                        )
                    }), 403

        mob_data = None

        for categoria, mobs in MONSTERS_DATA.items():
            if categoria.startswith('_') and not (eh_prova_evolucao and categoria == "_evolution_trials"):
                continue
            for m in mobs:
                if m.get('id') == monster_id_real:
                    mob_data = m
                    break
            if mob_data: break

        if not mob_data:
            return jsonify({
                "erro": "O monstro fugiu para a floresta!"
            })

        # ==========================================
        # 👑 BOSS DA DUNGEON
        # ==========================================
        eh_boss_dungeon = (
            regiao_atual == "dungeon_01"
            and (
                monster_id_real
                == "rei_caido_dungeon_01"

                or bool(
                    mob_vivo
                    and mob_vivo.get(
                        "dungeon_boss"
                    )
                )

                or bool(
                    mob_vivo
                    and mob_vivo.get(
                        "boss"
                    )
                )

                or bool(
                    mob_data.get(
                        "dungeon_boss"
                    )
                )

                or bool(
                    mob_data.get(
                        "boss"
                    )
                )
            )
        )
            
        # Status dinâmicos do monstro
        mob_level_final = mob_vivo.get("level", mob_data.get('min_level', 1)) if mob_vivo else mob_data.get('min_level', 1)
        mob_hp_final = mob_vivo.get("hp_atual", mob_data.get('hp', 50)) if mob_vivo else mob_data.get('hp', 50)
        mob_hp_max = mob_vivo.get("hp_max", mob_data.get('hp', 50)) if mob_vivo else mob_data.get('hp', 50)
        mob_atk_final = mob_vivo.get("attack", mob_data.get('attack', 5)) if mob_vivo else mob_data.get('attack', 5)
        mob_def_final = mob_vivo.get("defense", mob_data.get('defense', 0)) if mob_vivo else mob_data.get('defense', 0)
        
        # ==========================================
        # 💥 SISTEMA DE EMBOSCADA (AMBUSH)
        # ==========================================
        ambush_log = None
        raw_chance = float(mob_data.get('ambush_chance', 0.0))
        
        if raw_chance > 0 and player_hp > 0:
            chance_base = raw_chance if raw_chance <= 1.0 else (raw_chance / 100.0)
            
            # Agilidade (Iniciativa) e Sorte reduzem a chance de emboscada
            evasao = (player_stats_calculados.get('initiative', 5) + player_stats_calculados.get('luck', 5)) * 0.005
            chance_final = max(0.02, chance_base - evasao)
            
            if random.random() < chance_final:
                defesa_player = player_stats_calculados.get('defense', 0)
                dano = max(1, mob_atk_final - (defesa_player // 2))
                player_hp = max(0, player_hp - dano)
                
                # O texto sai depois do bestiário, com o nome que o jogador conhece
                # (criatura ainda desconhecida não revela o nome real).
                ambush_dano = dano
                ambush_log = True
                
                # Salva o HP no banco imediatamente
                users_collection.update_one({"_id": player["_id"]}, {"$set": {"current_hp": player_hp}})
        
        # ==========================================
        # 📖 LÓGICA DO BESTIÁRIO
        # ==========================================
        bestiario = player.get("bestiario", {})
        abates = bestiario.get(monster_id_real, 0)

        # ==========================================
        # 📖 CONHECIMENTO ESPECIAL DA DUNGEON
        # ==========================================
        #
        # Mímico:
        # já se revelou através do evento.
        #
        # Rei Caído:
        # é o chefe final da dungeon e deve aparecer
        # com nome e nível completos imediatamente.
        # ==========================================
        if (
            eh_evento_dungeon
            or eh_boss_dungeon
            or eh_evento_caravana
            or eh_prova_evolucao
        ):
            nivel_conhecimento = 3

        else:
            nivel_conhecimento = (
                3 if abates >= 50
                else 2 if abates >= 10
                else 1 if abates >= 1
                else 0
            )

        mob_elite = bool(mob_vivo and (mob_vivo.get("elite") or mob_data.get("elite")))
        mob_corrompido = bool(mob_vivo and mob_vivo.get("corrupted"))
        nome_mob_real = (mob_vivo or {}).get("name") or mob_data.get("name", "Monstro")
        nome_mob_tela = nome_mob_real if nivel_conhecimento > 0 or mob_elite or mob_corrompido else "Criatura Desconhecida"
        if ambush_log is True:
            textos_susto = [
                f"⚠️ EMBOSCADA! O monstro atacou de surpresa: -{ambush_dano} HP!",
                f"🩸 ATAQUE FURTIVO! {nome_mob_tela} saltou em você: -{ambush_dano} HP!"
            ]
            ambush_log = random.choice(textos_susto)
        lvl_mob_tela = mob_level_final if nivel_conhecimento > 0 else "??"

        pastas_github = {"capital_eldora": "capital", "pradaria_inicial": "pradaria", "floresta_sombria": "floresta", "pedreira_granito": "pedreira", "mina_ferro_2": "mina_ferro", "mina_ferro_3": "mina_ferro"}
        nome_da_pasta = (
            "floresta"
            if eh_evento_caravana
            else "_evolution_trials"
            if eh_prova_evolucao
            else pastas_github.get(regiao_atual, regiao_atual)
        )
        link_imagem_monstro = f"https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/combate/{nome_da_pasta}/{mob_data.get('id')}.png"

        skills_desbloqueadas = player.get("skills")
        if not isinstance(skills_desbloqueadas, dict):
            skills_desbloqueadas = player.get("skills_desbloqueadas", {})
        if not isinstance(skills_desbloqueadas, dict):
            skills_desbloqueadas = {}

        skills_equipadas = player.get("equipped_skills")
        if not isinstance(skills_equipadas, dict):
            skills_equipadas = player.get("skills_equipadas", {})
        if not isinstance(skills_equipadas, dict):
            skills_equipadas = {}

        skill_ids_combate = {str(skill_id) for skill_id in skills_desbloqueadas}
        skill_ids_combate.update(
            str(skill_id)
            for skill_id in skills_equipadas.values()
            if skill_id
        )
        database_skills_combate = {
            skill_id: SKILL_DATA[skill_id]
            for skill_id in skill_ids_combate
            if skill_id in SKILL_DATA
        }
        
        # Estado final enviado para o combate.js
        estado = {
            "regiao": regiao_atual,
            "spawn_id": spawn_id,
            "monster_id": monster_id_real,

            # ==========================================
            # 🏰 EVENTO ESPECIAL DE DUNGEON
            # ==========================================
            "evento_dungeon": eh_evento_dungeon,
            "evento_caravana": eh_evento_caravana,
            "prova_evolucao": eh_prova_evolucao,

            # ==========================================
            # 👑 IDENTIFICAÇÃO DO BOSS
            # ==========================================
            "boss": eh_boss_dungeon,
            "dungeon_boss": eh_boss_dungeon,

            "mob_nome": nome_mob_tela,
            "is_elite": mob_elite,
            "is_corrupted": mob_corrompido,
            "mob_img": link_imagem_monstro,
            "monster_level": lvl_mob_tela, 
            "monster_hp": mob_hp_final,
            "monster_stats": {
                "max_hp": mob_hp_max, 
                "attack": mob_atk_final,
                "defense": mob_def_final,
                "initiative": (mob_vivo or {}).get("initiative", mob_data.get('initiative', 0)),
                "luck": (mob_vivo or {}).get("luck", mob_data.get('luck', 0))
            },
            "player_hp": player_hp, 
            "player_mp": player_mp,
            "player_level": player.get('level', 1),
            # Envia os limites REAIS (155 Mana / 162 Vida) para o Javascript
            "player_stats": {"max_hp": hp_max_real, "max_mana": mp_max_real}, 
            "classe_player": player.get('class', 'aventureiro'),
            # Legião permanente do Necromante: entra na luta já em campo.
            "legiao_necro": _legiao_necro_da_ficha(player),
            "genero_player": player.get('gender', 'masculino'),
            "skills_desbloqueadas": skills_desbloqueadas,
            "skills_equipadas": skills_equipadas,
            "database_skills": database_skills_combate,
            "nivel_conhecimento": nivel_conhecimento,
            "abates_bestiario": abates,
            "ambush_log": ambush_log 
        }
        
                # ==========================================
        # 🤝 ENTRADA EM COMBATE DE GRUPO
        # ==========================================
        sala_id_recebida = data.get("sala_id")
        modo_grupo = data.get("modo_grupo", False)

        # Se o jogador já veio convocado por uma sala existente
        if sala_id_recebida:
            sala_existente = gcm.obter_sala(sala_id_recebida)
            return jsonify({
                "estado": estado,
                "grupo": True,
                "sala_id": sala_id_recebida,
                "sala": gcm.pacote_estado_sala(sala_id_recebida) if sala_existente else None
            })

        # ==========================================
        # 👹 MÍMICO DA DUNGEON = COMBATE SOLO
        # ==========================================
        #
        # Mesmo que o jogador esteja em uma party,
        # o Mímico pertence ao evento individual
        # daquele jogador.
        #
        # Os outros combates continuam funcionando
        # normalmente em grupo.
        # ==========================================

        grupo = (
            None
            if eh_evento_dungeon or eh_prova_evolucao
            else obter_grupo_do_jogador(
                str(user_id)
            )
        )

        if grupo and mob_vivo:
            lider_id = str(grupo.get("lider"))

            if lider_id != str(user_id):
                sala_existente = gcm.obter_sala_por_spawn(regiao_atual, spawn_id)

                if sala_existente:
                    return jsonify({
                        "estado": estado,
                        "grupo": True,
                        "sala_id": sala_existente["sala_id"],
                        "sala": gcm.pacote_estado_sala(sala_existente["sala_id"])
                    })

                return jsonify({
                    "erro": "Apenas o líder do grupo pode iniciar a caçada em grupo."
                })

            # Por enquanto só o líder cria a sala
            if lider_id == str(user_id):
                sala_existente = gcm.obter_sala_por_spawn(regiao_atual, spawn_id)

                if sala_existente:
                    return jsonify({
                        "estado": estado,
                        "grupo": True,
                        "sala_id": sala_existente["sala_id"],
                        "sala": gcm.pacote_estado_sala(sala_existente["sala_id"])
                    })
                else:
                    equipe, pendentes, participantes_ids = _montar_equipe_herois_grupo(grupo, regiao_atual)

                    total_membros_grupo = len(participantes_ids)

                    if pendentes or len(equipe) != total_membros_grupo:

                        return jsonify({
                            "erro": f"Aguardando todos os membros do grupo carregarem o mapa. Prontos: {len(equipe)}/{total_membros_grupo}",
                            "grupo": True,
                            "aguardando_grupo": True,
                            "prontos": len(equipe),
                            "total": total_membros_grupo,
                            "participantes": participantes_ids,
                            "pendentes": pendentes
                        })

                    if len(equipe) >= 2:
                        sala = gcm.criar_cacada_grupo(
                            equipe_herois=equipe,
                            mob_vivo=mob_vivo,
                            regiao=regiao_atual,
                            spawn_id=spawn_id,
                            lider_id=str(user_id),
                            grupo_id=str(grupo.get("_id", ""))
                        )

                        pacote = {
                            "sala_id": sala["sala_id"],
                            "spawn_id": spawn_id,
                            "regiao": regiao_atual,
                            "lider_id": str(user_id),
                            "estado": estado,
                            "sala": gcm.pacote_estado_sala(sala["sala_id"])
                        }

                        sids = _buscar_sids_por_char_ids(sala.get("membros_ids", []))

                        for membro_id, sid in sids.items():
                            if str(membro_id) != str(user_id):
                                socketio.emit("convocarCombateGrupo", pacote, to=sid)

                        return jsonify({
                            "estado": estado,
                            "grupo": True,
                            "sala_id": sala["sala_id"],
                            "sala": gcm.pacote_estado_sala(sala["sala_id"])
                        })
        marcar_fase_inicio("preparar arena")
        users_collection.update_one({"_id": ObjectId(user_id)}, {"$set": {"rune_hunt_active": {
            "regiao": regiao_atual,
            "spawn_id": spawn_id,
            "battle_id": str(uuid4()),
            "origin": "auto_cacada" if data.get("auto_cacada") is True else "manual",
            "started_at": datetime.now(timezone.utc),
        }}})
        marcar_fase_inicio("gravar caçada")
        duracao_inicio_ms = round((time.perf_counter() - inicio_perf_inicio) * 1000)
        app.logger.warning(
            "[COMBATE PERF] início total=%sms fases=%s restante=%sms",
            duracao_inicio_ms,
            ", ".join(f"{nome}:{duracao}ms" for nome, duracao in fases_perf_inicio),
            max(0, duracao_inicio_ms - sum(duracao for _, duracao in fases_perf_inicio)),
        )
        resposta = jsonify({"estado": estado, "grupo": False})
        resposta.headers["Server-Timing"] = f"combat-start;dur={duracao_inicio_ms:.1f}"
        return resposta

    except Exception:
        import traceback
        print(
            "🚨 Erro ao iniciar combate:\n"
            + traceback.format_exc()
        )
        return jsonify({"erro": "Falha mágica no servidor!"}), 500

@app.route('/api/combate/grupo/pronto', methods=['POST'])
def combate_grupo_pronto():
    try:
        data = request.get_json() or {}

        sala_id = str(data.get("sala_id") or "")
        user_id = str(data.get("user_id") or data.get("char_id") or "")

        if not sala_id or not user_id:
            return jsonify({"erro": "Dados inválidos para marcar pronto."}), 400

        sala = gcm.marcar_membro_pronto(sala_id, user_id)

        if not sala:
            return jsonify({"erro": "Sala de combate não encontrada."}), 404

        pacote_sala = gcm.pacote_estado_sala(sala_id)

        payload = {
            "sala_id": sala_id,
            "spawn_id": sala.get("spawn_id"),
            "sala": pacote_sala,
            "estado": pacote_sala.get("estado") if pacote_sala else sala.get("estado"),
            "turno_atual": pacote_sala.get("turno_atual") if pacote_sala else None,
            "finalizado": False,
            "log": [],
        }

        membros_ids = set(str(x) for x in sala.get("membros_ids", []))
        sids_enviados = set()

        for sid, info in list(jogadores_online.items()):
            char_online = str(info.get("char_id"))

            if char_online in membros_ids:
                socketio.emit("estadoSalaGrupo", payload, to=sid)
                socketio.emit("grupoCombateEstado", payload, to=sid)
                sids_enviados.add(sid)

        # Broadcast sempre, para não depender de SID velho.
        socketio.emit("estadoSalaGrupo", payload)
        socketio.emit("grupoCombateEstado", payload)

        return jsonify(payload)

    except Exception:
        import traceback
        print(
            "🚨 Erro ao marcar membro pronto:\n"
            + traceback.format_exc()
        )
        return jsonify({"erro": "Falha ao marcar pronto no combate."}), 500
                               
# ==============================================================================
# 3. MULTIPLAYER (SOCKET.IO)
# ==============================================================================
jogadores_online = {}
app_socket_identities = {}
socket_invites = SocketInviteRegistry(ttl_seconds=300)
_pet_distance_lock = Lock()
_pet_distance_worker_guard = Lock()
_pet_distance_worker_started = False

@socketio.on('definirIdiomaChat')
def handle_definir_idioma_chat(dados):
    """Keep the chat display language on the active socket only."""
    jogador = jogadores_online.get(request.sid)
    if not jogador or not isinstance(dados, dict):
        return

    from modules.chat_translation import normalizar_idioma_chat
    jogador['idioma_chat'] = normalizar_idioma_chat(dados.get('idioma'))


@socketio.on('connect')
def handle_socket_connect(auth=None):
    """Aceita o portal por cookie e o cliente nativo por token no handshake."""
    auth = auth if isinstance(auth, dict) else {}
    raw_token = auth.get('token')
    if not raw_token:
        return True
    from modules.app_auth import resolve_access_token
    identity = resolve_access_token(raw_token)
    if not identity:
        return False
    account, token_record, _token_hash = identity
    app_socket_identities[request.sid] = {
        'account': account,
        'selected_character_id': str(token_record.get('selected_character_id') or ''),
    }
    return True


def _flush_pet_movement(online):
    if not isinstance(online, dict):
        return
    with _pet_distance_lock:
        distance = float(online.get('_pet_distance', 0) or 0)
        online['_pet_distance'] = 0
    if distance <= 0 or not online.get('_pet_incubating') or not online.get('char_id'):
        return
    try:
        from modules import companions
        companions.record_distance(online['char_id'], distance)
    except Exception:
        with _pet_distance_lock:
            online['_pet_distance'] = float(online.get('_pet_distance', 0) or 0) + distance
        app.logger.exception('Falha ao salvar distância de incubação do companheiro')


def _pet_distance_flush_worker():
    while True:
        socketio.sleep(5)
        for sid, online in list(jogadores_online.items()):
            if not online.get('_pet_incubating'):
                continue
            with _pet_distance_lock:
                current = jogadores_online.get(sid)
                if current is not online:
                    continue
                distance = float(online.get('_pet_distance', 0) or 0)
                online['_pet_distance'] = 0
            if distance <= 0:
                continue
            try:
                from modules import companions
                companions.record_distance(online['char_id'], distance)
            except Exception:
                with _pet_distance_lock:
                    if jogadores_online.get(sid) is online:
                        online['_pet_distance'] = float(online.get('_pet_distance', 0) or 0) + distance


def _ensure_pet_distance_worker():
    global _pet_distance_worker_started
    with _pet_distance_worker_guard:
        if _pet_distance_worker_started:
            return
        _pet_distance_worker_started = True
        socketio.start_background_task(_pet_distance_flush_worker)


def revoke_account_sockets(account_id):
    for sid, player in list(jogadores_online.items()):
        if str(player.get('account_id') or '') != str(account_id):
            continue
        _flush_pet_movement(player)
        socket_invites.discard_socket(sid)
        try:
            socketio.server.disconnect(sid, namespace='/')
        except Exception:
            app.logger.exception('Falha ao desconectar sessão revogada')
        if sid in jogadores_online:
            jogadores_online.pop(sid, None)
            socketio.emit('jogadorSaiu', sid, broadcast=True, include_self=False)


app.config['REVOKE_ACCOUNT_SOCKETS'] = revoke_account_sockets


def _authenticated_socket_player(requested_id=None):
    player = jogadores_online.get(request.sid)
    if not player:
        return None
    char_id = str(player.get('char_id') or '')
    if requested_id is not None and str(requested_id) != char_id:
        return None
    try:
        from modules.portal_auth import require_player_identity
        require_player_identity(char_id)
    except Exception:
        return None
    return player
app.config['JOGADORES_ONLINE'] = jogadores_online
registrar_loja_reino(socketio, db, jogadores_online)


@socketio.on('jogador_morreu')
def handle_jogador_morreu(data):
    jogador_info = _authenticated_socket_player()
    if not jogador_info:
        return

    emit('mostrarLapide', data, broadcast=True, include_self=False)
    char_id = jogador_info['char_id']
    player_data = users_collection.find_one({"_id": ObjectId(char_id)})

    if not player_data:
        return

    stats = get_combat_stats_sync(player_data)
    hp_maximo_real = int(stats.get("max_hp", 100))
    mp_maximo_real = int(stats.get("max_mana", 50))

    users_collection.update_one(
        {"_id": ObjectId(char_id)},
        {"$set": {
            "current_hp": hp_maximo_real,
            "current_mp": mp_maximo_real,
            "stats": aplicar_combat_stats_no_player(player_data, stats).get("stats", {}),
            "max_hp": hp_maximo_real,
            "max_mana": mp_maximo_real,
            "attack": int(stats.get("attack", 0)),
            "defense": int(stats.get("defense", 0)),
            "initiative": int(stats.get("initiative", 0)),
            "luck": int(stats.get("luck", 0)),
            "magic_attack": int(stats.get("magic_attack", 0)),
        }}
    )

@socketio.on('dispararEventoGlobal')
def handle_evento_global(dados):
    # Pega o evento que o Javascript enviou e repassa para TODOS os jogadores (broadcast=True)
    emit('efeitoGlobalMapa', dados, broadcast=True)
    
@socketio.on('enviarMensagemChat')
def handle_chat_message(dados):
    try:
        player_sid = request.sid
        if player_sid not in jogadores_online: 
            emit('solicitarRegistro', {}, to=player_sid)
            return

        remetente = jogadores_online[player_sid]['nome']
        char_id = jogadores_online[player_sid]['char_id']
        from modules.chat_translation import (
            detectar_idioma_mensagem,
            emitir_mensagem_traduzivel,
            enfileirar_traducao,
            normalizar_idioma_chat,
            tradutor_chat_disponivel,
            texto_pode_ser_traduzido,
        )
        mensagem = dados.get('texto', '').strip()
        
        if not mensagem: return

        # 📸 MÁGICA DO AVATAR: Busca a foto real do jogador no banco de dados!
        jogador_db = users_collection.find_one({"_id": ObjectId(char_id)})
        avatar_real = "avatar_padrao_m"
        if jogador_db:
            ac = jogador_db.get("avatar_customizado")
            if ac and ac != "padrao":
                avatar_real = ac.get("path", ac) if isinstance(ac, dict) else ac
            else:
                avatar_real = jogador_db.get("avatar", "avatar_padrao_m")

        # 🔧 A CORREÇÃO: Adiciona o prefixo 'avatar_' se faltar!
        nome_puro = avatar_real.split("/")[-1].replace(".png", "")
        if not nome_puro.startswith("avatar_") and "cunminicon" not in nome_puro:
            nome_puro = f"avatar_{nome_puro}"
            
        avatar_real = f"https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/avatares/{nome_puro}.png"
         
        # 1. VERIFICA SUSSURRO (PRIVADO)
        if mensagem.startswith('/w '):
            nome_alvo = ""
            texto_real = ""
            if '"' in mensagem:
                partes = mensagem.split('"', 2)
                if len(partes) >= 3:
                    nome_alvo = partes[1]
                    texto_real = partes[2].strip()
            else:
                partes = mensagem.split(' ', 2)
                if len(partes) >= 3:
                    nome_alvo = partes[1]
                    texto_real = partes[2].strip()
                    
            if nome_alvo and texto_real:
                idioma_origem = detectar_idioma_mensagem(
                    texto_real,
                    normalizar_idioma_chat(
                        jogadores_online[player_sid].get('idioma_chat', 'pt')
                    ),
                )
                # Salva o Sussurro COM O AVATAR no banco
                pacote_offline = {
                    "remetente": remetente, "destinatario": nome_alvo,
                    "texto": texto_real, "data_envio": datetime.utcnow(), "lida": False,
                    "avatar": avatar_real,
                    "idioma_origem": idioma_origem,
                    "remetente_char_id": str(char_id),
                }
                mensagem_salva = mensagens_offline_col.insert_one(pacote_offline)
                id_mensagem = str(mensagem_salva.inserted_id)

                emit('novaMensagemChat', {"id": id_mensagem, "remetente": f"Para {nome_alvo}", "texto": texto_real, "tipo": "privado", "nome_puro": nome_alvo, "avatar": avatar_real}, to=player_sid)

                alvo_online = False
                for sid, info in jogadores_online.items():
                    if info.get('nome') == nome_alvo:
                        emitir_mensagem_traduzivel(
                            socketio,
                            jogadores_online,
                            [sid],
                            {
                                "remetente": remetente,
                                "texto": texto_real,
                                "tipo": "privado",
                                "canal": "amigos",
                                "nome_puro": remetente,
                                "avatar": avatar_real,
                            },
                            id_mensagem,
                            texto_real,
                            idioma_origem,
                            sid_remetente=player_sid,
                        )
                        alvo_online = True
                        break
                
                if not alvo_online:
                    emit('novaMensagemChat', {"remetente": "Sistema", "texto": f"Aviso: {nome_alvo} está off-line. A mensagem foi guardada!", "tipo": "erro"}, to=player_sid)
            else:
                emit('novaMensagemChat', {"remetente": "Sistema", "texto": "Formato inválido.", "tipo": "erro"}, to=player_sid)
            
            return

        canal_chat, texto_chat = classificar_destino_mensagem(mensagem)
        if canal_chat == 'comando_invalido':
            emit('novaMensagemChat', {
                "remetente": "Sistema",
                "texto": "Comando de chat inválido.",
                "tipo": "erro",
            }, to=player_sid)
            return

        # 2. Mensagens de grupo ficam restritas aos membros da party.
        if canal_chat == 'grupo':
            if texto_chat:
                grupo = obter_grupo_do_jogador(char_id)
                if grupo:
                    idioma_origem = detectar_idioma_mensagem(
                        texto_chat,
                        normalizar_idioma_chat(
                            jogadores_online[player_sid].get('idioma_chat', 'pt')
                        ),
                    )
                    mensagem_grupo = chat_collection.insert_one({
                        "remetente": remetente,
                        "remetente_char_id": str(char_id),
                        "texto": texto_chat,
                        "alvo": "grupo",
                        "group_id": str(grupo.get('_id') or ''),
                        "idioma_origem": idioma_origem,
                        "data_envio": datetime.utcnow(),
                        "avatar": avatar_real,
                    })
                    destinatarios_grupo = []
                    for membro_id in grupo.get('membros', []):
                        for sid, info in jogadores_online.items():
                            if str(info['char_id']) == str(membro_id):
                                destinatarios_grupo.append(sid)
                    emitir_mensagem_traduzivel(
                        socketio,
                        jogadores_online,
                        destinatarios_grupo,
                        {
                            "remetente": remetente,
                            "texto": texto_chat,
                            "tipo": "grupo",
                            "canal": "grupo",
                            "avatar": avatar_real,
                        },
                        str(mensagem_grupo.inserted_id),
                        texto_chat,
                        idioma_origem,
                        sid_remetente=player_sid,
                    )
                else:
                    emit('novaMensagemChat', {
                        "remetente": "Sistema",
                        "texto": "Você não está em um grupo.",
                        "tipo": "erro",
                        "canal": "grupo",
                    }, to=player_sid)
            return

        # 3. Mensagens de clã usam o vínculo oficial de membro do sistema de clãs.
        if canal_chat == 'cla':
            if not texto_chat:
                return

            try:
                from modules.clan.clan_manager import obter_cla_do_jogador

                cla = obter_cla_do_jogador(char_id, reparar_vinculo=False)
            except Exception:
                app.logger.exception("Falha ao validar o clã para o chat")
                emit('novaMensagemChat', {
                    "remetente": "Sistema",
                    "texto": "Não foi possível carregar o chat do clã agora.",
                    "tipo": "erro",
                    "canal": "guilda",
                }, to=player_sid)
                return

            membros_cla = {
                str(membro.get("user_id"))
                for membro in (cla or {}).get("membros", [])
                if isinstance(membro, dict) and membro.get("user_id") is not None
            }
            if not cla or str(char_id) not in membros_cla:
                emit('novaMensagemChat', {
                    "remetente": "Sistema",
                    "texto": "Você não participa de um clã ativo.",
                    "tipo": "erro",
                    "canal": "guilda",
                }, to=player_sid)
                return

            pacote_cla = {
                "remetente": remetente,
                "remetente_char_id": str(char_id),
                "texto": texto_chat,
                "alvo": "cla",
                "clan_id": str(cla.get("_id")),
                "tipo": "cla",
                "idioma_origem": detectar_idioma_mensagem(
                    texto_chat,
                    normalizar_idioma_chat(
                        jogadores_online[player_sid].get('idioma_chat', 'pt')
                    ),
                ),
                "data_envio": datetime.utcnow(),
                "avatar": avatar_real,
            }
            mensagem_cla = chat_collection.insert_one(pacote_cla)
            emitir_mensagem_traduzivel(
                socketio,
                jogadores_online,
                sids_online_do_cla(cla, jogadores_online),
                {
                    "remetente": remetente,
                    "texto": texto_chat,
                    "tipo": "cla",
                    "canal": "guilda",
                    "avatar": avatar_real,
                },
                str(mensagem_cla.inserted_id),
                texto_chat,
                pacote_cla['idioma_origem'],
                sid_remetente=player_sid,
            )
            return

        # 4. Texto comum é global; comandos desconhecidos nunca chegam aqui.
        mensagem = texto_chat
        # Salva o Global COM O AVATAR no banco
        pacote_global = {
            "remetente": remetente, "texto": mensagem,
            "alvo": "global", "data_envio": datetime.utcnow(),
            "avatar": avatar_real,
            "remetente_char_id": str(jogadores_online[player_sid].get('char_id') or ''),
        }
        mensagem_salva = chat_collection.insert_one(pacote_global)
        
        idioma_remetente = normalizar_idioma_chat(
            jogadores_online[player_sid].get('idioma_chat', 'pt')
        )
        idioma_origem = detectar_idioma_mensagem(mensagem, idioma_remetente)
        traducoes_por_idioma = {}
        tradutor_ativo = (
            tradutor_chat_disponivel()
            and texto_pode_ser_traduzido(mensagem)
        )
        id_mensagem = str(mensagem_salva.inserted_id)

        for sid, info in list(jogadores_online.items()):
            pacote = {
                "id": id_mensagem,
                "remetente": remetente,
                "texto": mensagem,
                "tipo": "global",
                "avatar": avatar_real,
            }
            idioma_destino = normalizar_idioma_chat(
                (info or {}).get('idioma_chat', 'pt')
            )
            if (
                tradutor_ativo
                and sid != player_sid
                and idioma_destino != idioma_origem
            ):
                pacote['traducao_pendente'] = True
                traducoes_por_idioma.setdefault(idioma_destino, []).append(sid)
            emit('novaMensagemChat', pacote, to=sid)

        if traducoes_por_idioma:
            enfileirar_traducao(
                socketio,
                id_mensagem,
                mensagem,
                idioma_origem,
                traducoes_por_idioma,
            )
            
    except Exception as e:
        print(f"🚨 ERRO GRAVE NO CHAT: {str(e)}")
                     
@socketio.on('enviarConviteGrupo')
def handle_convite_grupo(dados):

    
    alvo_id = dados.get('alvo_id')
    remetente_sid = request.sid
    remetente = jogadores_online.get(remetente_sid)
    
    if not remetente:
        return
    if not alvo_id:
        return

    lider_id = str(remetente['char_id'])

    try:
        # 1. Verifica se o ALVO já tem grupo
        if obter_grupo_do_jogador(alvo_id):
            emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': '❌ O jogador já está num grupo!', 'tipo': 'erro'}, room=remetente_sid)
            return

        # 2. Verifica se o LÍDER já tem grupo (para não duplicar)
        grupo_existente = obter_grupo_do_jogador(lider_id)
        if grupo_existente:
            if grupo_existente["lider"] != lider_id:
                emit(
                    'novaMensagemChat',
                    {
                        'remetente': 'Sistema',
                        'texto': '❌ Só o líder pode convidar!',
                        'tipo': 'erro'
                    },
                    room=remetente_sid
                )
                return
            party_id = str(grupo_existente["_id"])

        else:
            party_id = criar_novo_grupo(lider_id, remetente['nome'], remetente['regiao'])

        # Atualiza o HUD do líder na hora
        grupo_fresco = obter_grupo(party_id)
        if grupo_fresco:
            emit('atualizarListaGrupo', grupo_fresco, room=remetente_sid)

        # 3. Procura o Bastos online para mandar o modal Épico
        alvo_encontrado = False
        for sid, info in jogadores_online.items():
            if str(info['char_id']) == str(alvo_id):
                
                # Dispara o Modal para o Bastos
                socket_invites.issue(
                    'grupo', sid, remetente_sid, lider_id, str(info['char_id']),
                    context={'party_id': str(party_id)}
                )
                emit('receberConviteGrupo', {'party_id': party_id, 'remetente_id': lider_id, 'remetente_nome': remetente['nome']}, room=sid)
                
                # Confirma no chat do remetente
                emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': f'📩 Convite enviado para {info.get("nome", "aliado")}!', 'tipo': 'privado'}, room=remetente_sid)
                
                alvo_encontrado = True
                break

        # A BLINDAGEM: Se ele não achar o Bastos, avisa você!
        if not alvo_encontrado:
            emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': '❌ O jogador está offline ou longe demais!', 'tipo': 'erro'}, room=remetente_sid)

    except Exception as e:
        print(f"🚨 [CRASH GRUPO] Ocorreu um erro no MongoDB ou Python: {str(e)}")
        emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': '❌ Erro mágico no servidor.', 'tipo': 'erro'}, room=remetente_sid)

@socketio.on('marcarSussurrosLidos')
def handle_marcar_lidos(dados):
    player_sid = request.sid
    if player_sid not in jogadores_online: return
    
    nome_jogador = jogadores_online[player_sid]['nome']
    amigo = dados.get('amigo')
    
    if amigo:
        # Muda o status de "lida: False" para "lida: True"
        mensagens_offline_col.update_many(
            {"remetente": amigo, "destinatario": nome_jogador, "lida": False},
            {"$set": {"lida": True}}
        )
        
@socketio.on('aceitarGrupo')
def handle_aceitar_grupo(dados):
    sid = request.sid
    jogador = _authenticated_socket_player()
    dados = dados if isinstance(dados, dict) else {}
    party_id = str(dados.get('party_id') or '')
    if not jogador or not party_id: return

    convite = socket_invites.consume(
        'grupo', sid, jogador['char_id'], context={'party_id': party_id}
    )
    if not convite:
        emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': 'Convite de grupo inválido ou expirado.', 'tipo': 'erro'}, to=sid)
        return

    sucesso, msg = adicionar_membro(party_id, str(jogador['char_id']), jogador['nome'])

    if sucesso:
        # 📸 Busca o avatar e FORÇA a URL certa
        jogador_db = users_collection.find_one({"_id": ObjectId(jogador['char_id'])})
        avatar_real = "avatar_padrao_m"
        if jogador_db:
            ac = jogador_db.get("avatar_customizado")
            if ac and ac != "padrao":
                avatar_real = ac.get("path", ac) if isinstance(ac, dict) else ac
            else:
                avatar_real = jogador_db.get("avatar", "avatar_padrao_m")
                
        nome_puro = avatar_real.split("/")[-1].replace(".png", "")
        if not nome_puro.startswith("avatar_") and "cunminicon" not in nome_puro:
            nome_puro = f"avatar_{nome_puro}"
            
        avatar_real = f"https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/avatares/{nome_puro}.png"

        grupo = obter_grupo(party_id)
        if grupo:
            for membro_id in grupo.get('membros', []):
                for sid_m, info_m in jogadores_online.items():
                    if str(info_m['char_id']) == str(membro_id):
                        if str(membro_id) != str(jogador['char_id']):
                            emit('novaMensagemChat', {'remetente': '⚔️ Party:', 'texto': f'🤝 {jogador["nome"]} entrou no grupo!', 'tipo': 'grupo', 'avatar': avatar_real}, room=sid_m)
                        else:
                            emit('novaMensagemChat', {'remetente': '⚔️ Party:', 'texto': f'✅ Você se juntou ao grupo!', 'tipo': 'grupo', 'avatar': avatar_real}, room=sid_m)
                        
                        emit('atualizarListaGrupo', grupo, room=sid_m)
    else:
        emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': f'⚠️ {msg}', 'tipo': 'erro'}, room=sid)

@socketio.on('retornarGrupoMapa')
def retornar_grupo_mapa(data):
    jogador = jogadores_online.get(request.sid) or {}
    try:
        pacote = gcm.retornar_grupo_ao_mapa((data or {}).get('sala_id'), jogador.get('char_id'))
    except ValueError as erro:
        return {'success': False, 'error': str(erro)}
    gcm.emitir_para_membros(socketio, pacote['sala_id'], 'grupoRetornouMapa', pacote, jogadores_online)
    return {'success': True, 'sala': pacote}


@socketio.on('solicitarEstadoSala')
def solicitar_estado_sala(data):
    sala_id = (data or {}).get('sala_id')
    sala = gcm.obter_sala(sala_id)
    jogador = jogadores_online.get(request.sid) or {}
    if not sala or str(jogador.get('char_id')) not in list(map(str, sala.get('membros_ids', []))):
        return
    emit('estadoSalaGrupo', gcm.pacote_estado_sala(sala_id), to=request.sid)

@socketio.on('sairGrupo')
def handle_sair_grupo(dados):
    sid = request.sid
    jogador = jogadores_online.get(sid)
    if not jogador: return
    
    char_id = str(jogador['char_id'])
    sucesso, msg, membros_afetados = sair_ou_desfazer_grupo(char_id)
    
    if sucesso:
        emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': msg, 'tipo': 'aviso'}, room=sid)
        emit('removerHudGrupo', {}, room=sid) # Apaga a caixinha do ecrã de quem saiu
        
        # Avisa a galera que sobrou
        for membro_id in membros_afetados:
            for sid_m, info_m in jogadores_online.items():
                if str(info_m['char_id']) == str(membro_id):
                    if "desfez" in msg:
                        emit('novaMensagemChat', {'remetente': 'Sistema', 'texto': '⚠️ O líder desfez o grupo.', 'tipo': 'erro'}, room=sid_m)
                        emit('removerHudGrupo', {}, room=sid_m)
                    else:
                        emit('novaMensagemChat', {'remetente': '⚔️ Party:', 'texto': f'🚪 {jogador["nome"]} saiu do grupo.', 'tipo': 'grupo'}, room=sid_m)
                        grupo_atualizado = obter_grupo_do_jogador(membro_id)
                        if grupo_atualizado:
                            emit('atualizarListaGrupo', grupo_atualizado, room=sid_m)
                                    
@socketio.on('enviarConviteAmizade')
def handle_convite_amizade(dados):
    remetente_sid = request.sid
    remetente = _authenticated_socket_player()
    dados = dados if isinstance(dados, dict) else {}
    if not remetente: return
    
    remetente_id = str(remetente['char_id'])
    remetente_nome = remetente['nome']
    alvo_id = str(dados.get('alvo_id') or '')
    if not ObjectId.is_valid(alvo_id) or alvo_id == remetente_id:
        return
    
    alvo_sid = None
    for sid, info in jogadores_online.items():
        if str(info.get('char_id')) == alvo_id:
            alvo_sid = sid
            break
            
    if alvo_sid:
        socket_invites.issue('amizade', alvo_sid, remetente_sid, remetente_id, alvo_id)
        emit('receberConviteAmizade', {"remetente_id": remetente_id, "remetente_nome": remetente_nome}, to=alvo_sid)
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": "Convite de amizade enviado!", "tipo": "privado"}, to=remetente_sid)
    else:
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": "O jogador está offline ou longe.", "tipo": "erro"}, to=remetente_sid)

@socketio.on('aceitarAmizade')
def handle_aceitar_amizade(dados):
    meu_sid = request.sid
    jogador = _authenticated_socket_player()
    dados = dados if isinstance(dados, dict) else {}
    if not jogador: return

    meu_id = str(jogador['char_id'])
    amigo_id = str(dados.get('amigo_id') or '')
    convite = socket_invites.consume('amizade', meu_sid, meu_id, sender_char_id=amigo_id)
    amigo_online = jogadores_online.get(convite.get('sender_sid')) if convite else None
    if (
        not convite
        or not amigo_online
        or str(amigo_online.get('char_id')) != amigo_id
        or not ObjectId.is_valid(amigo_id)
        or amigo_id == meu_id
    ):
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": "Convite de amizade inválido ou expirado.", "tipo": "erro"}, to=meu_sid)
        return

    meu_db = users_collection.find_one({"_id": ObjectId(meu_id)})
    amigo_db = users_collection.find_one({"_id": ObjectId(amigo_id)})
    if not meu_db or not amigo_db:
        return
    meu_nome = meu_db.get('character_name', jogador.get('nome', 'Herói'))
    amigo_nome = amigo_db.get('character_name', amigo_online.get('nome', 'Herói'))

    users_collection.update_one({"_id": ObjectId(meu_id)}, {"$addToSet": {"amigos": {"id": amigo_id, "nome": amigo_nome}}})
    users_collection.update_one({"_id": ObjectId(amigo_id)}, {"$addToSet": {"amigos": {"id": meu_id, "nome": meu_nome}}})

    emit('novaMensagemChat', {"remetente": "Sistema", "texto": f"🤝 {meu_nome} aceitou o teu pedido de amizade!", "tipo": "privado"}, to=convite['sender_sid'])
    emit('novaMensagemChat', {"remetente": "Sistema", "texto": f"🤝 Agora és amigo de {amigo_nome}!", "tipo": "privado"}, to=meu_sid)

@socketio.on('pedirListaAmigos')
def handle_pedir_amigos():
    meu_sid = request.sid
    # 🛡️ Proteção: Verifica se quem pediu está na lista de online
    if meu_sid not in jogadores_online: return
    
    meu_id = jogadores_online[meu_sid]['char_id']
    jogador = users_collection.find_one({"_id": ObjectId(meu_id)})
    
    if jogador:
        amigos_salvos = jogador.get("amigos", [])
        amigos_enriquecidos = []
        
        # 🔍 Cria um "radar" instantâneo com os IDs de todo mundo que está online agora no servidor
        ids_online = {str(info.get('char_id')) for info in jogadores_online.values()}
        
        for amg in amigos_salvos:
            amigo_id = str(amg.get("id"))
            
            # 🟢 MÁGICA DO ONLINE: Checa se o ID do amigo está no radar
            ta_online = amigo_id in ids_online
            
            # 📖 MÁGICA DO AVATAR/LEVEL: Busca os dados reais do amigo no banco
            amigo_db = users_collection.find_one({"_id": ObjectId(amigo_id)})
            
            level_real = 1
            pontos_pvp = 0
            avatar_real = "avatar_padrao_m"
            
            if amigo_db:
                level_real = amigo_db.get("level", 1)
                pontos_pvp = max(0, _safe_int(amigo_db.get("pvp_points"), 0))
                ac = amigo_db.get("avatar_customizado")
                if ac and ac != "padrao":
                    avatar_real = ac.get("path", ac) if isinstance(ac, dict) else ac
                else:
                    avatar_real = amigo_db.get("avatar", "avatar_padrao_m")
                
            # 🔧 A CORREÇÃO NA LISTA DE AMIGOS
            nome_puro = avatar_real.split("/")[-1].replace(".png", "")
            if not nome_puro.startswith("avatar_") and "cunminicon" not in nome_puro:
                nome_puro = f"avatar_{nome_puro}"
                
            avatar_real = f"https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/avatares/{nome_puro}.png"
               
            # Monta o pacote completo para enviar ao JavaScript
            amigos_enriquecidos.append({
                "id": amigo_id,
                "nome": amg.get("nome", "Desconhecido"),
                "online": ta_online,
                "level": level_real,
                "pvp_points": pontos_pvp,
                "avatar": avatar_real
            })
            
        emit('receberListaAmigos', amigos_enriquecidos, to=meu_sid)
                    
@socketio.on('entrarRegiao')
def handle_entrar_regiao(data):
    player_sid = request.sid
    data = data if isinstance(data, dict) else {}
    char_id = data.get('char_id')

    def rejeitar_registro(codigo, mensagem):
        previous_player = jogadores_online.pop(player_sid, None)
        if previous_player:
            emit('jogadorSaiu', player_sid, broadcast=True, include_self=False)
        emit(
            'registroRegiaoFalhou',
            {'codigo': codigo, 'mensagem': mensagem},
            to=player_sid
        )

    if not char_id:
        rejeitar_registro(
            'personagem_ausente',
            'Escolha um personagem na tela de entrada para conectar ao mundo.'
        )
        return

    char_id = str(
        char_id
    )
    native_identity = app_socket_identities.get(player_sid)
    if native_identity:
        selected_character_id = str(native_identity.get('selected_character_id') or '')
        if selected_character_id != char_id or not ObjectId.is_valid(char_id):
            rejeitar_registro('personagem_invalido', 'Este herói não está selecionado nesta sessão.')
            return
        from modules import portal_auth
        account = native_identity['account']
        character = users_collection.find_one({
            '_id': ObjectId(char_id),
            **portal_auth.character_owner_query(account),
        })
        if not character:
            rejeitar_registro('personagem_invalido', 'Este herói não pertence à sua conta.')
            return
    else:
        from modules.portal_auth import PlayerSessionError, require_player_identity
        try:
            character = require_player_identity(char_id)
        except PlayerSessionError as exc:
            rejeitar_registro('sessao_invalida', str(exc))
            return
        except Exception:
            app.logger.exception('Falha ao validar a sessão ao entrar no mapa')
            rejeitar_registro(
                'falha_validacao',
                'Não foi possível validar sua conta agora. Reconecte ao jogo.'
            )
            return

    nova_regiao = str(
        data.get(
            'regiao',
            'capital_eldora'
        )
        or 'capital_eldora'
    )

    # ==========================================
    # 🏰 DESCOBRIR REGIÃO ANTERIOR
    # ==========================================
    regiao_anterior = None

    info_atual = jogadores_online.get(
        player_sid
    )

    if (
        info_atual
        and str(
            info_atual.get(
                'char_id'
            )
        ) == char_id
    ):
        regiao_anterior = (
            info_atual.get(
                'regiao'
            )
        )

    sids_para_remover = [
        sid
        for sid, info
        in jogadores_online.items()
        if (
            str(
                info.get(
                    'char_id'
                )
            ) == char_id
            and sid != player_sid
        )
    ]

    # Se o navegador abriu outro socket, ainda conseguimos
    # descobrir de qual região o jogador estava vindo.
    if not regiao_anterior:

        for old_sid in sids_para_remover:

            old_info = (
                jogadores_online.get(
                    old_sid
                )
                or {}
            )

            regiao_antiga_socket = (
                old_info.get(
                    'regiao'
                )
            )

            if regiao_antiga_socket:
                regiao_anterior = (
                    regiao_antiga_socket
                )
                break

    # ==========================================
    # 🚪 JOGADOR ESTÁ FORA DA DUNGEON
    # ==========================================
    #
    # Chamamos mesmo se não soubermos a região
    # anterior. Se não houver vínculo de dungeon,
    # sair_dungeon_jogador() simplesmente não faz nada.
    #
    # Isso também limpa corretamente um vínculo antigo
    # depois de queda de conexão / fechamento do jogo.
    # ==========================================
    if nova_regiao != "dungeon_01":
        sistema_cacada.sair_dungeon_jogador(
            char_id
        )

    for old_sid in sids_para_remover:
        _flush_pet_movement(jogadores_online.get(old_sid))
        emit(
            'desconectarDuplicado',
            {},
            to=old_sid
        )

        jogadores_online.pop(
            old_sid,
            None
        )

        emit(
            'jogadorSaiu',
            old_sid,
            broadcast=True
        )

    if player_sid in jogadores_online:
        _flush_pet_movement(jogadores_online[player_sid])

    try:
        from modules import companions
        pet_incubating = bool(companions.load(char_id).get('incubation'))
    except Exception:
        pet_incubating = False

    from modules.map_movement import safe_position
    from modules.chat_translation import normalizar_idioma_chat
    initial_x, initial_y = safe_position(
        nova_regiao,
        data.get('x'),
        data.get('y'),
    )
    jogadores_online[player_sid] = {
        'id': player_sid,
        'account_id': str(
            native_identity['account'].get('_id')
            if native_identity
            else session.get('portal_account') or ''
        ),
        'char_id': char_id,
        'nome': character.get('character_name', 'Herói'),
        'regiao': nova_regiao,
        'x': initial_x,
        'y': initial_y,
        'skin': data.get(
            'skin',
            'aventureiro_masculino'
        ),
        'idioma_chat': normalizar_idioma_chat(data.get('idioma_chat', 'pt')),
        '_pet_incubating': pet_incubating,
        '_pet_distance': 0,
    }
    _ensure_pet_distance_worker()
    
    emit('jogadoresAtuais', jogadores_online, to=player_sid)
    emit(
        'registroRegiaoConfirmado',
        {
            'regiao': nova_regiao,
            'total': len(jogadores_online),
            'x': initial_x,
            'y': initial_y,
        },
        to=player_sid
    )
    emit('novoJogador', jogadores_online[player_sid], broadcast=True, include_self=False)
    
    if sistema_invasao_mapa.evento_ativo:
        emit(
            'spawnMonstrosInvasao',
            sistema_invasao_mapa.monstros_vivos,
            to=player_sid
        )

    # ==========================================
    # 👥 DESCOBRIR PARTY ANTES DE CARREGAR MOBS
    # ==========================================
    grupo_atual = obter_grupo_do_jogador(
        char_id
    )

    group_id = None
    group_members = None

    if grupo_atual:

        group_id = str(
            grupo_atual.get(
                "_id"
            )
            or ""
        )

        group_members = (
            _ids_participantes_grupo(
                grupo_atual
            )
        )

        emit(
            'atualizarListaGrupo',
            grupo_atual,
            to=player_sid
        )

    # ==========================================
    # 👹 CARREGAR MOBS
    # ==========================================
    if nova_regiao == "pradaria_inicial":
        try:
            from modules.quest_caravana import preparar_encontro, iniciar_ia_caravana

            caravana = preparar_encontro(character, sistema_cacada)
            if caravana:
                emit("caravanaQuestAtiva", caravana, to=player_sid)
                iniciar_ia_caravana(
                    char_id,
                    player_sid,
                    sistema_cacada,
                    socketio,
                    lambda: (
                        str((jogadores_online.get(player_sid) or {}).get("char_id")) == str(char_id)
                        and (jogadores_online.get(player_sid) or {}).get("regiao") == "pradaria_inicial"
                    ),
                )
        except Exception:
            app.logger.exception("Falha ao preparar o encontro da caravana")

    mobs_da_regiao = (
        sistema_cacada.obter_mobs_regiao(
            data.get(
                'regiao',
                'capital_eldora'
            ),
            user_id=char_id,
            group_id=group_id,
            group_members=group_members
        )
    )

    emit(
        'carregarMobsMapa',
        mobs_da_regiao,
        to=player_sid
    )
    
    # 🌌 FENDA DIMENSIONAL — se o jogador entrou no mapa depois do spawn,
    # envia o evento ativo para ele desenhar portal/mobs sem depender de reload.
    try:
        from modules.events import dimensional_boss_manager as dbm

        evento_dimensional = dbm.serializar_evento()

        if evento_dimensional and evento_dimensional.get("evento_id"):
            mapa_fenda = evento_dimensional.get("mapa") or evento_dimensional.get("regiao") or "mapa_desconhecido"

            emit("fendaDimensionalSurgiu", {
                "evento": evento_dimensional,
                "evento_id": evento_dimensional.get("evento_id"),
                "mapa": mapa_fenda,
                "regiao": mapa_fenda,
                "silencioso": True,
                "mensagem": f"🌌 Uma Fenda Dimensional está ativa em {mapa_fenda}!"
            }, to=player_sid)

    except Exception as e:
        print(f"⚠️ [DIMENSIONAL SOCKET] Falha ao enviar Fenda ativa ao entrar no mapa: {e}")

    # 📜 CARREGAR HISTÓRICO NA TELA DO JOGADOR 📜
    nome_jogador = data.get('nome', 'Herói')
    
    cursor_chat_lido = obter_cursor_leitura_chat_global(char_id)
    from modules.chat_translation import (
        detectar_idioma_mensagem,
        enfileirar_traducao,
        normalizar_idioma_chat,
        tradutor_chat_disponivel,
        texto_pode_ser_traduzido,
    )
    idioma_destino_chat = normalizar_idioma_chat(
        jogadores_online[player_sid].get('idioma_chat', 'pt')
    )
    mensagens_historico = []

    def preparar_mensagem_historico(msg, pacote, propria=False):
        texto = str(pacote.get('texto') or '')
        origem_salva = msg.get('idioma_origem')
        idioma_origem = (
            normalizar_idioma_chat(origem_salva)
            if origem_salva
            else detectar_idioma_mensagem(texto, idioma_destino_chat)
        )
        traducao = None
        if (
            not propria
            and idioma_origem != idioma_destino_chat
            and tradutor_chat_disponivel()
            and texto_pode_ser_traduzido(texto)
        ):
            traducao = (str(pacote['id']), texto, idioma_origem)
        data_envio = msg.get('data_envio')
        timestamp = data_envio.timestamp() if hasattr(data_envio, 'timestamp') else 0
        mensagens_historico.append((pacote, traducao, timestamp))

    hist_global = list(chat_collection.find({"alvo": "global"}).sort("data_envio", -1).limit(30))
    for msg in reversed(hist_global):
        remetente_id = str(msg.get('remetente_char_id') or '')
        propria = (
            remetente_id == str(char_id)
            if remetente_id
            else msg.get('remetente') == jogadores_online[player_sid].get('nome')
        )
        pacote = {
            "id": str(msg.get("_id", "")),
            "remetente": msg.get("remetente", "Herói"),
            "texto": msg.get("texto", ""),
            "tipo": msg.get("tipo", "global"),
            "historico": True,
            "nao_lida": mensagem_global_nao_lida(msg.get("_id"), cursor_chat_lido),
            "avatar": msg.get("avatar", ""),
        }
        preparar_mensagem_historico(msg, pacote, propria)

    # O grupo ativo vem do personagem autenticado, então o filtro limita o histórico aos membros.
    if group_id:
        hist_grupo = list(chat_collection.find({
            "alvo": "grupo",
            "group_id": str(group_id),
        }).sort("data_envio", -1).limit(30))
        for msg in reversed(hist_grupo):
            remetente_id = str(msg.get('remetente_char_id') or '')
            propria = (
                remetente_id == str(char_id)
                if remetente_id
                else msg.get('remetente') == jogadores_online[player_sid].get('nome')
            )
            pacote = {
                "id": str(msg.get("_id", "")),
                "remetente": msg.get("remetente", "Herói"),
                "texto": msg.get("texto", ""),
                "tipo": "grupo",
                "canal": "grupo",
                "historico": True,
                "avatar": msg.get("avatar", ""),
            }
            preparar_mensagem_historico(msg, pacote, propria)

    # Carrega somente o histórico do clã do personagem atual.
    try:
        from modules.clan.clan_manager import obter_cla_do_jogador

        cla_atual = obter_cla_do_jogador(char_id, reparar_vinculo=False)
        if cla_atual:
            hist_cla = list(chat_collection.find({
                "alvo": "cla",
                "clan_id": str(cla_atual.get("_id")),
            }).sort("data_envio", -1).limit(30))
            for msg in reversed(hist_cla):
                remetente_id = str(msg.get('remetente_char_id') or '')
                propria = (
                    remetente_id == str(char_id)
                    if remetente_id
                    else msg.get('remetente') == jogadores_online[player_sid].get('nome')
                )
                pacote = {
                    "id": str(msg.get("_id", "")),
                    "remetente": msg.get("remetente", "Herói"),
                    "texto": msg.get("texto", ""),
                    "tipo": "cla",
                    "canal": "guilda",
                    "historico": True,
                    "avatar": msg.get("avatar", ""),
                }
                preparar_mensagem_historico(msg, pacote, propria)
    except Exception:
        app.logger.exception("Falha ao carregar histórico do chat do clã")
        
    hist_privado = list(mensagens_offline_col.find({
        "$or": [{"destinatario": nome_jogador}, {"remetente": nome_jogador}]
    }).sort("data_envio", -1).limit(30))
    

    for msg in reversed(hist_privado):
        propria = msg.get("remetente") == jogadores_online[player_sid].get('nome')
        if propria:
            rem_format = f"Para {msg['destinatario']}"
            nome_p = msg['destinatario']
            foi_lida = True
        else:
            rem_format = msg["remetente"]
            nome_p = msg["remetente"]
            foi_lida = msg.get("lida", False)
        pacote = {
            "id": str(msg.get("_id", "")),
            "remetente": rem_format,
            "texto": msg.get("texto", ""),
            "tipo": "privado",
            "canal": "amigos",
            "nome_puro": nome_p,
            "historico": True,
            "nao_lida": not foi_lida,
            "avatar": msg.get("avatar", ""),
        }
        preparar_mensagem_historico(msg, pacote, propria)

    historico_para_traduzir = sorted(
        (item for item in mensagens_historico if item[1]),
        key=lambda item: item[2],
        reverse=True,
    )[:12]
    ids_historico_pendentes = {item[1][0] for item in historico_para_traduzir}
    for pacote, traducao, _timestamp in mensagens_historico:
        if traducao and traducao[0] in ids_historico_pendentes:
            pacote['traducao_pendente'] = True
        emit('novaMensagemChat', pacote, to=player_sid)

    for _pacote, (id_mensagem, texto, idioma_origem), _timestamp in historico_para_traduzir:
        enfileirar_traducao(
            socketio,
            id_mensagem,
            texto,
            idioma_origem,
            {idioma_destino_chat: [player_sid]},
        )
@socketio.on('marcarChatGlobalLido')
def handle_marcar_chat_global_lido(_dados=None):
    player_sid = request.sid
    jogador = jogadores_online.get(player_sid)
    if not jogador or not jogador.get('char_id'):
        return

    char_id = str(jogador['char_id'])
    ultima_mensagem = chat_collection.find_one(
        {"alvo": "global"},
        sort=[("_id", -1)],
        projection={"_id": 1},
    )
    cursor = (
        ultima_mensagem["_id"]
        if ultima_mensagem
        else ObjectId.from_datetime(datetime.utcnow())
    )
    chat_leituras_collection.update_one(
        {"char_id": char_id},
        {
            "$set": {
                "char_id": char_id,
                "ultimo_id_lido": cursor,
                "atualizado_em": datetime.utcnow(),
            }
        },
        upsert=True,
    )
        
@socketio.on('enviarAcaoMapa')
def handle_acao_mapa(dados):
    player_sid = request.sid
    if player_sid not in jogadores_online: return
    
    char_id = str(jogadores_online[player_sid]['char_id'])
    
    # Manda os dois RGs! O 'char_id' pro dono reconhecer, e o 'socket_id' pros outros acharem!
    emit('acaoMapa', {
        "char_id": char_id,
        "socket_id": player_sid,
        "tipo": dados.get("tipo"),
        "valor": dados.get("valor")
    }, broadcast=True)

@socketio.on('ativarEstatuaPedroca')
def handle_ativar_estatua_pedroca(_dados=None):
    from modules.map_interactions import validate_statue_activation
    import time

    player_sid = request.sid
    jogador = jogadores_online.get(player_sid)
    autorizado, erro, _estatua = validate_statue_activation(
        jogador,
        now=time.monotonic(),
    )
    if not autorizado:
        emit('estatuaPedrocaFalhou', {
            'estatua_id': 'estatua_pedroca',
            'erro': erro,
        }, to=player_sid)
        return {'sucesso': False, 'erro': erro}

    regiao = str(jogador.get('regiao') or '')

    emit('estatuaPedrocaAtivada', {
        'regiao': regiao,
        'estatua_id': 'estatua_pedroca',
        'char_id': str(jogador.get('char_id') or ''),
        'socket_id': player_sid
    }, broadcast=True)
    return {'sucesso': True}
                    
@socketio.on('mover')
def handle_move(data):
    if request.sid in jogadores_online:
        from modules import companions
        from modules.map_movement import authorize_move
        import time
        data = data if isinstance(data, dict) else {}
        _ensure_pet_distance_worker()
        online = jogadores_online[request.sid]
        now = time.monotonic()
        authorized_x, authorized_y, corrected = authorize_move(
            online,
            data.get('x'),
            data.get('y'),
            now=now,
        )
        with _pet_distance_lock:
            sample, distance = companions.movement_distance(
                online.get('_pet_sample'),
                online.get('regiao'),
                authorized_x,
                authorized_y,
                now,
            )
            online['_pet_sample'] = sample
            online['_pet_distance'] = online.get('_pet_distance', 0) + distance
        online.update({'x': authorized_x, 'y': authorized_y})
        emit('movimentoConfirmado', {
            'x': authorized_x,
            'y': authorized_y,
            'sequence': data.get('sequence'),
            'corrigido': corrected,
        }, to=request.sid)
        emit('jogadorMoveu', {
            'id': request.sid,
            'x': authorized_x,
            'y': authorized_y,
        }, broadcast=True, include_self=False)

@socketio.on('atualizarVisual')
def handle_atualizar_visual(dados):
    if request.sid in jogadores_online:
        jogadores_online[request.sid]['skin'] = dados.get('skin')
        emit('visualAtualizado', {'id': request.sid, 'skin': dados.get('skin')}, broadcast=True, include_self=False)
        
@socketio.on('disconnect')
def handle_disconnect():
    app_socket_identities.pop(request.sid, None)
    socket_invites.discard_socket(request.sid)
    _retirar_fila_coliseu(request.sid)
    _encerrar_duelo_coliseu_ao_desconectar(request.sid)
    if request.sid in jogadores_online:
        _flush_pet_movement(jogadores_online[request.sid])

        jogadores_online.pop(
            request.sid,
            None
        )

        emit(
            'jogadorSaiu',
            request.sid,
            broadcast=True
        )

@socketio.on('pedirCuraCatedral')
def curar_jogador_catedral(data):
    player = _authenticated_socket_player(data.get('player_id'))
    if not player:
        return
    player_id = player['char_id']
    pdata = users_collection.find_one({"_id": ObjectId(player_id)})
    if pdata:
        users_collection.update_one({"_id": ObjectId(player_id)}, {"$set": {"current_hp": pdata.get('max_hp', 100)}})
        emit('pocaoUsadaSucesso', {'player_id': player_id, 'msg': 'Cura Divina!', 'cor': '#2ecc71'}, broadcast=True)

@socketio.on('sofrerDanoInvasao')
def handle_sofrer_dano_invasao(dados):
    dados = dados if isinstance(dados, dict) else {}
    player = _authenticated_socket_player(dados.get('player_id'))
    online = jogadores_online.get(request.sid) or {}
    if player and online.get("regiao") == "capital_eldora":
        sistema_invasao_mapa.jogador_levou_dano_minion(player['char_id'], player.get('nome', 'Herói'), users_collection)

@socketio.on('atacarMonstroInvasao')
def handle_atacar_monstro(dados):
    dados = dados if isinstance(dados, dict) else {}
    player = _authenticated_socket_player(dados.get('player_id'))
    if not player:
        return
    player_id = player['char_id']
    player_nome = player.get('nome', 'Herói')
    online = jogadores_online.get(request.sid) or {}

    if not sistema_invasao_mapa.evento_ativo:
        emit('erroGeral', {'mensagem': "A invasão não está ativa."}, to=request.sid)
        return

    if online.get("regiao") != "capital_eldora":
        emit('erroGeral', {'mensagem': "Você precisa estar na Capital para defender o reino."}, to=request.sid)
        return

    if str(player_id) in sistema_invasao_mapa.eliminados:
        emit('erroGeral', {'mensagem': "Você foi eliminado desta invasão."}, to=request.sid)
        return

    monstro_id = str(dados.get('monstro_id') or '')
    
    # 1. Verifica se a invasão está ativa e se o monstro existe
    monstro = sistema_invasao_mapa.monstros_vivos.get(monstro_id)
    if not monstro:
        emit('erroGeral', {'mensagem': "A criatura já foi derrotada ou fugiu!"}, to=request.sid)
        return

    try:
        jogador_x = float(online.get("x"))
        jogador_y = float(online.get("y"))
        distancia = math.hypot(jogador_x - float(monstro.get("x")), jogador_y - float(monstro.get("y")))
    except (TypeError, ValueError):
        distancia = float("inf")

    if not math.isfinite(distancia) or distancia >= 70:
        emit('erroGeral', {'mensagem': "Aproxime-se da criatura para atacar."}, to=request.sid)
        return

    if not sistema_invasao_mapa.registrar_cooldown_ataque(player_id):
        return
        
    # 2. Chama o sistema de Invasão (e não o battle_manager)
    # Passamos o 'users_collection' para ler os status
    # Passamos o 'jogadores_online' para puxar as conexões do Grupo
    try:
        sistema_invasao_mapa.processar_ataque(
            monstro_id,
            player_id,
            player_nome,
            users_collection,
            jogadores_online
        )
    except Exception:
        app.logger.exception("Falha ao processar ataque na invasão")
        emit('erroGeral', {'mensagem': "Não foi possível iniciar esse combate agora."}, to=request.sid)

@socketio.on('checarStatusInvasao')
def handle_check_status():
    if sistema_invasao_mapa.evento_ativo or sistema_invasao_mapa.preparacao_ativa:
        restante = int(sistema_invasao_mapa.tempo_final_evento - time.time())
        if restante > 0:
            emit('statusInvasaoAtual', {"ativo": True, "onda": sistema_invasao_mapa.onda_atual if sistema_invasao_mapa.evento_ativo else 0, "tempo_restante": restante})
    if sistema_invasao_mapa.evento_ativo:
        sistema_invasao_mapa._emitir_status_frentes(destinatario=request.sid)
    else:
        emit('statusInvasaoFrentes', {"ativo": False, "frentes": []}, to=request.sid)

@socketio.on('usarPocaoMapa')
def handle_usar_pocao(data):
    from modules.player.inventory import consume_item
    from modules.game_data.items import ITEMS_DATA 
    from modules.player.stats import get_player_total_stats
    import asyncio
    
    player = _authenticated_socket_player(data.get('player_id'))
    if not player:
        return
    player_id = player['char_id']
    tipo_pocao = data.get('tipo') 
    jogador = users_collection.find_one({"_id": ObjectId(player_id)})
    if not jogador: return
    
    # 👇 Calcula o limite real da classe incluindo os bônus! 👇
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        
    totals = loop.run_until_complete(get_player_total_stats(jogador))
    hp_max_real = int(totals.get("max_hp", 100))
    mp_max_real = int(totals.get("max_mana", 50))
    
    item_id = jogador.get("pocao_equipada_hp", "pocao_cura_leve") if tipo_pocao == 'hp' else jogador.get("pocao_equipada_mp", "pocao_energia_fraca") 
        
    if consume_item(jogador, item_id, 1):
        efeitos = ITEMS_DATA.get(item_id, {}).get("effects", {})
        if tipo_pocao == 'hp':
            cura = efeitos.get("heal", 50) 
            # ✅ Usa hp_max_real para travar a barra no número certo
            jogador['current_hp'] = min(hp_max_real, jogador.get('current_hp', 0) + cura)
            emit('pocaoUsadaSucesso', {'player_id': player_id, 'msg': f"+{cura} HP", 'cor': "#2ecc71"}, to=request.sid)
        else:
            cura = efeitos.get("mana", 100) 
            # ✅ Usa mp_max_real para travar a barra no número certo (ex: 155)
            jogador['current_mp'] = min(mp_max_real, jogador.get('current_mp', 0) + cura)
            emit('pocaoUsadaSucesso', {'player_id': player_id, 'msg': f"+{cura} MP", 'cor': "#3498db"}, to=request.sid)
            
        users_collection.replace_one({"_id": ObjectId(player_id)}, jogador)
    else:
        emit('erroGeral', {'mensagem': f"Sem poção na mochila!"}, to=request.sid)
        
@socketio.on('jogadorSofreuDanoFatalInvasao')
def handle_morte_jogador(data):
    data = data if isinstance(data, dict) else {}
    player = _authenticated_socket_player(data.get('player_id'))
    online = jogadores_online.get(request.sid) or {}
    if not player or online.get("regiao") != "capital_eldora":
        return
    sistema_invasao_mapa.jogador_morreu(
        player['char_id'], player.get('nome', 'Herói'), users_collection
    )

@socketio.on('jogadorLevouDanoMinion')
def handle_dano_minion(data):
    data = data if isinstance(data, dict) else {}
    player = _authenticated_socket_player(data.get('player_id'))
    online = jogadores_online.get(request.sid) or {}
    if player and online.get("regiao") == "capital_eldora":
        sistema_invasao_mapa.jogador_levou_dano_minion(player['char_id'], player.get('nome', 'Herói'), users_collection)
        
@socketio.on('jogadorLevouDanoBoss')
def handle_dano_boss(data):
    data = data if isinstance(data, dict) else {}
    player = _authenticated_socket_player(data.get('player_id'))
    online = jogadores_online.get(request.sid) or {}
    if player and online.get("regiao") == "capital_eldora":
        sistema_invasao_mapa.jogador_levou_dano_boss(player['char_id'], player.get('nome', 'Herói'), users_collection)

@socketio.on('enviarConviteDuelo')
def handle_convite_duelo(dados):
    remetente_sid = request.sid
    remetente = _authenticated_socket_player()
    dados = dados if isinstance(dados, dict) else {}
    if not remetente: return

    remetente_id = str(remetente.get('char_id') or '')
    alvo_id = str(dados.get('alvo_id') or '')
    if not ObjectId.is_valid(alvo_id) or alvo_id == remetente_id:
        return
    
    # 1. Procura o alvo online
    alvo_sid = None
    for sid, info in jogadores_online.items():
        if str(info.get('char_id')) == str(alvo_id):
            alvo_sid = sid
            break
            
    if alvo_sid:
        # Verifica se alguém já está num duelo (precisaremos da flag 'em_combate' no dicionário)
        if remetente.get('em_combate') or jogadores_online[alvo_sid].get('em_combate'):
            emit('novaMensagemChat', {"remetente": "Sistema", "texto": "❌ Um dos jogadores já está em combate!", "tipo": "erro"}, to=remetente_sid)
            return

        socket_invites.issue('duelo', alvo_sid, remetente_sid, remetente_id, alvo_id)

        emit('receberConviteDuelo', {
            "remetente_id": remetente['char_id'], 
            "remetente_nome": remetente['nome']
        }, to=alvo_sid)
        
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": "⚔️ Desafio de duelo enviado!", "tipo": "privado"}, to=remetente_sid)
    else:
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": "❌ O herói está offline ou muito longe.", "tipo": "erro"}, to=remetente_sid)

@socketio.on('recusarDuelo')
def handle_recusar_duelo(dados):
    meu_sid = request.sid
    jogador = _authenticated_socket_player()
    dados = dados if isinstance(dados, dict) else {}
    if not jogador: return
    desafiante_id = str(dados.get('desafiante_id') or '')
    convite = socket_invites.consume('duelo', meu_sid, jogador['char_id'], sender_char_id=desafiante_id)
    if not convite:
        return
    meu_nome = jogador.get('nome', 'Herói')
    if convite['sender_sid'] in jogadores_online:
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": f"❌ {meu_nome} recusou o seu desafio.", "tipo": "erro"}, to=convite['sender_sid'])

@socketio.on('aceitarDuelo')
def handle_aceitar_duelo(dados):
    jogador_b_sid = request.sid
    jogador_b_info = _authenticated_socket_player()
    dados = dados if isinstance(dados, dict) else {}
    if not jogador_b_info: return
    desafiante_id = str(dados.get('desafiante_id') or '')
    convite = socket_invites.consume('duelo', jogador_b_sid, jogador_b_info['char_id'], sender_char_id=desafiante_id)
    jogador_a_sid = convite.get('sender_sid') if convite else None
    jogador_a_info = jogadores_online.get(jogador_a_sid) if jogador_a_sid else None
    if (
        not convite
        or not jogador_a_info
        or str(jogador_a_info.get('char_id')) != desafiante_id
    ):
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": "❌ O desafiante fugiu ou desconectou.", "tipo": "erro"}, to=jogador_b_sid)
        return

    if jogador_a_info.get('em_combate') or jogador_b_info.get('em_combate'):
        emit('novaMensagemChat', {"remetente": "Sistema", "texto": "❌ Um dos jogadores já está em combate!", "tipo": "erro"}, to=jogador_b_sid)
        return

    # 1. Trava os jogadores no mapa
    jogadores_online[jogador_a_sid]['em_combate'] = True
    jogadores_online[jogador_b_sid]['em_combate'] = True

    # 2. Busca os dados reais no banco de dados e calcula os status
    player_a_db = users_collection.find_one({"_id": ObjectId(jogador_a_info['char_id'])})
    player_b_db = users_collection.find_one({"_id": ObjectId(jogador_b_info['char_id'])})

    stats_a = get_combat_stats_sync(player_a_db)
    stats_b = get_combat_stats_sync(player_b_db)

    player_a_db = aplicar_combat_stats_no_player(player_a_db, stats_a)
    player_b_db = aplicar_combat_stats_no_player(player_b_db, stats_b)

    # Define HP/MP iniciais do duelo
    hp_a = int(stats_a.get('current_hp', stats_a.get('max_hp', 1)))
    hp_b = int(stats_b.get('current_hp', stats_b.get('max_hp', 1)))

    # 3. Cria a sessão do Duelo
    duelo_id = f"duelo_{jogador_a_info['char_id']}_{jogador_b_info['char_id']}"
    
    duelos_ativos[duelo_id] = {
        "id": duelo_id,
        "jogador_a": {"sid": jogador_a_sid, "db": player_a_db, "stats": stats_a, "hp": hp_a, "mp": stats_a.get("current_mp", stats_a.get("max_mana", 50))},
        "jogador_b": {"sid": jogador_b_sid, "db": player_b_db, "stats": stats_b, "hp": hp_b, "mp": stats_b.get("current_mp", stats_b.get("max_mana", 50))},
        "turno_de": jogador_a_sid # O desafiante começa atacando
    }

    # 4. Formata o pacote visual para o Frontend (combate.js)
    estado_para_a = {
        "duelo_id": duelo_id,
        "regiao": jogador_a_info.get('regiao', 'capital_eldora'), # 👈 AQUI: Pega o mapa exato onde vocês estão!
        "oponente_nome": jogador_b_info['nome'],
        "oponente_skin": jogador_b_info['skin'],
        "oponente_level": player_b_db.get('level', 1),
        "oponente_hp": hp_b,
        "oponente_max_hp": stats_b.get('max_hp', 1),
        "meu_level": player_a_db.get('level', 1),
        "meu_hp": hp_a,
        "meu_max_hp": stats_a.get('max_hp', 1),
        "meu_mp": stats_a.get("current_mp", stats_a.get("max_mana", 50)),
        "meu_max_mp": stats_a.get('max_mana', 50),
        "minha_vez": True 
    }
    
    estado_para_b = {
        "duelo_id": duelo_id,
        "regiao": jogador_b_info.get('regiao', 'capital_eldora'), # 👈 AQUI TAMBÉM!
        "oponente_nome": jogador_a_info['nome'],
        "oponente_skin": jogador_a_info['skin'],
        "oponente_level": player_a_db.get('level', 1),
        "oponente_hp": hp_a,
        "oponente_max_hp": stats_a.get('max_hp', 1),
        "meu_level": player_b_db.get('level', 1),
        "meu_hp": hp_b,
        "meu_max_hp": stats_b.get('max_hp', 1),
        "meu_mp": stats_b.get("current_mp", stats_b.get("max_mana", 50)),
        "meu_max_mp": stats_b.get('max_mana', 50),
        "minha_vez": False
    }

    emit('iniciarArenaPvP', estado_para_a, to=jogador_a_sid)
    emit('iniciarArenaPvP', estado_para_b, to=jogador_b_sid)

# 👇 Adicione isso junto aos outros ouvintes do Socket.IO no main.py 👇
      
def buscar_jogador(uid):
    query = []
    try:
        query.append({"_id": ObjectId(uid)})
    except (errors.InvalidId, TypeError):
        pass

    if str(uid).isdigit(): query.append({"telegram_id": int(uid)})
    query.append({"telegram_id": str(uid)})
    query.append({"username": str(uid)})
    return db.users.find_one({"$or": query})    

def notificar_dano_party(char_id, hp_atual, max_hp, mp_atual, max_mp):
    grupo = parties_collection.find_one({"membros": str(char_id)})
    if grupo:
        hp_pct = (hp_atual / max_hp) * 100 if max_hp > 0 else 0
        mp_pct = (mp_atual / max_mp) * 100 if max_mp > 0 else 0
        
        for membro_id in grupo.get('membros', []):
            for sid, info in jogadores_online.items():
                if str(info['char_id']) == str(membro_id):
                    socketio.emit('atualizarStatusParty', {
                        'char_id': str(char_id), 'hp_pct': hp_pct, 'mp_pct': mp_pct
                    }, room=sid)

# ==============================================================================
# ⛺ ROTA DA LOJA DO MERCADOR
# ==============================================================================
@app.route('/api/loja/comprar', methods=['POST'])
def loja_comprar():
    try:
        dados = request.json
        user_id = dados.get('user_id')
        item_id = dados.get('item_id')
        preco = int(dados.get('preco', 0))

        # 1. Busca o jogador no banco de dados pelo ID
        player = users_collection.find_one({"_id": ObjectId(user_id)})
        if not player:
            return jsonify({"erro": "Jogador não encontrado no banco de dados!"})

        # 2. Verifica o bolso do cliente (Ouro)
        ouro_atual = player.get("gold", 0)
        if ouro_atual < preco:
            return jsonify({"erro": f"Ouro insuficiente! Você tem {ouro_atual}💰 e precisa de {preco}💰."})

        # 3. Calcula o troco e prepara a mochila
        novo_ouro = ouro_atual - preco
        inventario = player.get("inventory", [])
        inventario.append(item_id) # Coloca a poção na lista

        # 4. Salva a transação no MongoDB!
        users_collection.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"gold": novo_ouro, "inventory": inventario}}
        )

        return jsonify({"sucesso": True, "novo_ouro": novo_ouro})

    except Exception as e:
        return jsonify({"erro": f"Erro na loja: {str(e)}"})

async def telegram_error_handler(update, context):
    erro = context.error

    # Falhas temporárias de conexão com o Telegram.
    # O polling já tenta reconectar automaticamente.
    if isinstance(erro, NetworkError):
        return

    # Erros reais do bot continuam aparecendo.
    print(f"🚨 Erro inesperado no Bot Telegram: {erro}")

def run_bot():
    """Roda o bot do Telegram num loop isolado."""

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)

    while True:
        try:
            application = (
                Application
                .builder()
                .token(TELEGRAM_TOKEN)
                .build()
            )

            application.add_handler(
                CommandHandler("start", start_command)
            )

            application.add_error_handler(
                telegram_error_handler
            )

            print(
                "🤖 Corvos mensageiros a postos! "
                "Bot do Telegram escutando /start..."
            )

            application.run_polling(
                drop_pending_updates=True,
                close_loop=False,
                bootstrap_retries=5,
                stop_signals=None
            )

            # Se terminou normalmente, não reinicia.
            break

        except (TimedOut, NetworkError):
            print(
                "⚠️ Telegram indisponível temporariamente. "
                "Nova tentativa em 10 segundos..."
            )
            time.sleep(10)

        except Exception as e:
            print(
                f"🚨 Erro ao iniciar Bot Telegram: {e}"
            )
            time.sleep(10)
# ==============================================================================
# ⚔️ SISTEMA DE PVP (DUELOS 1V1)
# ==============================================================================
duelos_ativos = {} # Guarda o estado atual de cada duelo rolando no mapa
filas_coliseu = {"evento": []}
fila_coliseu_lock = Lock()
resultado_coliseu_lock = Lock()
duelo_espelho_coliseu_lock = Lock()
espelhos_coliseu_ativos = set()
fila_coliseu_evento_id = None
fila_coliseu_entrada = {}
COLISEU_ENTRADAS_DIARIAS = DAILY_FREE_ENTRIES
COLISEU_ENTRADA_X = 4 * 32
COLISEU_ENTRADA_Y = 35 * 32
COLISEU_RAIO_FILA = 150


def _resumo_cota_coliseu(char_id):
    return get_daily_entry_quota(users_collection, char_id)


def _consumir_entradas_coliseu(char_ids):
    return consume_daily_entries(users_collection, char_ids)


def _mensagem_sem_entrada_coliseu(char_id):
    resumo = _resumo_cota_coliseu(char_id) or {}
    if resumo.get("tickets", 0) > 0:
        return "Não foi possível usar o Ticket de Entrada. Atualize o Coliseu e tente novamente."
    return "Você usou as 10 entradas gratuitas de hoje. Compre um Ticket do Coliseu na Loja da Flora por 10 💎 para continuar."


def _emitir_cota_coliseu(sid):
    info = jogadores_online.get(sid) or {}
    resumo = _resumo_cota_coliseu(info.get("char_id", ""))
    if resumo:
        socketio.emit("coliseuCota", resumo, to=sid)
    return resumo


@socketio.on("consultarCotaColiseu")
def handle_consultar_cota_coliseu(_data=None):
    sid = request.sid
    if not jogadores_online.get(sid):
        socketio.emit("coliseuCota", {"erro": "Entre no jogo para consultar suas entradas."}, to=sid)
        return
    _emitir_cota_coliseu(sid)


def _esta_no_portao_coliseu(info):
    try:
        x = float(info.get("x", 0))
        y = float(info.get("y", 0))
    except (TypeError, ValueError):
        return False
    return math.hypot(x - COLISEU_ENTRADA_X, y - COLISEU_ENTRADA_Y) <= COLISEU_RAIO_FILA


def _limite_elo_fila(segundos_esperando):
    """Amplia a faixa de Elo com a espera e remove o limite após 90 segundos."""
    if segundos_esperando < 15:
        return 100
    if segundos_esperando < 30:
        return 250
    if segundos_esperando < 60:
        return 500
    if segundos_esperando < 90:
        return 1000
    return float("inf")


def _emitir_fila_coliseu(sid, estado, mensagem, modo=None):
    socketio.emit("coliseuFila", {"estado": estado, "mensagem": mensagem, "modo": modo}, to=sid)


def _iniciar_duelo_coliseu(sid_a, sid_b, modo, event_id=None, season_number=None):
    """Prepara um duelo do Coliseu com personagens e atributos lidos no servidor."""
    info_a = jogadores_online.get(sid_a)
    info_b = jogadores_online.get(sid_b)
    if not info_a or not info_b or info_a.get("em_combate") or info_b.get("em_combate"):
        return False
    if str(info_a.get("char_id")) == str(info_b.get("char_id")):
        return False
    if modo == "evento" and any(not _esta_no_portao_coliseu(info) for info in (info_a, info_b)):
        return False
    if not ObjectId.is_valid(str(info_a.get("char_id"))) or not ObjectId.is_valid(str(info_b.get("char_id"))):
        return False

    player_a_db = users_collection.find_one({"_id": ObjectId(str(info_a["char_id"]))})
    player_b_db = users_collection.find_one({"_id": ObjectId(str(info_b["char_id"]))})
    if not player_a_db or not player_b_db:
        return False
    try:
        stats_a = get_combat_stats_sync(player_a_db)
        stats_b = get_combat_stats_sync(player_b_db)
        player_a_db = aplicar_combat_stats_no_player(player_a_db, stats_a)
        player_b_db = aplicar_combat_stats_no_player(player_b_db, stats_b)
    except Exception:
        app.logger.exception("Falha ao preparar duelo do Coliseu")
        return False

    hp_a = int(stats_a.get("current_hp", stats_a.get("max_hp", 1)))
    hp_b = int(stats_b.get("current_hp", stats_b.get("max_hp", 1)))
    consumo = _consumir_entradas_coliseu([info_a.get("char_id"), info_b.get("char_id")])
    if not consumo.get("sucesso"):
        bloqueado = str(consumo.get("bloqueado_id", ""))
        for sid, info in ((sid_a, info_a), (sid_b, info_b)):
            if str(info.get("char_id", "")) == bloqueado:
                _emitir_fila_coliseu(sid, "erro", _mensagem_sem_entrada_coliseu(bloqueado), modo)
            else:
                _emitir_fila_coliseu(sid, "erro", "O adversário não tem entradas disponíveis para esta luta.", modo)
            _emitir_cota_coliseu(sid)
        return "cota_esgotada" if consumo.get("quota") is not None else False
    _emitir_cota_coliseu(sid_a)
    _emitir_cota_coliseu(sid_b)
    duelo_id = f"coliseu_{uuid4().hex}"
    jogadores_online[sid_a]["em_combate"] = True
    jogadores_online[sid_b]["em_combate"] = True
    duelos_ativos[duelo_id] = {
        "id": duelo_id,
        "modo": modo,
        "event_id": event_id,
        "season_number": season_number,
        "jogador_a": {"sid": sid_a, "db": player_a_db, "stats": stats_a, "hp": hp_a, "mp": stats_a.get("current_mp", stats_a.get("max_mana", 50))},
        "jogador_b": {"sid": sid_b, "db": player_b_db, "stats": stats_b, "hp": hp_b, "mp": stats_b.get("current_mp", stats_b.get("max_mana", 50))},
        "turno_de": sid_a,
    }

    def estado(meu_sid, rival_sid, meu_db, rival_db, minha_vez):
        meu = jogadores_online[meu_sid]
        rival = jogadores_online[rival_sid]
        return {
            "duelo_id": duelo_id,
            "regiao": meu.get("regiao", "capital_eldora"),
            "oponente_nome": rival.get("nome", rival_db.get("character_name", "Aventureiro")),
            "oponente_skin": rival.get("skin", "aventureiro_m"),
            "oponente_level": rival_db.get("level", 1),
            "oponente_hp": rival_db.get("current_hp", rival_db.get("max_hp", 1)),
            "oponente_max_hp": rival_db.get("max_hp", 1),
            "meu_level": meu_db.get("level", 1),
            "meu_hp": meu_db.get("current_hp", meu_db.get("max_hp", 1)),
            "meu_max_hp": meu_db.get("max_hp", 1),
            "meu_mp": meu_db.get("current_mp", meu_db.get("max_mana", 50)),
            "meu_max_mp": meu_db.get("max_mana", 50),
            "minha_vez": minha_vez,
            "modo_pvp": modo,
        }

    _emitir_fila_coliseu(sid_a, "iniciada", "O adversário foi encontrado. A luta vai começar!", modo)
    _emitir_fila_coliseu(sid_b, "iniciada", "O adversário foi encontrado. A luta vai começar!", modo)
    socketio.emit("iniciarArenaPvP", estado(sid_a, sid_b, player_a_db, player_b_db, True), to=sid_a)
    socketio.emit("iniciarArenaPvP", estado(sid_b, sid_a, player_b_db, player_a_db, False), to=sid_b)
    return True


def _registrar_resultado_coliseu(duelo, vencedor_sid):
    """Grava Elo ou placar do evento uma vez, usando o vencedor calculado pelo servidor."""
    with resultado_coliseu_lock:
        if duelo.get("resultado_registrado"):
            return

        # O equipamento perde durabilidade uma vez no encerramento do duelo,
        # inclusive nas modalidades casual, ranqueada, evento e espelho.
        if not duelo.get("desgaste_durabilidade_concluido"):
            from modules.combat.durability import apply_combat_end_wear_once

            for participante in (duelo.get("jogador_a"), duelo.get("jogador_b")):
                if not participante or participante.get("espelho"):
                    continue
                player_db = participante.get("db") or {}
                player_id = player_db.get("_id")
                if player_id is None:
                    continue

                apply_combat_end_wear_once(player_db, duelo, str(player_id), amount=1)
                users_collection.update_one(
                    {"_id": player_id},
                    {"$set": {"inventory": player_db.get("inventory", {})}},
                )

            duelo["desgaste_durabilidade_concluido"] = True
            clear_all_player_cache()

        modo = duelo.get("modo", "casual")
        if modo not in ("ranqueado", "evento"):
            return
        duelo["resultado_registrado"] = True
        participantes = [duelo["jogador_a"], duelo["jogador_b"]]
        documentos = [participantes[0]["db"], participantes[1]["db"]]
        ids = [doc.get("_id") for doc in documentos]
        venceu = [participantes[i]["sid"] == vencedor_sid for i in range(2)]

        if modo == "ranqueado":
            pontos = [_elo_points(doc) for doc in documentos]
            esperado_a = 1 / (1 + 10 ** ((pontos[1] - pontos[0]) / 400))
            esperado_b = 1 - esperado_a
            deltas = [round(32 * (int(venceu[0]) - esperado_a)), round(32 * (int(venceu[1]) - esperado_b))]
            resultados = []
            season_number = int(duelo.get("season_number", 1))
            for i, doc in enumerate(documentos):
                total = max(0, pontos[i] + deltas[i])
                contador = "pvp_wins" if venceu[i] else "pvp_losses"
                contador_temporada = "pvp_season_wins" if venceu[i] else "pvp_season_losses"
                users_collection.update_one(
                    {"_id": ids[i], "pvp_season_number": season_number},
                    {"$set": {"pvp_points": total}, "$inc": {contador: 1, "pvp_season_matches": 1, contador_temporada: 1}},
                )
                resultados.append({"delta": total - pontos[i], "pontos": total})
            users_collection.database["coliseu_pvp_partidas"].update_one(
                {"_id": duelo["id"]},
                {"$setOnInsert": {"jogadores": [str(ids[0]), str(ids[1])], "nomes": [_nome_personagem_db(doc) or "Aventureiro" for doc in documentos], "vencedor": str(ids[0] if venceu[0] else ids[1]), "alteracoes": resultados, "temporada": season_number, "criado_em": datetime.utcnow()}},
                upsert=True,
            )
            clear_all_player_cache()
            for i, participante in enumerate(participantes):
                if participante.get("espelho"):
                    continue
                socketio.emit("coliseuResultado", {"modo": modo, "delta": resultados[i]["delta"], "pontos": resultados[i]["pontos"], "vitoria": venceu[i]}, to=participante["sid"])
            return

        event_id = duelo.get("event_id")
        if not event_id:
            return
        placar = users_collection.database["coliseu_evento_pvp"]
        for i, doc in enumerate(documentos):
            placar.update_one(
                {"_id": f"{event_id}:{ids[i]}", "event_id": event_id},
                {"$setOnInsert": {"event_id": event_id, "char_id": str(ids[i]), "nome": _nome_personagem_db(doc) or "Aventureiro"},
                 "$inc": {"partidas": 1, ("vitorias" if venceu[i] else "derrotas"): 1}},
                upsert=True,
            )
            socketio.emit("coliseuResultado", {"modo": modo, "vitoria": venceu[i], "event_id": event_id}, to=participantes[i]["sid"])


def _encerrar_duelo_coliseu_ao_desconectar(sid):
    """Encerra qualquer duelo ativo por desistência e libera o rival."""
    for duelo_id, duelo in list(duelos_ativos.items()):
        participantes = [duelo["jogador_a"], duelo["jogador_b"]]
        perdedor = next((p for p in participantes if p["sid"] == sid), None)
        if not perdedor:
            continue
        vencedor = next(p for p in participantes if p["sid"] != sid)
        try:
            _registrar_resultado_coliseu(duelo, vencedor["sid"])
        except Exception:
            app.logger.exception("Falha ao salvar resultado após desconexão no Coliseu")
        if duelo.get("espelho"):
            espelho_id = str(duelo["jogador_b"]["db"].get("_id"))
            with duelo_espelho_coliseu_lock:
                espelhos_coliseu_ativos.discard(espelho_id)
        if vencedor["sid"] in jogadores_online:
            jogadores_online[vencedor["sid"]]["em_combate"] = False
            socketio.emit("animarTurnoPvP", {
                "log": [{"autor_sid": vencedor["sid"], "texto": "O adversário desconectou. Vitória por desistência.", "dano": 0}],
                "vencedor_sid": vencedor["sid"],
                "novo_hp": 0,
                "atacante_sid": vencedor["sid"],
                "novo_mp": vencedor["mp"],
                "proximo_turno_sid": None,
            }, to=vencedor["sid"])
        jogadores_online.get(sid, {})["em_combate"] = False
        duelos_ativos.pop(duelo_id, None)


def _preparar_personagem_temporada(char_id, season_number):
    """Garante que todo personagem usado no ranqueado começa na temporada atual."""
    oid = ObjectId(str(char_id))
    users_collection.update_one(
        {"_id": oid, "pvp_season_number": {"$ne": int(season_number)}},
        {"$set": {
            "pvp_points": 0,
            "pvp_season_number": int(season_number),
            "pvp_season_matches": 0,
            "pvp_season_wins": 0,
            "pvp_season_losses": 0,
        }},
    )
    return users_collection.find_one({"_id": oid})


def _nome_personagem_db(player):
    """Lê o campo de nome atual e o campo legado usado por heróis antigos."""
    for field in ("character_name", "name", "nome"):
        value = player.get(field)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _nome_adversario_coliseu(player):
    """Usa o nome do personagem ou, em contas antigas, o identificador da conta."""
    nome = _nome_personagem_db(player)
    if nome:
        return nome
    for field in ("username", "telegram_username", "tg_username"):
        value = player.get(field)
        if isinstance(value, str) and value.strip():
            return value.strip().lstrip("@")
    return "Herói do Reino"


def _safe_int(value, default=0):
    try:
        return int(float(value if value is not None else default))
    except (TypeError, ValueError, OverflowError):
        return int(default)


def _elo_points(player):
    return max(0, _safe_int((player or {}).get("pvp_points"), 0))


def _skin_personagem_salvo(player):
    skin = player.get("equipped_skin") or player.get("skin_equipada")
    if skin and skin != "padrao":
        return str(skin)
    classe = str(player.get("class") or player.get("class_key") or "aventureiro").strip().lower()
    if classe in ("aprendiz", "aventureiro"):
        classe = "aventureiro"
    genero = "f" if str(player.get("gender", "masculino")).lower() == "feminino" else "m"
    return f"{classe}_{genero}"


@socketio.on("buscarAdversariosColiseu")
def handle_buscar_adversarios_coliseu(_data=None):
    sid = request.sid
    info = jogadores_online.get(sid)
    if not info:
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "Entre no jogo para buscar adversários."}, to=sid)
        return
    if info.get("em_combate"):
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "Termine o combate atual antes de buscar adversários."}, to=sid)
        return
    char_id = str(info.get("char_id", ""))
    if not ObjectId.is_valid(char_id):
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "Não consegui validar seu personagem."}, to=sid)
        return

    try:
        season = ensure_active_season(users_collection, duelos_ativos)
    except Exception:
        app.logger.exception("Falha ao carregar temporada para busca de espelhos")
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "O ranqueado está temporariamente indisponível. Tente novamente."}, to=sid)
        return
    if not season or season.get("status") != "ativa":
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "A temporada está encerrando partidas em andamento. Tente novamente em instantes."}, to=sid)
        return
    season_number = int(season["numero"])
    try:
        player = _preparar_personagem_temporada(char_id, season_number)
    except Exception:
        app.logger.exception("Falha ao preparar personagem para temporada ranqueada")
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "Não consegui carregar seus dados de Elo. Tente novamente."}, to=sid)
        return
    if not player:
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "Personagem não encontrado."}, to=sid)
        return

    my_points = _elo_points(player)
    try:
        from pvp.season_ranking import build_player_season_rank, current_season_points
        candidates = list(users_collection.find(
            {"_id": {"$ne": ObjectId(char_id)}},
            {"character_name": 1, "name": 1, "nome": 1, "username": 1, "telegram_username": 1, "tg_username": 1, "level": 1, "pvp_points": 1, "pvp_season_number": 1, "pvp_season_matches": 1},
        ))
        docs_candidatos_encontrados = len(candidates)
        candidates = [candidate for candidate in candidates if ObjectId.is_valid(str(candidate.get("_id", "")))]
        candidates_encontrados = len(candidates)
        with duelo_espelho_coliseu_lock:
            espelhos_ocupados = set(espelhos_coliseu_ativos)
        candidates = [candidate for candidate in candidates if str(candidate.get("_id")) not in espelhos_ocupados]
        espelhos_ocupados_count = candidates_encontrados - len(candidates)
        for candidate in candidates:
            candidate["_elo_temporada"] = current_season_points(candidate, season_number)
        candidates.sort(key=lambda candidate: (
            abs(candidate["_elo_temporada"] - my_points),
            _nome_adversario_coliseu(candidate).casefold(),
        ))
        if candidates:
            closest = candidates[:min(20, len(candidates))]
            pool = [candidate for candidate in closest if abs(candidate["_elo_temporada"] - my_points) <= 400]
            if len(pool) < min(5, len(closest)):
                pool = [candidate for candidate in closest if abs(candidate["_elo_temporada"] - my_points) <= 1000]
            if len(pool) < min(5, len(closest)):
                pool = closest
            chosen = random.sample(pool, min(5, len(pool)))
        else:
            chosen = []
        adversarios = []
        for candidate in chosen:
            rank = build_player_season_rank({
                "nome": _nome_adversario_coliseu(candidate),
                "nivel": max(1, _safe_int(candidate.get("level"), 1)),
                "pontos": candidate["_elo_temporada"],
            })
            adversarios.append({
                "id": str(candidate["_id"]),
                "nome": _nome_adversario_coliseu(candidate),
                "level": max(1, _safe_int(candidate.get("level"), 1)),
                "pontos": candidate["_elo_temporada"],
                "elo": rank["elo"],
                "elo_completo": rank["elo_completo"],
                "icone": rank["icone"],
            })
        if not adversarios:
            app.logger.warning(
                "Busca do Coliseu sem adversários: documentos=%d, fichas_validas=%d, espelhos_ocupados=%d",
                docs_candidatos_encontrados,
                candidates_encontrados,
                espelhos_ocupados_count,
            )
    except Exception:
        app.logger.exception("Falha ao buscar espelhos do Coliseu")
        socketio.emit("coliseuAdversarios", {"adversarios": [], "mensagem": "Não foi possível buscar adversários agora."}, to=sid)
        return

    mensagem = "Adversários carregados do cadastro, inclusive os que estão offline." if adversarios else (
        "Todas as outras contas estão em batalha agora. Tente novamente em instantes."
        if espelhos_ocupados_count else
        "Não encontrei outras contas cadastradas no PvP."
    )
    socketio.emit("coliseuAdversarios", {"adversarios": adversarios, "mensagem": mensagem}, to=sid)


@socketio.on("atacarEspelhoColiseu")
def handle_atacar_espelho_coliseu(data):
    sid = request.sid
    info = jogadores_online.get(sid)
    target_id = str((data or {}).get("oponente_id", ""))
    if not info:
        socketio.emit("coliseuErro", {"mensagem": "Entre no jogo para iniciar o PvP ranqueado."}, to=sid)
        return
    if info.get("em_combate"):
        socketio.emit("coliseuErro", {"mensagem": "Você já está em combate."}, to=sid)
        return
    my_id = str(info.get("char_id", ""))
    if not ObjectId.is_valid(my_id) or not ObjectId.is_valid(target_id) or my_id == target_id:
        socketio.emit("coliseuErro", {"mensagem": "Adversário inválido. Atualize a lista e tente de novo."}, to=sid)
        return

    try:
        season = ensure_active_season(users_collection, duelos_ativos)
        if not season or season.get("status") != "ativa":
            socketio.emit("coliseuErro", {"mensagem": "A temporada está encerrando as partidas em andamento. Tente novamente em instantes."}, to=sid)
            return
        season_number = int(season["numero"])
        player_a = _preparar_personagem_temporada(my_id, season_number)
        player_b = _preparar_personagem_temporada(target_id, season_number)
    except Exception:
        app.logger.exception("Falha ao carregar participantes do espelho do Coliseu")
        socketio.emit("coliseuErro", {"mensagem": "Não consegui carregar os dados para essa luta. Atualize a lista e tente de novo."}, to=sid)
        return
    if not player_a or not player_b:
        socketio.emit("coliseuErro", {"mensagem": "Esse personagem não está mais disponível. Atualize a lista."}, to=sid)
        return

    duel_id = None
    try:
        stats_a = get_combat_stats_sync(player_a)
        stats_b = get_combat_stats_sync(player_b)
        player_a = aplicar_combat_stats_no_player(player_a, stats_a)
        player_b = aplicar_combat_stats_no_player(player_b, stats_b)
        player_a["character_name"] = _nome_personagem_db(player_a) or "Herói"
        player_b["character_name"] = _nome_adversario_coliseu(player_b)
        # Espelhos representam a defesa completa salva, não o HP que o dono deixou ao sair.
        stats_b["current_hp"] = stats_b.get("max_hp", 1)
        stats_b["current_mp"] = stats_b.get("max_mana", 10)
        player_b["current_hp"] = stats_b["current_hp"]
        player_b["current_mp"] = stats_b["current_mp"]
        hp_a = max(1, int(stats_a.get("current_hp", stats_a.get("max_hp", 1))))
        hp_b = max(1, int(stats_b.get("max_hp", 1)))
        duel_id = f"coliseu_espelho_{uuid4().hex}"
        mirror_sid = f"espelho:{target_id}:{uuid4().hex}"
        with duelo_espelho_coliseu_lock:
            info_atual = jogadores_online.get(sid)
            if not info_atual or info_atual.get("em_combate") or target_id in espelhos_coliseu_ativos:
                socketio.emit("coliseuErro", {"mensagem": "Esse guerreiro já foi convocado para outra batalha. Escolha outro rival."}, to=sid)
                return
            consumo = _consumir_entradas_coliseu([my_id])
            if not consumo.get("sucesso"):
                socketio.emit("coliseuErro", {"mensagem": _mensagem_sem_entrada_coliseu(my_id)}, to=sid)
                _emitir_cota_coliseu(sid)
                return
            info_atual["em_combate"] = True
            espelhos_coliseu_ativos.add(target_id)
            duelos_ativos[duel_id] = {
                "id": duel_id,
                "modo": "ranqueado",
                "espelho": True,
                "season_number": season_number,
                "jogador_a": {"sid": sid, "db": player_a, "stats": stats_a, "hp": hp_a, "mp": stats_a.get("current_mp", stats_a.get("max_mana", 50))},
                "jogador_b": {"sid": mirror_sid, "db": player_b, "stats": stats_b, "hp": hp_b, "mp": stats_b.get("current_mp", stats_b.get("max_mana", 50)), "espelho": True},
                "turno_de": sid,
            }
        _emitir_cota_coliseu(sid)
        socketio.emit("iniciarArenaPvP", {
            "duelo_id": duel_id,
            "regiao": info.get("regiao", "capital_eldora"),
            "oponente_nome": _nome_personagem_db(player_b) or "Herói",
            "oponente_skin": _skin_personagem_salvo(player_b),
            "oponente_level": player_b.get("level", 1),
            "oponente_hp": hp_b,
            "oponente_max_hp": stats_b.get("max_hp", 1),
            "meu_level": player_a.get("level", 1),
            "meu_hp": hp_a,
            "meu_max_hp": stats_a.get("max_hp", 1),
            "meu_mp": stats_a.get("current_mp", stats_a.get("max_mana", 50)),
            "meu_max_mp": stats_a.get("max_mana", 50),
            "minha_vez": True,
            "modo_pvp": "ranqueado",
            "espelho": True,
        }, to=sid)
    except Exception:
        app.logger.exception("Falha ao iniciar luta contra espelho do Coliseu")
        if duel_id:
            duelos_ativos.pop(duel_id, None)
        if sid in jogadores_online:
            jogadores_online[sid]["em_combate"] = False
        with duelo_espelho_coliseu_lock:
            espelhos_coliseu_ativos.discard(target_id)
        socketio.emit("coliseuErro", {"mensagem": "Não foi possível preparar o combate. Tente novamente."}, to=sid)


@socketio.on("buscarFilaColiseu")
def handle_buscar_fila_coliseu(data):
    global fila_coliseu_evento_id
    sid = request.sid
    modo = (data or {}).get("modo")
    if modo != "evento":
        if modo == "ranqueado":
            _emitir_fila_coliseu(sid, "erro", "O ranqueado acontece por desafios diretos. A fila abre somente durante os eventos.", modo)
            return
        _emitir_fila_coliseu(sid, "erro", "Modalidade inválida.")
        return
    info = jogadores_online.get(sid)
    if not info:
        _emitir_fila_coliseu(sid, "erro", "Entre no jogo para participar da fila do evento.", modo)
        return
    if info.get("regiao") != "capital_eldora" or not _esta_no_portao_coliseu(info):
        _emitir_fila_coliseu(sid, "erro", "Aproxime-se do portão do Coliseu, na Capital de Eldora.", modo)
        return
    if info.get("em_combate"):
        _emitir_fila_coliseu(sid, "erro", "Você já está em combate.", modo)
        return
    if not ObjectId.is_valid(str(info.get("char_id"))):
        _emitir_fila_coliseu(sid, "erro", "Não consegui validar seu personagem.", modo)
        return
    jogador = users_collection.find_one({"_id": ObjectId(str(info["char_id"]))}, {"pvp_points": 1})
    if not jogador:
        _emitir_fila_coliseu(sid, "erro", "Personagem não encontrado.", modo)
        return

    cota = _resumo_cota_coliseu(info.get("char_id"))
    if cota and cota["restantes"] <= 0 and cota["tickets"] <= 0:
        _emitir_fila_coliseu(sid, "erro", _mensagem_sem_entrada_coliseu(info.get("char_id")), modo)
        _emitir_cota_coliseu(sid)
        return

    agenda = get_event_status()
    if not agenda.get("active"):
        _emitir_fila_coliseu(sid, "erro", "O evento está fechado. Abre terça, quinta e sábado às 20h (Brasília).", modo)
        return
    event_id = agenda.get("event_id")

    candidato = None
    filas_anteriores = []
    agora_mono = time.monotonic()
    with fila_coliseu_lock:
        if fila_coliseu_evento_id != event_id:
            filas_anteriores = list(filas_coliseu["evento"])
            filas_coliseu["evento"].clear()
            for sid_antigo in filas_anteriores:
                fila_coliseu_entrada.pop(sid_antigo, None)
            fila_coliseu_evento_id = event_id
        for fila_existente in filas_coliseu.values():
            fila_existente[:] = [item for item in fila_existente if item != sid]
        fila_coliseu_entrada.pop(sid, None)
        fila = filas_coliseu[modo]
        opcoes = []
        for outro_sid in fila:
            outro = jogadores_online.get(outro_sid)
            if not outro or outro.get("em_combate"):
                continue
            if outro.get("regiao") != "capital_eldora" or not _esta_no_portao_coliseu(outro):
                continue
            if str(outro.get("char_id")) == str(info.get("char_id")):
                continue
            outro_id = str(outro.get("char_id"))
            if not ObjectId.is_valid(outro_id):
                continue
            doc = users_collection.find_one({"_id": ObjectId(outro_id)}, {"pvp_points": 1}) or {}
            diferenca = abs(int(doc.get("pvp_points", 0) or 0) - int(jogador.get("pvp_points", 0) or 0))
            espera = max(agora_mono - fila_coliseu_entrada.get(outro_sid, agora_mono), 0)
            limite = _limite_elo_fila(espera)
            if diferenca <= limite:
                opcoes.append((diferenca, espera, outro_sid))
        if opcoes:
            opcoes.sort(key=lambda item: (item[0], -item[1]))
            candidato = opcoes[0][2]
            fila.remove(candidato)
            fila_coliseu_entrada.pop(candidato, None)
        else:
            fila.append(sid)
            fila_coliseu_entrada[sid] = agora_mono

    for sid_antigo in filas_anteriores:
        if sid_antigo != sid:
            _emitir_fila_coliseu(sid_antigo, "erro", "A edição anterior do evento terminou. Entre novamente na próxima abertura.", "evento")

    if candidato:
        resultado = _iniciar_duelo_coliseu(candidato, sid, modo, event_id)
        if resultado == "cota_esgotada":
            return
        if not resultado:
            _emitir_fila_coliseu(sid, "erro", "Não foi possível preparar a partida. Tente novamente.", modo)
            _emitir_fila_coliseu(candidato, "erro", "O adversário não pôde entrar na partida.", modo)
        return
    _emitir_fila_coliseu(sid, "aguardando", "Na fila. O Coliseu avisará quando encontrar um adversário.", modo)


@socketio.on("sairFilaColiseu")
def handle_sair_fila_coliseu(_data=None):
    sid = request.sid
    _retirar_fila_coliseu(sid)
    _emitir_fila_coliseu(sid, "cancelada", "Busca cancelada.")


def _retirar_fila_coliseu(sid):
    with fila_coliseu_lock:
        for fila in filas_coliseu.values():
            fila[:] = [item for item in fila if item != sid]
        fila_coliseu_entrada.pop(sid, None)

def _montar_logs_pvp_por_golpe(resultado, autor_sid, alvo_hp, acao):
    """Converte o resultado comum do motor em eventos visuais golpe a golpe."""
    mensagens = list(resultado.get("log_messages", []) or [])
    hits = list(resultado.get("hits", []) or [])
    hits_por_log = {int(hit.get("log_index", -1)): hit for hit in hits}
    hp_restante = max(0, int(alvo_hp or 0))
    planejados = {}

    for indice, _mensagem in enumerate(mensagens):
        hit = hits_por_log.get(indice)
        if hit is None or hp_restante <= 0:
            continue
        bruto = max(0, int(hit.get("damage", 0) or 0))
        aplicado = min(hp_restante, bruto)
        hp_restante -= aplicado
        planejados[indice] = {"dano": aplicado, "hp": hp_restante, "bruto": bruto, "hit": hit}

    total_golpes = len(planejados)
    logs = []
    for indice, mensagem in enumerate(mensagens):
        golpe = planejados.get(indice)
        if golpe is None:
            logs.append({
                "autor_sid": autor_sid,
                "texto": str(mensagem),
                "dano": 0,
                "tipo_skill": "info",
                "anim_effect": "",
                "is_attack_event": False
            })
            continue

        hit = golpe["hit"]
        numero = int(hit.get("hit_number", 1) or 1)
        texto = str(mensagem)
        esquivou = golpe["bruto"] <= 0
        if esquivou and "esquiv" not in texto.lower():
            texto = f"Golpe {numero}: o alvo esquivou." if total_golpes > 1 else "O alvo esquivou."
        logs.append({
            "autor_sid": autor_sid,
            "texto": texto,
            "dano": golpe["dano"],
            "golpe": numero if total_golpes > 1 else None,
            "total_hits": total_golpes if total_golpes > 1 else None,
            "critico": bool(hit.get("critical")),
            "esquivou": esquivou,
            "anim_effect": resultado.get("anim_effect", ""),
            "tipo_skill": resultado.get("tipo_skill", ""),
            "acao": acao,
            "is_attack_event": True,
            "hp_alvo_apos_golpe": golpe["hp"]
        })

    return logs, hp_restante


@socketio.on('enviarAcaoPvP')
def handle_acao_pvp(dados):
    sid = request.sid
    duelo_id = dados.get('duelo_id')
    acao = dados.get('acao')
    skill_id = dados.get('skill_id')

    if duelo_id not in duelos_ativos:
        return

    duelo = duelos_ativos[duelo_id]
    if duelo['turno_de'] != sid:
        return

    is_jogador_a = (sid == duelo['jogador_a']['sid'])
    atacante = duelo['jogador_a'] if is_jogador_a else duelo['jogador_b']
    alvo = duelo['jogador_b'] if is_jogador_a else duelo['jogador_a']

    # Usa as funções que já foram importadas no topo!
    atacante['db'], msgs_cd = iniciar_turno(atacante['db'])
    
    log_turno = []
    # Injeta avisos como "Corte Perfurante está pronto!" apenas como texto visual
    for msg in msgs_cd:
        log_turno.append({
            "autor_sid": sid, 
            "texto": msg, 
            "dano": 0, 
            "tipo_skill": "info", # 👈 Mudei de 'suporte' para 'info' para não disparar animação!
            "anim_effect": ""
        })

    vencedor_sid = None
    novo_hp = alvo['hp']

    if acao == 'render_se':
        log_turno.append({"autor_sid": sid, "texto": f"🏳️ {atacante['db'].get('nome', 'O Herói')} se rendeu!", "dano": 0})
        alvo['hp'] = 0
        vencedor_sid = alvo['sid']

    elif acao == 'item':
        item_static = CONSUMABLES_DATA.get(skill_id, {})
        efeitos = item_static.get('effects', {})
        cura_hp = int(efeitos.get('heal', 0))
        cura_mp = int(efeitos.get('mana', efeitos.get('mp', 0)))

        atacante['hp'] = min(atacante['stats'].get('max_hp', 100), atacante['hp'] + cura_hp)
        atacante['mp'] = min(atacante['stats'].get('max_mana', 50), atacante['mp'] + cura_mp)
        
        nome_item = item_static.get('display_name', 'Poção')
        log_turno.append({"autor_sid": sid, "texto": f"🧪 {atacante['db'].get('nome', 'O Herói')} usou {nome_item}!", "dano": 0})
        novo_hp = atacante['hp']

    else:
        # AQUI O ASYNCIO VOLTA, MAS SEM IMPORTS INTERNOS A ATRAPALHAR!
        try: loop = asyncio.get_running_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)

        resultado = loop.run_until_complete(processar_acao_combate(
            attacker_pdata=atacante['db'], attacker_stats=atacante['stats'], target_stats=alvo['stats'],
            skill_id=skill_id if acao == 'magia' else None,
            attacker_current_hp=atacante['hp'], attacker_current_mp=atacante['mp']
        ))

        novos_logs, hp_restante = _montar_logs_pvp_por_golpe(resultado, sid, alvo['hp'], acao)
        alvo['hp'] = hp_restante
        atacante['mp'] = resultado.get('attacker_mp_left', atacante['mp'])
        novo_hp = alvo['hp']
        log_turno.extend(novos_logs)

    if alvo['hp'] <= 0:
        vencedor_sid = atacante['sid']

    if duelo.get("espelho") and not vencedor_sid:
        # O espelho joga automaticamente depois da ação do jogador; os dois turnos
        # seguem no mesmo pacote para evitar animações concorrentes no navegador.
        espelho = duelo["jogador_b"]
        heroi = duelo["jogador_a"]
        espelho["db"], msgs_espelho = iniciar_turno(espelho["db"])
        for mensagem in msgs_espelho:
            log_turno.append({"autor_sid": espelho["sid"], "texto": mensagem, "dano": 0, "tipo_skill": "info", "anim_effect": ""})

        try:
            loop_espelho = asyncio.new_event_loop()
            try:
                resultado_espelho = loop_espelho.run_until_complete(processar_acao_combate(
                    attacker_pdata=espelho["db"],
                    attacker_stats=espelho["stats"],
                    target_stats=heroi["stats"],
                    skill_id=None,
                    attacker_current_hp=espelho["hp"],
                    attacker_current_mp=espelho["mp"],
                ))
            finally:
                loop_espelho.close()
        except Exception:
            app.logger.exception("Falha na ação automática do espelho do Coliseu")
            log_turno.append({"autor_sid": espelho["sid"], "texto": "O adversário perdeu a concentração e não conseguiu atacar.", "dano": 0, "tipo_skill": "info", "anim_effect": ""})
            resultado_espelho = {"total_damage": 0, "log_messages": [], "attacker_mp_left": espelho["mp"]}

        logs_espelho, hp_heroi_restante = _montar_logs_pvp_por_golpe(
            resultado_espelho,
            espelho["sid"],
            heroi["hp"],
            "atacar"
        )
        heroi["hp"] = hp_heroi_restante
        espelho["mp"] = resultado_espelho.get("attacker_mp_left", espelho["mp"])
        log_turno.extend(logs_espelho)
        if heroi["hp"] <= 0:
            vencedor_sid = espelho["sid"]

    proximo_turno_sid = (duelo["jogador_a"]["sid"] if duelo.get("espelho") else alvo["sid"]) if not vencedor_sid else None
    if not vencedor_sid:
        duelo['turno_de'] = proximo_turno_sid

    pacote_animacao = {
        "log": log_turno,
        "vencedor_sid": vencedor_sid,
        "novo_hp": novo_hp,
        "atacante_sid": sid, 
        "novo_mp": atacante['mp'], 
        "cooldowns": atacante['db'].get('cooldowns', {}), 
        "proximo_turno_sid": proximo_turno_sid
    }

    emit('animarTurnoPvP', pacote_animacao, to=duelo['jogador_a']['sid'])
    if not duelo.get("espelho"):
        emit('animarTurnoPvP', pacote_animacao, to=duelo['jogador_b']['sid'])

    if vencedor_sid:
        _registrar_resultado_coliseu(duelo, vencedor_sid)
        if duelo['jogador_a']['sid'] in jogadores_online: jogadores_online[duelo['jogador_a']['sid']]['em_combate'] = False
        if duelo['jogador_b']['sid'] in jogadores_online: jogadores_online[duelo['jogador_b']['sid']]['em_combate'] = False
        if duelo.get("espelho"):
            with duelo_espelho_coliseu_lock:
                espelhos_coliseu_ativos.discard(str(duelo["jogador_b"]["db"].get("_id")))
        del duelos_ativos[duelo_id]

# 👇 A ROTA QUE ESTAVA EM FALTA PARA A RAID! 👇
@socketio.on('enviarAcaoRaid')
def handle_acao_raid(dados):
    sid = request.sid
    raid_id = dados.get('raid_id')
    acao = dados.get('acao')
    alvo_id = dados.get('alvo_id')
    skill_id = dados.get('skill_id')

    from modules.combat.combat_raid_engine import processar_turno_raid, RAIDS_ATIVAS

    raid_antes = RAIDS_ATIVAS.get(raid_id)

    pacote = processar_turno_raid(
        raid_id,
        sid,
        acao,
        alvo_id,
        skill_id=skill_id
    )

    if not pacote:
        emit('erroGeral', {'mensagem': 'Ação inválida ou turno incorreto na raid.'}, to=sid)
        return

    raid = RAIDS_ATIVAS.get(raid_id) or raid_antes
    if not raid:
        return

    for jogador in raid.get('jogadores', {}).values():
        sid_destino = jogador.get('sid')
        if sid_destino:
            emit('animarTurnoRaid', pacote, to=sid_destino)

    if pacote.get('raid_encerrada'):
        if not raid.get("desgaste_durabilidade_concluido"):
            from modules.combat.durability import apply_combat_end_wear_once

            for jogador_id in (raid.get("jogadores") or {}):
                try:
                    jogador_oid = ObjectId(str(jogador_id))
                except Exception:
                    continue

                player_db = users_collection.find_one({"_id": jogador_oid})
                if not player_db:
                    continue

                apply_combat_end_wear_once(player_db, raid, str(jogador_id), amount=1)
                users_collection.update_one(
                    {"_id": jogador_oid},
                    {"$set": {"inventory": player_db.get("inventory", {})}},
                )

            raid["desgaste_durabilidade_concluido"] = True
            clear_all_player_cache()

        try:
            metadata = raid.get('metadata', {}) or {}
            if metadata.get('tipo_evento') == 'invasao_reino':
                sistema_invasao_mapa.registrar_resultado_raid(raid, pacote)

        except Exception:
            import traceback
            print(
                "🚨 Erro ao registrar resultado da raid da invasão:\n"
                + traceback.format_exc()
            )

        for jogador in raid.get('jogadores', {}).values():
            sid_jogador = jogador.get('sid')
            if sid_jogador in jogadores_online:
                jogadores_online[sid_jogador]['em_combate'] = False

        RAIDS_ATIVAS.pop(raid_id, None)

def loop_agendamento_invasao():
    """Fica em segundo plano checando o relógio para rodar a invasão sozinho"""
    print("⏰ Cronômetro de Invasões ativado! Monitorando os horários do Reino...")
    
    # A invasão começa 10 minutos depois do aviso, no fuso oficial do jogo.
    HORARIOS_INICIO = ["08:00", "14:00", "19:00", "23:00"]
    HORARIOS_AVISO = ["07:50", "13:50", "18:50", "22:50"]
    try:
        fuso_jogo = ZoneInfo("America/Sao_Paulo") if ZoneInfo else None
    except Exception:
        fuso_jogo = None
    if fuso_jogo is None:
        # São Paulo usa UTC-3; fallback para ambientes sem base IANA instalada.
        fuso_jogo = timezone(timedelta(hours=-3))
    
    while True:
        try:
            agora = datetime.now(fuso_jogo)
            hora_minuto_atual = agora.strftime("%H:%M")
            
            if hora_minuto_atual in HORARIOS_AVISO:
                horario_inicio = HORARIOS_INICIO[HORARIOS_AVISO.index(hora_minuto_atual)]
                print(
                    f"⚔️ CRON: Aviso da invasão enviado às {hora_minuto_atual}; "
                    f"início previsto para {horario_inicio} (horário de São Paulo)."
                )
                
                sistema_invasao_mapa.agendar_invasao(jogadores_online)
                
                # Evita processar novamente o mesmo minuto do aviso.
                time.sleep(61)
                
        except Exception as e:
            print(f"🚨 Erro no agendador automático de invasão: {str(e)}")
            
        # Checa o relógio a cada 30 segundos para não pesar o processador
        time.sleep(30)


def loop_agendamento_coliseu():
    """Mantém agendamentos de eventos e temporadas sem depender de jogadores online."""
    global fila_coliseu_evento_id
    while True:
        try:
            finalizar_eventos_encerrados(users_collection, duelos_ativos)
            from modules.events.dynamic_event_service import (
                close_expired_events,
                ensure_monthly_invasion_events,
            )
            for event in ensure_monthly_invasion_events():
                app.logger.info(
                    "Invasão Sombria mensal criada/agendada: %s (%s → %s)",
                    event.get("event_key"),
                    event.get("starts_at"),
                    event.get("ends_at"),
                )
            close_expired_events()
            ensure_active_season(users_collection, duelos_ativos)
            filas_evento_encerradas = []
            with fila_coliseu_lock:
                if not get_event_status().get("active") and filas_coliseu["evento"]:
                    filas_evento_encerradas = list(filas_coliseu["evento"])
                    filas_coliseu["evento"].clear()
                    for sid_antigo in filas_evento_encerradas:
                        fila_coliseu_entrada.pop(sid_antigo, None)
                    fila_coliseu_evento_id = None

            for sid_antigo in filas_evento_encerradas:
                _emitir_fila_coliseu(sid_antigo, "erro", "O horário do evento terminou; a busca foi encerrada.", "evento")
        except Exception:
            app.logger.exception("Falha no agendador do Coliseu PvP")
        time.sleep(30)

# ==============================================================================
# 5. EXECUÇÃO PRINCIPAL (O INTERRUPTOR ÚNICO)
# ==============================================================================
if __name__ == "__main__":
    # 1. Inicia o Bot do Telegram
    bot_thread = Thread(target=run_bot, daemon=True)
    bot_thread.start()
    
    # 👇 2. NOVO: Inicia o Relógio Automático de Invasões 👇
    cron_invasao_thread = Thread(target=loop_agendamento_invasao, daemon=True)
    cron_invasao_thread.start()

    # Recompensas e reinícios do PvP continuam funcionando sem jogadores online.
    cron_coliseu_thread = Thread(target=loop_agendamento_coliseu, daemon=True)
    cron_coliseu_thread.start()
    
    print("🚀 Servidor Web de Eldora rodando em http://localhost:5000")
    socketio.run(
        app,
        host='0.0.0.0',
        port=5000,
        allow_unsafe_werkzeug=True
    )
