# modules/events/dimensional_boss_manager.py

from __future__ import annotations

import copy
import random
import sys
import threading
import time
import uuid
from datetime import datetime
from typing import Any, Dict, Optional

from bson import ObjectId
from pymongo import ReturnDocument

from modules.player.core import users_collection
from modules.player.combat_stats import get_combat_stats_sync
from modules.events.dimensional_boss_registry import BOSS_DIMENSIONAL_CONFIG


_evento_dimensional_ativo: Optional[Dict[str, Any]] = None
_contadores_abates_dimensional: Dict[str, Dict[str, Any]] = {}
_CONTADOR_DIMENSIONAL_ID = "abates_global"
_EVENTO_DIMENSIONAL_ID = "evento_ativo"

# Ritmo da luta e fechamento da Fenda.
# Quem não age dentro do prazo perde a vez; quem perde várias seguidas sai da luta.
# Depois da vitória ou derrota, o resultado fica visível por um tempo e a Fenda fecha,
# liberando o contador de abates para a próxima.
LIMITE_RODADA_SEGUNDOS = 60
RODADAS_PERDIDAS_PARA_SAIR = 3
RESULTADO_VISIVEL_SEGUNDOS = 60

# Ações, saídas e a manutenção por tempo mexem no mesmo evento em memória.
_LOCK_DIMENSIONAL = threading.RLock()

# Socket do jogo, para avisar na hora quando a luta começa, muda ou acaba.
_socketio_ref = None


def _socketio_atual():
    """O SocketIO do main.py (o servidor roda main.py como script)."""
    global _socketio_ref
    if _socketio_ref is not None:
        return _socketio_ref
    for nome in ("__main__", "main"):
        sio = getattr(sys.modules.get(nome), "socketio", None)
        if sio is not None and hasattr(sio, "emit"):
            _socketio_ref = sio
            return sio
    return None


def _avisar_fenda(nome_evento: str, evento: Optional[Dict[str, Any]] = None, **extra) -> None:
    """Avisa todos os jogadores conectados. Falha no aviso nunca atrapalha a luta;
    a consulta periódica do cliente continua como reserva."""
    sio = _socketio_atual()
    if sio is None:
        return
    try:
        payload = dict(extra)
        if evento is not None:
            payload["evento"] = serializar_evento(evento)
            payload.setdefault("evento_id", evento.get("evento_id"))
        sio.emit(nome_evento, payload)
    except Exception as exc:
        print(f"⚠️ [DIMENSIONAL SOCKET] Falha ao emitir {nome_evento}: {exc}")


def _colecao_estado_dimensional():
    try:
        return users_collection.database["dimensional_boss_state"]
    except Exception:
        return None


def _persistir_evento_dimensional(evento: Optional[Dict[str, Any]]) -> bool:
    """Salva o estado completo da Fenda para sobreviver a reinícios do processo."""
    colecao = _colecao_estado_dimensional()
    if colecao is None:
        print("⚠️ [DIMENSIONAL] Coleção de estado indisponível; evento não persistido.")
        return False

    if not evento:
        return False

    evento_id = str(evento.get("evento_id") or "").strip()
    if not evento_id:
        print("⚠️ [DIMENSIONAL] Evento sem ID; não foi persistido.")
        return False

    if evento.get("status") in ("finalizado", "cancelado"):
        try:
            colecao.delete_one({"_id": _EVENTO_DIMENSIONAL_ID, "evento_id": evento_id})
            return True
        except Exception as exc:
            print(f"⚠️ [DIMENSIONAL] Não foi possível remover a Fenda encerrada: {exc}")
            return False

    try:
        colecao.update_one(
            {"_id": _EVENTO_DIMENSIONAL_ID},
            {"$set": {
                "evento_id": evento_id,
                "evento": copy.deepcopy(evento),
                "atualizado_em": _agora(),
            }},
            upsert=True,
        )
        return True
    except Exception as exc:
        print(f"⚠️ [DIMENSIONAL] Não foi possível persistir a Fenda ativa: {exc}")
        return False


def _remover_evento_dimensional_persistido(evento_id: Optional[str] = None) -> None:
    colecao = _colecao_estado_dimensional()
    if colecao is None:
        return

    filtro = {"_id": _EVENTO_DIMENSIONAL_ID}
    if evento_id:
        filtro["evento_id"] = str(evento_id)

    try:
        colecao.delete_one(filtro)
    except Exception as exc:
        print(f"⚠️ [DIMENSIONAL] Não foi possível limpar a Fenda persistida: {exc}")


def _restaurar_evento_dimensional() -> Optional[Dict[str, Any]]:
    """Restaura a Fenda ativa do Mongo quando o processo inicia sem estado local."""
    global _evento_dimensional_ativo

    if _evento_dimensional_ativo is not None:
        return _evento_dimensional_ativo

    colecao = _colecao_estado_dimensional()
    if colecao is None:
        return None

    try:
        registro = colecao.find_one({"_id": _EVENTO_DIMENSIONAL_ID}) or {}
        evento = registro.get("evento")
    except Exception as exc:
        print(f"⚠️ [DIMENSIONAL] Não foi possível restaurar a Fenda salva: {exc}")
        return None

    if not isinstance(evento, dict) or not evento.get("evento_id"):
        return None

    if evento.get("status") in ("finalizado", "cancelado"):
        _remover_evento_dimensional_persistido(evento.get("evento_id"))
        return None

    _evento_dimensional_ativo = evento
    print(
        "🌌 [DIMENSIONAL] Fenda restaurada do Mongo: "
        f"{evento.get('evento_id')} ({evento.get('status')})"
    )
    return evento


