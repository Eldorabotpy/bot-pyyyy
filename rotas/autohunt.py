# rotas/autohunt.py  — Caçada Automática (server-side, Premium)
from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from flask import Blueprint, jsonify, request, session

from modules.player.core import users_collection
from modules.game_data.monsters import MONSTERS_DATA
from modules.game_data.map_spawns import MAP_SPAWNS
from modules.game_data.items import ITEMS_DATA

autohunt_bp = Blueprint("autohunt", __name__)

SEGUNDOS_POR_ABATE = 30
QUANTIDADES_VALIDAS = {10, 25, 35}
MAX_QUANTIDADE = 35

NOMES_REGIOES = {
    "pradaria_inicial": "Pradaria Inicial",
    "floresta_sombria": "Floresta Sombria",
    "pedreira_granito": "Pedreira de Granito",
    "campos_linho": "Campos de Linho",
    "pico_grifo": "Pico do Grifo",
    "mina_ferro": "Mina de Ferro",
    "dungeon_01": "Catacumbas do Rei Caído",
}


def _utcnow():
    return datetime.now(timezone.utc)


def _parse_iso(s: str | None):
    if not s:
        return None
    try:
        dt = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _auth_char_id() -> str | None:
    """Retorna o char_id da sessão ou None."""
    return session.get("char_id")


def _verificar_premium(pdata: dict) -> bool:
    ep = pdata.get("eldora_premium") or {}
    if not ep.get("ativo"):
        return False
    exp = _parse_iso(ep.get("expiracao"))
    if exp and _utcnow() > exp:
        return False
    return bool(ep.get("auto_cacada"))


def _mobs_da_regiao(regiao: str) -> list[dict]:
    base = regiao.split("_")[0] + "_" + regiao.split("_")[1] if regiao.count("_") >= 1 else regiao
    # Tenta a region exata primeiro, depois sem sufixo de andar
    mobs = MONSTERS_DATA.get(regiao, [])
    if not mobs:
        partes = regiao.rsplit("_", 1)
        if partes[-1].isdigit():
            mobs = MONSTERS_DATA.get(partes[0], [])
    return mobs


def _regiao_tem_spawns(regiao: str) -> bool:
    if regiao in MAP_SPAWNS and MAP_SPAWNS[regiao]:
        return True
    # andares adicionais (mina_ferro_2, _3, ...)
    return any(k.startswith(regiao + "_") for k in MAP_SPAWNS)


def _calcular_recompensas(mobs: list[dict], quantidade: int) -> dict:
    xp_total = 0
    gold_total = 0
    items_ganhos: list[str] = []

    for _ in range(quantidade):
        mob = random.choice(mobs)
        xp_total += mob.get("xp_reward", 10) + random.randint(-2, 4)
        gold_total += mob.get("gold_drop", 5) + random.randint(0, 3)
        for loot in mob.get("loot_table", []):
            chance = loot.get("drop_chance", 0)
            if random.random() * 100 < chance:
                item_id = loot.get("item_id")
                if item_id and item_id in ITEMS_DATA:
                    items_ganhos.append(item_id)

    return {"xp": max(1, xp_total), "gold": max(0, gold_total), "items": items_ganhos}


def _previa_recompensas(mobs: list[dict], quantidade: int) -> dict:
    avg_xp = sum(m.get("xp_reward", 10) for m in mobs) / len(mobs)
    avg_gold = sum(m.get("gold_drop", 5) for m in mobs) / len(mobs)
    return {
        "xp_min": int(avg_xp * quantidade * 0.85),
        "xp_max": int(avg_xp * quantidade * 1.15),
        "gold_min": int(avg_gold * quantidade * 0.85),
        "gold_max": int(avg_gold * quantidade * 1.15),
    }


