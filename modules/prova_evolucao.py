"""Prova de evolução de classe.

A tela de evolução mostra a próxima ascensão da classe: o nível pedido, as
etapas (cada uma cobra emblemas, essências e ouro uma única vez), o que a
ascensão dá (habilidade nova e atributos) e o guardião da prova.

Com todas as etapas pagas, "Enfrentar o guardião" cria um encontro pessoal
fora do mapa ("_prova_evolucao") e a luta usa o combate de caçada normal.
Vencer marca a prova como vencida (stats.py chama
record_evolution_trial_victory) e libera "Concluir ascensão". Perder não tira
nada: o guardião volta com a vida cheia na próxima tentativa, sem nova cobrança.
"""

from __future__ import annotations

import copy
import time

from bson import ObjectId

REGIAO_PROVA = "_prova_evolucao"
PREFIXO_SPAWN = "prova_evo_"
EVENTO_PROVA = "prova_evolucao"
BASE_ARTE = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/"
PASTA_GUARDIOES = "mob/combate/_evolution_trials/"

# Atributos comparados antes e depois da ascensão.
ATRIBUTOS = (
    ("max_hp", "Vida"), ("max_mana", "Mana"), ("attack", "Ataque"),
    ("magic_attack", "Ataque Mágico"), ("defense", "Defesa"),
    ("initiative", "Agilidade"), ("luck", "Sorte"),
)


def eh_spawn_de_prova(spawn_id) -> bool:
    return str(spawn_id or "").startswith(PREFIXO_SPAWN)


def url_guardiao(monster_id: str) -> str:
    return f"{BASE_ARTE}{PASTA_GUARDIOES}{monster_id}.png"


def guardiao(monster_id: str) -> dict | None:
    from modules.game_data.monsters import MONSTERS_DATA
    for m in MONSTERS_DATA.get("_evolution_trials", []) or []:
        if m.get("id") == monster_id:
            return m
    return None


def _nome_classe(classe: str) -> str:
    try:
        from modules.game_data.classes import CLASSES_DATA
        dados = CLASSES_DATA.get(classe) or {}
        nome = dados.get("display_name") or dados.get("nome")
        if nome:
            return str(nome)
    except Exception:
        pass
    from modules.game_data import class_evolution as evo
    for lista in evo.EVOLUTIONS.values():
        for o in lista:
            if o.get("to") == classe:
                return str(o.get("display_name") or classe.replace("_", " ").title())
    return classe.replace("_", " ").title()


def _item(item_id: str) -> dict:
    from modules.game_data import items as items_data
    info = {}
    try:
        info = items_data.get_item_info(item_id) or {}
    except Exception:
        info = {}
    return {
        "id": item_id,
        "nome": info.get("display_name") or info.get("nome") or item_id.replace("_", " ").title(),
        "emoji": info.get("emoji") or "📦",
    }


def _atributos(pdata: dict, classe: str | None = None) -> dict:
    from modules.player.combat_stats import get_combat_stats_sync
    copia = copy.deepcopy(pdata)
    if classe:
        copia["class"] = classe
        copia["class_key"] = classe
    try:
        stats = get_combat_stats_sync(copia) or {}
    except Exception:
        return {}
    return {chave: int(stats.get(chave, 0) or 0) for chave, _ in ATRIBUTOS}


def painel(pdata: dict) -> dict:
    """Tudo o que a tela de evolução mostra, já calculado no servidor."""
    from modules.class_evolution_service import _item_quantity, get_player_evolution_status
    from modules.game_data.skills import SKILL_DATA

    status = get_player_evolution_status(pdata)
    classe = str(pdata.get("class") or pdata.get("class_key") or "").lower()
    opcao = status.get("option") or {}
    resposta = {
        "status": status.get("status"),
        "mensagem": status.get("message", ""),
        "classe": classe,
        "classe_nome": _nome_classe(classe),
        "nivel": int(pdata.get("level") or 1),
        "ouro": int(pdata.get("gold") or 0),
    }
    if not opcao:
        return resposta

    alvo = str(opcao.get("to") or "")
    etapas = []
    for no in status.get("path_nodes", []) or []:
        custo = []
        for item_id, qtd in (no.get("cost") or {}).items():
            if item_id == "gold":
                continue
            item = _item(item_id)
            item.update({"qtd": int(qtd), "tem": _item_quantity(pdata, item_id)})
            custo.append(item)
        ouro = int((no.get("cost") or {}).get("gold", 0) or 0)
        pode = (
            no.get("status") == "available"
            and resposta["ouro"] >= ouro
            and all(c["tem"] >= c["qtd"] for c in custo)
            and resposta["nivel"] >= int(opcao.get("min_level") or 999)
        )
        etapas.append({
            "id": no.get("id"), "desc": no.get("desc", ""), "status": no.get("status"),
            "ouro": ouro, "itens": custo, "pode_pagar": pode,
        })

    habilidades = []
    for sid in opcao.get("unlocks_skills", []) or []:
        info = SKILL_DATA.get(sid) or {}
        habilidades.append({
            "id": sid,
            "nome": info.get("display_name") or sid.replace("_", " ").title(),
            "descricao": info.get("description") or "",
        })

    antes = _atributos(pdata)
    depois = _atributos(pdata, alvo)
    ganhos = []
    for chave, nome in ATRIBUTOS:
        a, d = antes.get(chave, 0), depois.get(chave, 0)
        if a or d:
            ganhos.append({"id": chave, "nome": nome, "antes": a, "depois": d})

    mob_id = str(opcao.get("trial_monster_id") or "")
    mob = guardiao(mob_id) if mob_id else None
    prova = pdata.get("evolution_trial") if isinstance(pdata.get("evolution_trial"), dict) else None
    if prova and prova.get("target_class") != alvo:
        prova = None

    resposta.update({
        "proxima": {
            "para": alvo, "nome": opcao.get("display_name") or _nome_classe(alvo),
            "tier": int(opcao.get("tier_num") or 0), "nivel_minimo": int(opcao.get("min_level") or 0),
            "descricao": opcao.get("desc") or "",
        },
        "etapas": etapas,
        "etapas_concluidas": bool(status.get("all_nodes_complete")),
        "habilidades": habilidades,
        "atributos": ganhos,
        "guardiao": {
            "id": mob_id, "nome": (mob or {}).get("name") or "Guardião desconhecido",
            "vida": int((mob or {}).get("hp", 0) or 0), "ataque": int((mob or {}).get("attack", 0) or 0),
            "defesa": int((mob or {}).get("defense", 0) or 0), "imagem": url_guardiao(mob_id),
            "existe": bool(mob),
        } if mob_id else None,
        "prova": {"status": prova.get("status")} if prova else None,
    })
    return resposta