def _ler_contador_global_dimensional() -> Dict[str, Any]:
    memoria = _contadores_abates_dimensional.get("__global__") or {}
    colecao = _colecao_estado_dimensional()
    if colecao is not None:
        try:
            salvo = colecao.find_one({"_id": _CONTADOR_DIMENSIONAL_ID})
            if salvo:
                salvo.pop("_id", None)
                contador = {**memoria, **salvo}
                _contadores_abates_dimensional["__global__"] = contador
                return contador
        except Exception:
            pass
    return memoria


def _incrementar_contador_global_dimensional(regiao, spawn_id, monster_id, limite, chance):
    colecao = _colecao_estado_dimensional()
    agora = _agora()
    if colecao is not None:
        try:
            contador = colecao.find_one_and_update(
                {"_id": _CONTADOR_DIMENSIONAL_ID},
                {
                    "$inc": {"abates": 1},
                    "$set": {
                        "tipo": "global",
                        "limite_abates": limite,
                        "chance_percent": chance,
                        "ultimo_mapa": regiao,
                        "ultimo_spawn_id": spawn_id,
                        "ultimo_monster_id": monster_id,
                        "atualizado_em": agora,
                    },
                    "$setOnInsert": {"eventos_criados": 0},
                },
                upsert=True,
                return_document=ReturnDocument.AFTER,
            )
            contador.pop("_id", None)
            _contadores_abates_dimensional["__global__"] = contador
            return contador
        except Exception as exc:
            print(f"⚠️ [DIMENSIONAL ABATES] Não foi possível persistir o contador: {exc}")

    contador = _contadores_abates_dimensional.setdefault("__global__", {
        "tipo": "global",
        "abates": 0,
        "limite_abates": limite,
        "chance_percent": chance,
        "eventos_criados": 0,
    })
    contador.update({
        "limite_abates": limite,
        "chance_percent": chance,
        "ultimo_mapa": regiao,
        "ultimo_spawn_id": spawn_id,
        "ultimo_monster_id": monster_id,
        "atualizado_em": agora,
    })
    contador["abates"] = int(contador.get("abates", 0) or 0) + 1
    return contador


def _resetar_contador_apos_meta(limite):
    colecao = _colecao_estado_dimensional()
    agora = _agora()
    if colecao is not None:
        try:
            contador = colecao.find_one_and_update(
                {"_id": _CONTADOR_DIMENSIONAL_ID, "abates": {"$gte": limite}},
                {"$set": {"abates": 0, "ultimo_reset_em": agora, "atualizado_em": agora}},
                return_document=ReturnDocument.AFTER,
            )
            if not contador:
                return None
            contador.pop("_id", None)
            _contadores_abates_dimensional["__global__"] = contador
            return contador
        except Exception as exc:
            print(f"⚠️ [DIMENSIONAL ABATES] Não foi possível resetar o contador: {exc}")

    contador = _contadores_abates_dimensional.get("__global__")
    if not contador or int(contador.get("abates", 0) or 0) < limite:
        return None
    contador["abates"] = 0
    contador["ultimo_reset_em"] = agora
    contador["atualizado_em"] = agora
    return contador

def _agora() -> float:
    return time.time()


def _novo_evento_id() -> str:
    return f"dimensional_{uuid.uuid4().hex[:10]}"


def _normalizar_user_id(user_id) -> str:
    return str(user_id or "").strip()


def _buscar_player(user_id: str) -> Optional[dict]:
    try:
        if ObjectId.is_valid(str(user_id)):
            return users_collection.find_one({"_id": ObjectId(str(user_id))})
    except Exception:
        pass

    try:
        if str(user_id).isdigit():
            return users_collection.find_one({
                "$or": [
                    {"telegram_id": int(user_id)},
                    {"last_chat_id": int(user_id)}
                ]
            })
    except Exception:
        pass

    return None


def _aplicar_desgaste_evento_dimensional(evento: Dict[str, Any], player_ids=None) -> None:
    """Aplica uma vez o desgaste de fim de combate aos participantes da Fenda."""
    from modules.combat.durability import apply_combat_end_wear_once
    from modules.player.core import clear_all_player_cache

    ids = list(player_ids if player_ids is not None else (evento.get("jogadores") or {}).keys())
    for player_id in ids:
        player_id = str(player_id)
        player_db = _buscar_player(player_id)
        if not player_db:
            continue

        result = apply_combat_end_wear_once(player_db, evento, player_id, amount=1)
        if result.get("ja_aplicado"):
            continue

        users_collection.update_one(
            {"_id": player_db["_id"]},
            {"$set": {"inventory": player_db.get("inventory", {})}},
        )
        for message in result.get("mensagens", []):
            _log_evento_dimensional(evento, message, "durabilidade")

    clear_all_player_cache()

# Prêmio do fim da luta, só para quem agiu ao menos uma vez e ainda está na Fenda.
PREMIO_FENDA_VITORIA = {"tomos": 1, "essencias": 3}
PREMIO_FENDA_DERROTA = {"tomos": 0, "essencias": 1}