@autohunt_bp.post("/api/autohunt/iniciar")
def iniciar_autohunt():
    dados = request.get_json(silent=True) or {}
    char_id = dados.get("user_id") or _auth_char_id()
    if not char_id:
        return jsonify({"erro": "Sessão inválida."}), 401

    quantidade = int(dados.get("quantidade", 0))
    if quantidade not in QUANTIDADES_VALIDAS:
        return jsonify({"erro": f"Quantidade inválida. Escolha entre: {sorted(QUANTIDADES_VALIDAS)}"}), 400

    try:
        pdata = users_collection.find_one({"_id": ObjectId(char_id)})
    except Exception:
        return jsonify({"erro": "Herói não encontrado."}), 404

    if not pdata:
        return jsonify({"erro": "Herói não encontrado."}), 404

    if not _verificar_premium(pdata):
        return jsonify({"erro": "A Caçada Automática é exclusiva do Eldora Premium. 👑"}), 403

    state = pdata.get("player_state") or {}
    if state.get("action") not in (None, "idle", ""):
        return jsonify({"erro": "Você já está em uma ação. Termine-a antes de caçar."}), 409

    regiao = pdata.get("current_location", "pradaria_inicial")
    if regiao == "capital_eldora":
        return jsonify({"erro": "Você está na Capital. Viaje para uma área selvagem primeiro."}), 400

    mobs = _mobs_da_regiao(regiao)
    if not mobs or not _regiao_tem_spawns(regiao):
        return jsonify({"erro": "Esta região ainda não tem monstros para caçar."}), 400

    agora = _utcnow().replace(microsecond=0)
    fim = agora + timedelta(seconds=quantidade * SEGUNDOS_POR_ABATE)

    novo_estado = {
        "action": "auto_hunting",
        "started_at": agora.isoformat(),
        "finish_time": fim.isoformat(),
        "details": {
            "hunt_count": quantidade,
            "region_key": regiao,
        },
    }

    users_collection.update_one(
        {"_id": ObjectId(char_id)},
        {"$set": {"player_state": novo_estado}},
    )

    previa = _previa_recompensas(mobs, quantidade)
    return jsonify({
        "sucesso": True,
        "finish_time": fim.isoformat(),
        "regiao": regiao,
        "regiao_nome": NOMES_REGIOES.get(regiao, regiao),
        "quantidade": quantidade,
        **previa,
    })


@autohunt_bp.post("/api/autohunt/finalizar")
def finalizar_autohunt():
    dados = request.get_json(silent=True) or {}
    char_id = dados.get("user_id") or _auth_char_id()
    if not char_id:
        return jsonify({"erro": "Sessão inválida."}), 401

    try:
        pdata = users_collection.find_one({"_id": ObjectId(char_id)})
    except Exception:
        return jsonify({"erro": "Herói não encontrado."}), 404

    if not pdata:
        return jsonify({"erro": "Herói não encontrado."}), 404

    state = pdata.get("player_state") or {}
    if state.get("action") != "auto_hunting":
        return jsonify({"erro": "Nenhuma caçada ativa para finalizar."}), 400

    fim = _parse_iso(state.get("finish_time"))
    agora = _utcnow()
    if fim and agora < fim - timedelta(seconds=5):
        restante = int((fim - agora).total_seconds())
        return jsonify({"erro": f"A caçada termina em {restante}s."}), 400

    details = state.get("details") or {}
    regiao = details.get("region_key", pdata.get("current_location", "pradaria_inicial"))
    quantidade = int(details.get("hunt_count", 10))

    mobs = _mobs_da_regiao(regiao)
    if not mobs:
        mobs = [{"xp_reward": 12, "gold_drop": 5, "loot_table": []}]

    recompensas = _calcular_recompensas(mobs, quantidade)

    update = {
        "$set": {"player_state": {"action": "idle"}},
        "$inc": {
            "xp": recompensas["xp"],
            "gold": recompensas["gold"],
        },
    }

    # Bestiário: incrementa abates por mob
    for _ in range(quantidade):
        mob = random.choice(mobs)
        mob_id = mob.get("id", "")
        if mob_id:
            update["$inc"][f"bestiario.{mob_id}"] = \
                update["$inc"].get(f"bestiario.{mob_id}", 0) + 1

    users_collection.update_one({"_id": ObjectId(char_id)}, update)

    # Inventário: adicionar itens individualmente
    if recompensas["items"]:
        from modules.player.inventory import add_item_to_inventory
        pdata_novo = users_collection.find_one({"_id": ObjectId(char_id)})
        inv = pdata_novo.get("inventory") or {}
        for item_id in recompensas["items"]:
            inv = add_item_to_inventory(inv, item_id, 1)
        users_collection.update_one(
            {"_id": ObjectId(char_id)},
            {"$set": {"inventory": inv}},
        )

    nomes_itens = [
        ITEMS_DATA[i]["display_name"] if i in ITEMS_DATA else i
        for i in recompensas["items"]
    ]

    return jsonify({
        "sucesso": True,
        "xp": recompensas["xp"],
        "gold": recompensas["gold"],
        "items": nomes_itens,
        "regiao_nome": NOMES_REGIOES.get(regiao, regiao),
    })


@autohunt_bp.post("/api/autohunt/cancelar")
def cancelar_autohunt():
    dados = request.get_json(silent=True) or {}
    char_id = dados.get("user_id") or _auth_char_id()
    if not char_id:
        return jsonify({"erro": "Sessão inválida."}), 401

    try:
        result = users_collection.update_one(
            {"_id": ObjectId(char_id), "player_state.action": "auto_hunting"},
            {"$set": {"player_state": {"action": "idle"}}},
        )
    except Exception:
        return jsonify({"erro": "Herói não encontrado."}), 404

    if result.matched_count == 0:
        return jsonify({"erro": "Nenhuma caçada ativa para cancelar."}), 400

    return jsonify({"sucesso": True})