def iniciar_prova(users_collection, pdata: dict, sistema_cacada) -> dict:
    """Prepara o encontro com o guardião. Não cobra nada: as etapas já foram pagas."""
    from modules.class_evolution_service import get_player_evolution_status

    status = get_player_evolution_status(pdata)
    opcao = status.get("option") or {}
    alvo = str(opcao.get("to") or "")
    if not alvo or status.get("status") == "locked":
        return {"erro": status.get("message") or "Nenhuma evolução disponível agora."}
    if int(pdata.get("level") or 1) < int(opcao.get("min_level") or 999):
        return {"erro": f"Você precisa do nível {opcao.get('min_level')}."}
    if not status.get("all_nodes_complete"):
        return {"erro": "Conclua todas as etapas da ascensão antes de enfrentar o guardião."}
    mob_id = str(opcao.get("trial_monster_id") or "")
    mob = guardiao(mob_id)
    if not mob:
        return {"erro": "O guardião desta ascensão ainda não foi preparado."}

    prova = pdata.get("evolution_trial") if isinstance(pdata.get("evolution_trial"), dict) else {}
    if prova.get("target_class") == alvo and prova.get("status") == "won":
        return {"erro": "Você já venceu o guardião. Conclua a ascensão."}

    oid = pdata["_id"] if isinstance(pdata.get("_id"), ObjectId) else ObjectId(str(pdata.get("_id")))
    nova = {"target_class": alvo, "monster_id": mob_id, "status": "started", "path_complete": True,
            "inicio": int(time.time())}
    # Só troca a prova se ela ainda não foi vencida (dois pedidos juntos não estragam a vitória).
    resultado = users_collection.update_one(
        {"_id": oid, "evolution_trial.status": {"$ne": "won"}},
        {"$set": {"evolution_trial": nova}},
    )
    if resultado.matched_count != 1:
        return {"erro": "Você já venceu o guardião. Conclua a ascensão."}
    try:
        from modules.player import core
        chave = core._get_cache_key(str(oid))
        core._player_cache.pop(chave, None)
        core._player_cache_time.pop(chave, None)
    except Exception:
        pass

    dono = str(oid)
    spawn_id = f"{PREFIXO_SPAWN}{dono}"
    vivos = sistema_cacada.mobs_vivos.setdefault(REGIAO_PROVA, {})
    # Cada tentativa começa com o guardião inteiro.
    vivos[spawn_id] = {
        "spawn_id": spawn_id,
        "monster_id": mob_id,
        "name": mob.get("name"),
        "level": int(opcao.get("min_level") or 1),
        "hp_atual": int(mob.get("hp", 1) or 1),
        "hp_max": int(mob.get("hp", 1) or 1),
        "attack": int(mob.get("attack", 5) or 5),
        "defense": int(mob.get("defense", 0) or 0),
        "initiative": int(mob.get("initiative", 0) or 0),
        "luck": int(mob.get("luck", 0) or 0),
        "xp_reward": 0, "gold_drop": 0, "loot_table": [],
        "is_boss": True,
        "evolution_trial": True,
        "evolution_trial_owner_id": dono,
        "quest_event_id": EVENTO_PROVA,
        "event_owner_id": dono,
        "asset_region": "_evolution_trials",
    }
    return {"sucesso": True, "spawn_id": spawn_id, "guardiao": mob.get("name"), "imagem": url_guardiao(mob_id)}