def _entregar_premios_fenda(evento: Dict[str, Any]) -> None:
    """Entrega uma única vez o tomo e as essências da classe de cada herói."""
    from modules.evolution_drops import resolver_essencia_da_classe, resolver_tomo_proprio
    from modules.game_data.items import get_display_name
    from modules.player.core import clear_all_player_cache
    from modules.player.inventory import try_add_item_to_inventory

    resultado = evento.get("status")
    if resultado not in ("vitoria", "derrota") or evento.get("premios_entregues"):
        return
    evento["premios_entregues"] = True
    premio = PREMIO_FENDA_VITORIA if resultado == "vitoria" else PREMIO_FENDA_DERROTA
    agiram = set(str(i) for i in (evento.get("agiram") or []))
    entregues = evento.setdefault("premios", {})

    for player_id, jogador in list((evento.get("jogadores") or {}).items()):
        player_id = str(player_id)
        if player_id not in agiram:
            continue
        try:
            player_db = _buscar_player(player_id)
            if not player_db:
                continue
            itens = []
            for _ in range(int(premio["tomos"])):
                tomo = resolver_tomo_proprio(player_db)
                if tomo:
                    itens.append(tomo)
            for _ in range(int(premio["essencias"])):
                essencia = resolver_essencia_da_classe(player_db)
                if essencia:
                    itens.append(essencia)
            recebidos = [item for item in itens if try_add_item_to_inventory(player_db, item, 1)]
            if not recebidos:
                continue
            users_collection.update_one(
                {"_id": player_db["_id"]},
                {"$set": {"inventory": player_db.get("inventory", {})}},
            )
            entregues[player_id] = [{"item_id": item, "nome": get_display_name(item)} for item in recebidos]
            contagem: Dict[str, int] = {}
            for item in recebidos:
                contagem[item] = contagem.get(item, 0) + 1
            texto = ", ".join(
                f"{qtd}x {get_display_name(item)}" if qtd > 1 else get_display_name(item)
                for item, qtd in contagem.items()
            )
            _log_evento_dimensional(evento, f"🎁 {jogador.get('nome', 'Herói')} recebeu: {texto}.", "premio")
        except Exception as exc:
            print(f"🌌 [DIMENSIONAL] Falha ao entregar prêmio de {player_id}: {exc}")
    clear_all_player_cache()


def _resolver_user_id_no_evento(evento: Dict[str, Any], user_id: str) -> str:
    """
    Garante que, se vier telegram_id ou outro id, a gente tente resolver
    para o _id real do personagem dentro da sala.
    """
    user_id = _normalizar_user_id(user_id)
    jogadores = evento.get("jogadores", {}) or {}

    if user_id in jogadores:
        return user_id

    pdata = _buscar_player(user_id)

    if pdata:
        char_id = str(pdata.get("_id", user_id))
        if char_id in jogadores:
            return char_id

    return user_id

def _log_evento_dimensional(evento: Dict[str, Any], texto: str, tipo: str = "sistema"):
    evento.setdefault("logs", []).append({
        "ts": _agora(),
        "tipo": tipo,
        "texto": texto
    })

    evento["logs"] = evento["logs"][-40:]



def _remover_jogador_da_luta(evento: Dict[str, Any], user_id: str, texto: str) -> None:
    """Tira o herói da luta em andamento (desgaste igual ao de quem sai)."""
    jogadores = evento.setdefault("jogadores", {})
    if user_id not in jogadores:
        return
    if evento.get("status") == "em_combate":
        _aplicar_desgaste_evento_dimensional(evento, [user_id])
    del jogadores[user_id]
    _log_evento_dimensional(evento, texto, "saida")


def _avancar_rodada_se_pronta(evento: Dict[str, Any]) -> None:
    """Fecha a luta se ninguém sobrou ou faz os inimigos agirem se todos já agiram."""
    from modules.events import dimensional_boss_engine as engine

    if evento.get("status") != "em_combate":
        return
    if engine.verificar_fim_rodada(evento):
        return
    if engine.todos_jogadores_vivos_enviaram_acao(evento):
        engine.processar_turno_inimigos(evento)


def _encerrar_rodada_por_tempo(evento: Dict[str, Any]) -> None:
    """Prazo da rodada acabou: quem não agiu perde a vez e os inimigos reagem."""
    from modules.events import dimensional_boss_engine as engine

    jogadores = evento.get("jogadores") or {}
    for user_id, jogador in list(jogadores.items()):
        if not engine.jogador_esta_vivo(jogador) or jogador.get("acao_enviada"):
            continue
        perdidas = int(jogador.get("rodadas_perdidas", 0) or 0) + 1
        jogador["rodadas_perdidas"] = perdidas
        jogador["acao_enviada"] = True
        nome = jogador.get("nome", "Herói")
        if perdidas >= RODADAS_PERDIDAS_PARA_SAIR:
            _remover_jogador_da_luta(
                evento,
                user_id,
                f"{nome} ficou {perdidas} rodadas sem agir e saiu da Fenda.",
            )
        else:
            _log_evento_dimensional(
                evento,
                f"{nome} não agiu a tempo e perdeu a vez.",
                "sistema",
            )

    _avancar_rodada_se_pronta(evento)


def _fechar_evento_terminado(evento: Dict[str, Any]) -> None:
    global _evento_dimensional_ativo

    evento["resultado"] = evento.get("status")
    evento["status"] = "finalizado"
    evento["finalizado"] = True
    _remover_evento_dimensional_persistido(evento.get("evento_id"))
    if _evento_dimensional_ativo is evento:
        _evento_dimensional_ativo = None
    print(
        "🌌 [DIMENSIONAL] Fenda fechada após o fim da luta: "
        f"{evento.get('evento_id')} ({evento.get('resultado')})"
    )
    _avisar_fenda(
        "fendaDimensionalEncerrada",
        evento_id=evento.get("evento_id"),
        resultado=evento.get("resultado"),
        mensagem="A Fenda Dimensional se fechou.",
    )


