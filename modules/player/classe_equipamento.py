"""Equipamento por classe.

Uma peça marcada para uma classe serve para essa classe e para as evoluções
dela (um Elementalista usa peças de Mago, um Lich usa peças de Necromante).
Depois de uma troca de classe, o que ficou no corpo e não serve mais volta
para a mochila e deixa de contar nos atributos. Nenhum item é apagado.
"""
from __future__ import annotations


def classe_do_jogador(pdata: dict) -> str:
    return str(
        (pdata or {}).get("class") or (pdata or {}).get("class_key") or "aventureiro"
    ).strip().lower()


def requisito_classe(item: dict | None, info: dict | None) -> list[str]:
    item = item if isinstance(item, dict) else {}
    info = info if isinstance(info, dict) else {}
    req = item.get("required_class") or info.get("required_class") or item.get("class_req") or info.get("class_req")
    if not req:
        return []
    lista = req if isinstance(req, (list, tuple, set)) else [req]
    return [str(x).strip().lower() for x in lista if str(x).strip()]


def linha_da_classe(classe: str) -> list[str]:
    """A classe e as classes de onde ela evoluiu."""
    classe = str(classe or "").strip().lower()
    try:
        from modules.game_data.class_evolution import get_class_ancestry
        linha = [str(c).lower() for c in (get_class_ancestry(classe) or [])]
    except Exception:
        linha = []
    return linha or [classe]


def pode_usar(classe: str, permitidas: list[str]) -> bool:
    if not permitidas or "any" in permitidas:
        return True
    return any(c in permitidas for c in linha_da_classe(classe))


def _info_base(base_id: str) -> dict:
    try:
        from modules import game_data
        return (game_data.ITEMS_DATA or {}).get(base_id) or (getattr(game_data, "ITEM_BASES", {}) or {}).get(base_id, {}) or {}
    except Exception:
        return {}


def item_serve(pdata: dict, item: dict | None, base_id: str | None = None) -> bool:
    item = item if isinstance(item, dict) else {}
    info = _info_base(base_id or item.get("base_id") or "")
    return pode_usar(classe_do_jogador(pdata), requisito_classe(item, info))


def pecas_que_nao_servem(pdata: dict) -> list[dict]:
    """Peças no corpo que a classe atual não pode usar."""
    inventario = pdata.get("inventory") if isinstance(pdata.get("inventory"), dict) else {}
    equipamento = pdata.get("equipment") if isinstance(pdata.get("equipment"), dict) else {}
    classe = classe_do_jogador(pdata)
    fora = []
    for slot, uid in equipamento.items():
        if not uid or slot == "tool":
            continue
        item = inventario.get(uid) if isinstance(inventario.get(uid), dict) else {}
        base_id = item.get("base_id") or uid
        info = _info_base(base_id)
        if pode_usar(classe, requisito_classe(item, info)):
            continue
        nome = item.get("display_name") or info.get("display_name") or info.get("nome_exibicao") or base_id
        fora.append({"slot": slot, "uid": uid, "nome": str(nome)})
    return fora


def guardar_pecas_que_nao_servem(users_collection, pdata: dict) -> list[str]:
    """Tira do corpo o que não serve para a classe atual. Devolve os nomes."""
    fora = pecas_que_nao_servem(pdata)
    if not fora or not pdata.get("_id"):
        return []
    filtro = {"_id": pdata["_id"]}
    from datetime import datetime, timezone
    # O aviso fica guardado por uns dias para o jogador ver na próxima tela.
    campos = {"aviso_equipamento_removido": {
        "nomes": [peca["nome"] for peca in fora],
        "em": datetime.now(timezone.utc).isoformat(),
    }}
    for peca in fora:
        # Só tira se a mesma peça ainda estiver no mesmo lugar.
        filtro[f"equipment.{peca['slot']}"] = peca["uid"]
        campos[f"equipment.{peca['slot']}"] = None
    resultado = users_collection.update_one(filtro, {"$set": campos})
    if not resultado.modified_count:
        return []
    equipamento = pdata.get("equipment") if isinstance(pdata.get("equipment"), dict) else {}
    for peca in fora:
        equipamento[peca["slot"]] = None
    pdata["equipment"] = equipamento
    try:
        # O combate lê o herói do cache: a mudança precisa valer já.
        from modules.player import core
        chave = core._get_cache_key(pdata["_id"])
        core._player_cache.pop(chave, None)
        core._player_cache_time.pop(chave, None)
    except Exception:
        pass
    return [peca["nome"] for peca in fora]


def aviso_pendente(pdata: dict, dias: int = 3) -> dict | None:
    """Aviso das peças que voltaram para a mochila, enquanto for recente."""
    aviso = (pdata or {}).get("aviso_equipamento_removido")
    if not isinstance(aviso, dict) or not aviso.get("nomes"):
        return None
    try:
        from datetime import datetime, timezone, timedelta
        em = datetime.fromisoformat(str(aviso.get("em")))
        if datetime.now(timezone.utc) - em > timedelta(days=dias):
            return None
    except Exception:
        return None
    return {"nomes": list(aviso["nomes"]), "em": str(aviso["em"])}