def _manter_evento_dimensional(evento: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """
    Aplica as regras de tempo na Fenda ativa. Roda sob demanda (consulta de status,
    ação, abate de monstro), nunca em laço próprio.
    - Luta em andamento: rodada vencida passa a vez de quem não agiu.
    - Luta terminada: mostra o resultado por um tempo e depois fecha a Fenda.
    Devolve o evento ainda ativo ou None se a Fenda fechou.
    """
    if not evento:
        return evento

    with _LOCK_DIMENSIONAL:
        agora = _agora()
        alterou = False
        animacoes_tempo = []

        if evento.get("status") == "em_combate":
            if not evento.get("rodada_iniciada_em"):
                # Fenda restaurada de antes desta regra: o prazo começa agora.
                evento["rodada_iniciada_em"] = agora
                alterou = True
            elif agora - float(evento.get("rodada_iniciada_em") or agora) >= LIMITE_RODADA_SEGUNDOS:
                evento["_animacoes_rodada"] = []
                _encerrar_rodada_por_tempo(evento)
                animacoes_tempo = list(evento.get("_animacoes_rodada") or [])
                alterou = True

            if evento.get("status") == "em_combate" and not (evento.get("jogadores") or {}):
                # Todos saíram: a Fenda venceu.
                _avancar_rodada_se_pronta(evento)
                alterou = True

        if evento.get("status") in ("vitoria", "derrota"):
            if not evento.get("encerrado_em"):
                evento["encerrado_em"] = agora
                _aplicar_desgaste_evento_dimensional(evento)
                _entregar_premios_fenda(evento)
                alterou = True
            elif agora - float(evento.get("encerrado_em") or agora) >= RESULTADO_VISIVEL_SEGUNDOS:
                _fechar_evento_terminado(evento)
                return None

        if alterou:
            _persistir_evento_dimensional(evento)
            _avisar_fenda("fendaDimensionalAtualizada", evento, animacoes=animacoes_tempo, autor_id="")

        return evento


def verificar_inicio_automatico(evento: Optional[Dict[str, Any]] = None, motivo: str = "verificacao") -> Optional[Dict[str, Any]]:
    """
    Regras da entrada da Fenda:
    - Se encheu 20/20, inicia automaticamente.
    - Se o tempo acabou e tem jogador dentro, inicia automaticamente.
    - Se o tempo acabou e ninguém entrou, remove a Fenda.
    """
    global _evento_dimensional_ativo

    evento = evento or _evento_dimensional_ativo

    if not evento:
        return None

    if evento.get("status") in ["em_combate", "vitoria", "derrota"]:
        return evento

    if evento.get("status") in ["finalizado", "cancelado"]:
        return None

    if evento.get("status") != "aguardando_jogadores":
        return evento

    jogadores = evento.get("jogadores") or {}
    qtd_jogadores = len(jogadores)
    max_jogadores = int(evento.get("max_jogadores", 20) or 20)

    entrada_encerra_em = float(evento.get("entrada_encerra_em", 0) or 0)
    tempo_acabou = entrada_encerra_em > 0 and _agora() >= entrada_encerra_em
    lotou = qtd_jogadores >= max_jogadores

    if not tempo_acabou and not lotou:
        return evento

    if qtd_jogadores <= 0:
        _log_evento_dimensional(
            evento,
            "O tempo de entrada acabou e nenhum herói entrou. A Fenda Dimensional se fechou.",
            "cancelado"
        )

        print(
            "🌌 [DIMENSIONAL] Fenda fechada sem participantes: "
            f"evento={evento.get('evento_id')} "
            f"prazo={entrada_encerra_em:.3f} agora={_agora():.3f}"
        )

        evento["status"] = "cancelado"
        evento["finalizado"] = True
        _evento_dimensional_ativo = None
        _remover_evento_dimensional_persistido(evento.get("evento_id"))
        _avisar_fenda(
            "fendaDimensionalEncerrada",
            evento_id=evento.get("evento_id"),
            resultado="cancelado",
            mensagem="Ninguém entrou a tempo e a Fenda Dimensional se fechou.",
        )
        return None

    if lotou:
        _log_evento_dimensional(
            evento,
            f"A Fenda atingiu {qtd_jogadores}/{max_jogadores} heróis e iniciou automaticamente.",
            "sistema"
        )
    elif tempo_acabou:
        _log_evento_dimensional(
            evento,
            "O tempo de entrada acabou. A batalha iniciou automaticamente com os heróis presentes.",
            "sistema"
        )

    from modules.events import dimensional_boss_engine as engine

    resultado = engine.iniciar_batalha_evento(evento)

    if resultado.get("success"):
        evento["inicio_automatico"] = True
        evento["inicio_motivo"] = motivo
        _persistir_evento_dimensional(evento)
        _avisar_fenda("fendaDimensionalIniciada", evento, mensagem="A batalha da Fenda Dimensional começou!")
        return evento

    return evento

def serializar_evento(evento: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
    evento = evento if evento is not None else obter_evento_ativo()

    if not evento:
        return None

    evento = verificar_inicio_automatico(evento, "serializar")

    if not evento:
        return None

    saida = copy.deepcopy(evento)
    saida.pop("_durability_wear_applied_players", None)

    jogadores_dict = saida.get("jogadores", {}) or {}

    saida["jogadores_lista"] = list(jogadores_dict.values())
    saida["qtd_jogadores"] = len(jogadores_dict)
    saida["max_jogadores"] = int(saida.get("max_jogadores", 20))

    entrada_encerra_em = float(saida.get("entrada_encerra_em", 0) or 0)
    saida["tempo_entrada_restante"] = max(0, int(entrada_encerra_em - _agora()))

    return saida

def _nome_mapa_dimensional(mapa: str) -> str:
    nomes = {
        "capital_eldora": "Capital de Eldora",
        "pradaria_inicial": "Pradaria Inicial",
        "floresta_sombria": "Floresta Sombria",
        "pedreira_granito": "Pedreira de Granito",
    }

    return nomes.get(str(mapa or ""), str(mapa or "mapa desconhecido").replace("_", " ").title())


def _config_abates_dimensional(mapa: str) -> Dict[str, Any]:
    cfg_spawn = BOSS_DIMENSIONAL_CONFIG.get("spawn_por_abates") or {}
    default = cfg_spawn.get("default") or {}

    conf_mapa = cfg_spawn.get(mapa) or {}

    return {
        "ativo": bool(cfg_spawn.get("ativo", True)),
        "limite_abates": int(
            conf_mapa.get(
                "limite_abates",
                default.get("limite_abates", 500)
            ) or 500
        ),
        "chance_percent": float(
            conf_mapa.get(
                "chance_percent",
                default.get("chance_percent", 100)
            ) or 100
        ),
    }


def _emitir_fenda_dimensional_surgiu(socketio, evento: Dict[str, Any], motivo: str = "abates"):
    if not evento:
        return

    mapa_evento = evento.get("mapa") or evento.get("regiao") or "mapa_desconhecido"
    mapa_nome = _nome_mapa_dimensional(mapa_evento)

    mensagem = f"🌌 Uma Fenda Dimensional surgiu em {mapa_nome}!"

    payload_socket = {
        "evento": evento,
        "evento_id": evento.get("evento_id"),
        "mapa": mapa_evento,
        "regiao": mapa_evento,
        "mapa_nome": mapa_nome,
        "entrada_encerra_em": evento.get("entrada_encerra_em"),
        "tempo_entrada_restante": evento.get("tempo_entrada_restante"),
        "max_jogadores": evento.get("max_jogadores"),
        "origem": motivo,
        "mensagem": mensagem
    }

    try:
        if socketio:
            socketio.emit("fendaDimensionalSurgiu", payload_socket)
            socketio.emit("novaMensagemChat", {
                "remetente": "Sistema",
                "texto": mensagem,
                "tipo": "evento"
            })

            print(f"🌌 [DIMENSIONAL SOCKET] Fenda emitida por {motivo}: {mapa_evento}")
    except Exception as e:
        print(f"⚠️ [DIMENSIONAL SOCKET] Falha ao emitir Fenda automática: {e}")

    try:
        users_collection.database.client["eldora_bot"]["chat_historico"].insert_one({
            "remetente": "Sistema",
            "texto": mensagem,
            "alvo": "global",
            "tipo": "evento",
            "origem": motivo,
            "data_envio": datetime.utcnow()
        })
    except Exception as e:
        print(f"⚠️ [DIMENSIONAL CHAT] Falha ao salvar aviso da Fenda automática: {e}")


def registrar_abate_mapa(
    regiao: str,
    spawn_id: Optional[str] = None,
    monster_id: Optional[str] = None,
    socketio=None
) -> Dict[str, Any]:
    """
    Registra abate de mob normal.

    REGRA:
    - O contador é GERAL para todos os mapas permitidos.
    - O mapa onde o último mob morreu é o mapa onde a Fenda nasce.
    """
    global _socketio_ref
    if socketio is not None and _socketio_ref is None:
        _socketio_ref = socketio

    regiao = str(regiao or "").strip()
    spawn_id = str(spawn_id or "").strip()
    monster_id = str(monster_id or "").strip()

    if not regiao:
        return {
            "success": False,
            "error": "Região inválida."
        }

    mapas_permitidos = set(BOSS_DIMENSIONAL_CONFIG.get("mapas_permitidos", []))

    if regiao not in mapas_permitidos:
        return {
            "success": True,
            "contou": False,
            "motivo": "mapa_nao_permitido",
            "regiao": regiao
        }

    # Configuração global.
    # Usa o bloco default do registry como fonte principal.
    conf = _config_abates_dimensional("default")

    if not conf.get("ativo", True):
        return {
            "success": True,
            "contou": False,
            "motivo": "contador_desativado",
            "regiao": regiao
        }

    # Se já existe Fenda ativa, não cria outra e não soma.
    if obter_evento_ativo():
        contador_atual = int(_ler_contador_global_dimensional().get("abates", 0) or 0)

        return {
            "success": True,
            "contou": False,
            "motivo": "fenda_ja_ativa",
            "regiao": regiao,
            "abates": contador_atual
        }

    limite = int(
        conf.get("limite_abates", 500) or 500
    )

    chance = float(conf.get("chance_percent", 100) or 100)
    contador = _incrementar_contador_global_dimensional(
        regiao, spawn_id, monster_id, limite, chance
    )

    if contador["abates"] < limite:
        return {
            "success": True,
            "contou": True,
            "evento_criado": False,
            "tipo": "global",
            "regiao": regiao,
            "ultimo_mapa": regiao,
            "abates": contador["abates"],
            "limite": limite,
            "faltam": max(0, limite - contador["abates"])
        }

    # Um único processo reivindica o marco e reseta a contagem persistida.
    contador = _resetar_contador_apos_meta(limite)
    if not contador:
        contador_atual = int(_ler_contador_global_dimensional().get("abates", 0) or 0)
        return {
            "success": True,
            "contou": True,
            "evento_criado": False,
            "tipo": "global",
            "regiao": regiao,
            "abates": contador_atual,
            "limite": limite,
            "faltam": max(0, limite - contador_atual),
        }

    rolagem = random.random() * 100

    if rolagem > chance:
        print(
            f"🌌 [DIMENSIONAL ABATES GLOBAL] Limite atingido, "
            f"mas a chance falhou: roll={rolagem:.2f} chance={chance} "
            f"ultimo_mapa={regiao}"
        )

        return {
            "success": True,
            "contou": True,
            "evento_criado": False,
            "tipo": "global",
            "regiao": regiao,
            "ultimo_mapa": regiao,
            "limite": limite,
            "chance_percent": chance,
            "roll": rolagem,
            "motivo": "chance_falhou"
        }

    # A Fenda nasce no mapa onde o último mob morreu.
    evento = criar_evento_debug(mapa=regiao)

    if _evento_dimensional_ativo:
        _evento_dimensional_ativo["origem_spawn"] = "contador_abates_global"
        _evento_dimensional_ativo["spawn_por_abates"] = {
            "tipo": "global",
            "mapa_ativador": regiao,
            "regiao": regiao,
            "limite_abates": limite,
            "chance_percent": chance,
            "roll": rolagem,
            "ultimo_spawn_id": spawn_id,
            "ultimo_monster_id": monster_id,
            "criado_em": _agora()
        }

        evento = serializar_evento(_evento_dimensional_ativo)
        _persistir_evento_dimensional(_evento_dimensional_ativo)

    contador["eventos_criados"] = int(contador.get("eventos_criados", 0) or 0) + 1
    contador["ultimo_evento_id"] = evento.get("evento_id") if evento else None
    colecao_contador = _colecao_estado_dimensional()
    if colecao_contador is not None and evento:
        try:
            colecao_contador.update_one(
                {"_id": _CONTADOR_DIMENSIONAL_ID},
                {"$set": {
                    "eventos_criados": contador["eventos_criados"],
                    "ultimo_evento_id": contador["ultimo_evento_id"],
                    "atualizado_em": _agora(),
                }},
            )
        except Exception as exc:
            print(f"⚠️ [DIMENSIONAL ABATES] Não foi possível salvar o evento criado: {exc}")

    _emitir_fenda_dimensional_surgiu(socketio, evento, "contador_abates_global")

    return {
        "success": True,
        "contou": True,
        "evento_criado": True,
        "tipo": "global",
        "regiao": regiao,
        "ultimo_mapa": regiao,
        "evento": evento,
        "evento_id": evento.get("evento_id") if evento else None,
        "limite": limite,
        "chance_percent": chance,
        "roll": rolagem
    }

def obter_status_abates_dimensional() -> Dict[str, Any]:
    mapas = BOSS_DIMENSIONAL_CONFIG.get("mapas_permitidos", [])
    conf = _config_abates_dimensional("default")

    contador = _ler_contador_global_dimensional()

    return {
        "success": True,
        "ativo": bool((BOSS_DIMENSIONAL_CONFIG.get("spawn_por_abates") or {}).get("ativo", True)),
        "tipo": "global",
        "contador_global": {
            "abates": int(contador.get("abates", 0) or 0),
            "limite_abates": int(conf.get("limite_abates", 500) or 500),
            "chance_percent": float(conf.get("chance_percent", 100) or 100),
            "ultimo_mapa": contador.get("ultimo_mapa"),
            "ultimo_mapa_nome": _nome_mapa_dimensional(contador.get("ultimo_mapa")),
            "ultimo_spawn_id": contador.get("ultimo_spawn_id"),
            "ultimo_monster_id": contador.get("ultimo_monster_id"),
            "eventos_criados": int(contador.get("eventos_criados", 0) or 0),
            "ultimo_evento_id": contador.get("ultimo_evento_id"),
        },
        "mapas_permitidos": [
            {
                "regiao": mapa,
                "mapa_nome": _nome_mapa_dimensional(mapa)
            }
            for mapa in mapas
        ],
        "evento_ativo": serializar_evento()
    }

def obter_evento_ativo() -> Optional[Dict[str, Any]]:
    global _evento_dimensional_ativo

    if _evento_dimensional_ativo is None:
        _restaurar_evento_dimensional()

    if not _evento_dimensional_ativo:
        return None

    if _evento_dimensional_ativo.get("status") in ["finalizado", "cancelado"]:
        return None

    return _manter_evento_dimensional(_evento_dimensional_ativo)


def criar_evento_debug(mapa: Optional[str] = None) -> Dict[str, Any]:
    """
    Cria uma fenda manual para teste.
    Depois vamos trocar isso por spawn automático.
    """
    global _evento_dimensional_ativo

    cfg = BOSS_DIMENSIONAL_CONFIG

    mapas = cfg.get("mapas_permitidos", ["capital_eldora"])
    mapa_escolhido = mapa if mapa in mapas else random.choice(mapas)

    boss = copy.deepcopy(cfg["boss"])
    lacaios = copy.deepcopy(cfg["lacaios"])

    assets = copy.deepcopy(cfg.get("assets", {}))
    spritesheet = copy.deepcopy(cfg.get("spritesheet", {}))

    posicoes_por_mapa = cfg.get("posicoes_mapa", {}) or {}
    posicoes_tiles = copy.deepcopy(
        posicoes_por_mapa.get(mapa_escolhido)
        or posicoes_por_mapa.get("capital_eldora")
        or {}
    )

    def converter_posicoes_tiles(posicoes):
        saida = {}

        for chave, pos in (posicoes or {}).items():
            tile_x = int(pos.get("tile_x", 0) or 0)
            tile_y = int(pos.get("tile_y", 0) or 0)

            saida[chave] = {
                "tile_x": tile_x,
                "tile_y": tile_y,
                "x": tile_x * 32,
                "y": tile_y * 32
            }

        return saida

    posicoes_mapa = converter_posicoes_tiles(posicoes_tiles)

    now = _agora()

    evento = {
        "evento_id": _novo_evento_id(),
        "template_id": cfg["template_id"],
        "tipo": "boss_dimensional",
        "nome_evento": cfg["nome_evento"],
        "nome_boss": cfg["nome_boss"],
        "mapa": mapa_escolhido,
        "regiao": mapa_escolhido,
        "status": "aguardando_jogadores",
        "fase": 1,
        "rodada": 0,
        "max_jogadores": int(cfg.get("max_jogadores", 20)),
        "criado_em": now,
        "entrada_encerra_em": now + int(cfg.get("tempo_entrada_segundos", 600)),
        "jogadores": {},
        "inimigos": {
            boss["id"]: boss,
            lacaios[0]["id"]: lacaios[0],
            lacaios[1]["id"]: lacaios[1],
        },
        "logs": [
            {
                "ts": now,
                "tipo": "sistema",
                "texto": f"Uma Fenda Dimensional apareceu em {mapa_escolhido}."
            }
        ],
        "assets": assets,
        "spritesheet": spritesheet,
        "posicoes_mapa": posicoes_mapa,
        "finalizado": False
    }

    _evento_dimensional_ativo = evento
    _persistir_evento_dimensional(evento)
    return serializar_evento(evento)


def entrar_no_evento(user_id: str) -> Dict[str, Any]:
    with _LOCK_DIMENSIONAL:
        return _entrar_no_evento_sem_trava(user_id)


def _entrar_no_evento_sem_trava(user_id: str) -> Dict[str, Any]:
    evento = obter_evento_ativo()

    if not evento:
        return {
            "success": False,
            "error": "Nenhuma Fenda Dimensional ativa."
        }

    if evento.get("status") != "aguardando_jogadores":
        return {
            "success": False,
            "error": "A Fenda já começou ou foi encerrada."
        }

    if _agora() >= float(evento.get("entrada_encerra_em", 0) or 0):
        evento = verificar_inicio_automatico(evento, "entrada_tempo_esgotado")

        return {
            "success": False,
            "error": "O tempo de entrada da Fenda acabou. A batalha já começou ou a Fenda foi fechada.",
            "evento": serializar_evento(evento) if evento else None
        }

    user_id = _normalizar_user_id(user_id)

    if not user_id:
        return {
            "success": False,
            "error": "ID do jogador inválido."
        }

    jogadores = evento.setdefault("jogadores", {})

    if user_id in jogadores:
        return {
            "success": True,
            "evento": serializar_evento(evento),
            "message": "Você já está dentro da Fenda."
        }

    if len(jogadores) >= int(evento.get("max_jogadores", 20)):
        return {
            "success": False,
            "error": "A Fenda já está cheia."
        }

    pdata = _buscar_player(user_id)

    if not pdata:
        return {
            "success": False,
            "error": "Personagem não encontrado."
        }

    stats = get_combat_stats_sync(pdata)

    char_id = str(pdata.get("_id", user_id))

    skin_equipada = (
        pdata.get("equipped_skin") or
        pdata.get("skin_equipada") or
        pdata.get("skin") or
        "aventureiro_m"
    )

    jogadores[char_id] = {
        "user_id": char_id,
        "id": char_id,
        "char_id": char_id,
        "_id": char_id,

        "nome": pdata.get("character_name", pdata.get("nome", "Herói")),
        "classe": pdata.get("class", pdata.get("classe", "aventureiro")),

        "skin": skin_equipada,
        "equipped_skin": skin_equipada,
        "skin_equipada": skin_equipada,        "level": int(pdata.get("level", 1) or 1),
        "hp": int(stats.get("current_hp", stats.get("max_hp", 100)) or 100),
        "hp_max": int(stats.get("max_hp", 100) or 100),
        "mp": int(stats.get("current_mp", stats.get("max_mana", 50)) or 50),
        "mp_max": int(stats.get("max_mana", 50) or 50),
        "attack": int(stats.get("attack", 5) or 5),
        "defense": int(stats.get("defense", 0) or 0),
        "initiative": int(stats.get("initiative", 5) or 5),
        "double_attack_chance_flat": float(stats.get("double_attack_chance_flat", 0) or 0),
        "luck": int(stats.get("luck", 0) or 0),
        "magic_attack": int(stats.get("magic_attack", 0) or 0),
        "vivo": True,
        "entrou_em": _agora(),
        "acao_enviada": False,
    }

    evento.setdefault("logs", []).append({
        "ts": _agora(),
        "tipo": "entrada",
        "texto": f"{jogadores[char_id]['nome']} entrou na Fenda Dimensional."
    })

    evento = verificar_inicio_automatico(evento, "entrada_jogador")
    if evento:
        _persistir_evento_dimensional(evento)
        if evento.get("status") == "aguardando_jogadores":
            _avisar_fenda("fendaDimensionalAtualizada", evento, animacoes=[], autor_id=char_id)

    return {
        "success": True,
        "evento": serializar_evento(evento) if evento else None,
        "message": "Você entrou na Fenda Dimensional."
    }


def sair_do_evento(user_id: str) -> Dict[str, Any]:
    with _LOCK_DIMENSIONAL:
        return _sair_do_evento_sem_trava(user_id)


def _sair_do_evento_sem_trava(user_id: str) -> Dict[str, Any]:
    evento = obter_evento_ativo()

    if not evento:
        return {
            "success": False,
            "error": "Nenhuma Fenda Dimensional ativa."
        }

    user_id = _normalizar_user_id(user_id)
    jogadores = evento.setdefault("jogadores", {})

    if user_id in jogadores:
        if evento.get("status") == "em_combate":
            _aplicar_desgaste_evento_dimensional(evento, [user_id])

        nome = jogadores[user_id].get("nome", "Herói")
        del jogadores[user_id]

        evento.setdefault("logs", []).append({
            "ts": _agora(),
            "tipo": "saida",
            "texto": f"{nome} saiu da Fenda Dimensional."
        })
        evento["_animacoes_rodada"] = []
        _avancar_rodada_se_pronta(evento)
        if evento.get("status") in ("vitoria", "derrota"):
            _aplicar_desgaste_evento_dimensional(evento)
            _entregar_premios_fenda(evento)
            evento.setdefault("encerrado_em", _agora())
        _persistir_evento_dimensional(evento)
        _avisar_fenda(
            "fendaDimensionalAtualizada",
            evento,
            animacoes=list(evento.get("_animacoes_rodada") or []),
            autor_id=user_id,
        )

    return {
        "success": True,
        "evento": serializar_evento(evento),
        "message": "Você saiu da Fenda Dimensional."
    }

def iniciar_batalha(user_id: str) -> Dict[str, Any]:
    evento = obter_evento_ativo()

    if not evento:
        return {
            "success": False,
            "error": "Nenhuma Fenda Dimensional ativa."
        }

    if evento.get("status") != "aguardando_jogadores":
        return {
            "success": False,
            "error": "A Fenda já começou ou foi encerrada.",
            "evento": serializar_evento(evento)
        }

    user_id = _resolver_user_id_no_evento(evento, user_id)

    jogadores = evento.get("jogadores", {}) or {}

    if user_id not in jogadores:
        return {
            "success": False,
            "error": "Entre na Fenda antes de iniciar a batalha.",
            "evento": serializar_evento(evento)
        }

    qtd_jogadores = len(jogadores)
    max_jogadores = int(evento.get("max_jogadores", 20) or 20)
    entrada_encerra_em = float(evento.get("entrada_encerra_em", 0) or 0)

    tempo_acabou = entrada_encerra_em > 0 and _agora() >= entrada_encerra_em
    lotou = qtd_jogadores >= max_jogadores

    if not tempo_acabou and not lotou:
        restante = max(0, int(entrada_encerra_em - _agora()))

        return {
            "success": False,
            "error": f"A Fenda só inicia quando o tempo acabar ou completar {max_jogadores}/{max_jogadores} heróis.",
            "tempo_entrada_restante": restante,
            "qtd_jogadores": qtd_jogadores,
            "max_jogadores": max_jogadores,
            "evento": serializar_evento(evento)
        }

    from modules.events import dimensional_boss_engine as engine

    if lotou:
        evento.setdefault("logs", []).append({
            "ts": _agora(),
            "tipo": "sistema",
            "texto": f"A Fenda atingiu {qtd_jogadores}/{max_jogadores} heróis e iniciou automaticamente."
        })
    else:
        evento.setdefault("logs", []).append({
            "ts": _agora(),
            "tipo": "sistema",
            "texto": "O tempo de entrada acabou. A batalha iniciou automaticamente."
        })

    resultado = engine.iniciar_batalha_evento(evento)
    _persistir_evento_dimensional(evento)
    if resultado.get("success"):
        _avisar_fenda("fendaDimensionalIniciada", evento, mensagem="A batalha da Fenda Dimensional começou!")

    return {
        **resultado,
        "evento": serializar_evento(evento)
    }


def executar_acao(user_id: str, alvo_id: str, tipo: str = "ataque_basico", skill_id: str = None) -> Dict[str, Any]:
    with _LOCK_DIMENSIONAL:
        return _executar_acao_sem_trava(user_id, alvo_id, tipo, skill_id)


def _executar_acao_sem_trava(user_id: str, alvo_id: str, tipo: str = "ataque_basico", skill_id: str = None) -> Dict[str, Any]:
    evento = obter_evento_ativo()

    if not evento:
        return {
            "success": False,
            "error": "Nenhuma Fenda Dimensional ativa."
        }

    user_id = _resolver_user_id_no_evento(evento, user_id)

    from modules.events import dimensional_boss_engine as engine

    if tipo in ["ataque_basico", "atacar"]:
        resultado = engine.executar_ataque_basico(evento, user_id, alvo_id)

    elif tipo in ["magia", "skill"]:
        resultado = engine.executar_skill(evento, user_id, alvo_id, skill_id)

    else:
        return {
            "success": False,
            "error": "Tipo de ação inválido."
        }

    if resultado.get("success"):
        jogador = (evento.get("jogadores") or {}).get(user_id)
        if jogador:
            jogador["rodadas_perdidas"] = 0
        agiram = evento.setdefault("agiram", [])
        if user_id not in agiram:
            agiram.append(user_id)

    if evento.get("status") in ("vitoria", "derrota") or evento.get("finalizado"):
        _aplicar_desgaste_evento_dimensional(evento)
        _entregar_premios_fenda(evento)
        evento.setdefault("encerrado_em", _agora())
    _persistir_evento_dimensional(evento)

    if resultado.get("success"):
        _avisar_fenda(
            "fendaDimensionalAtualizada",
            evento,
            animacoes=list(resultado.get("animacoes_acao") or []) + list(resultado.get("animacoes_rodada") or []),
            autor_id=user_id,
        )

    return {
        **resultado,
        "evento": serializar_evento(evento)
    }

def encerrar_evento_debug() -> Dict[str, Any]:
    global _evento_dimensional_ativo

    if not _evento_dimensional_ativo:
        return {
            "success": True,
            "message": "Nenhuma Fenda Dimensional ativa."
        }

    evento_id = _evento_dimensional_ativo.get("evento_id")

    if _evento_dimensional_ativo.get("status") == "em_combate":
        _aplicar_desgaste_evento_dimensional(_evento_dimensional_ativo)

    _evento_dimensional_ativo["status"] = "cancelado"
    _evento_dimensional_ativo["finalizado"] = True

    _remover_evento_dimensional_persistido(evento_id)
    _evento_dimensional_ativo = None

    return {
        "success": True,
        "message": "Fenda Dimensional encerrada.",
        "evento_id": evento_id
    }


