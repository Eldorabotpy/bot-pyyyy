"""Legião do Necromante fora do combate do mapa.

As regras são as mesmas do combate do mapa (modules/player/stats.py):
cada uso de "Levantar Esqueletos" gasta 1 Ectoplasma e ergue 1 esqueleto,
até o limite da raridade da habilidade (no máximo 8); a cada ação do
Necromante a legião causa 18% do Ataque Mágico por esqueleto. A legião
pertence a uma luta só e some quando ela acaba.
"""

from __future__ import annotations

LIMITE_ABSOLUTO = 10  # 8 normalmente; o Exército Eterno libera +2.
ESCALA_PADRAO = 0.18
ANIM_LEGIAO = "invocacao_sombria"


def classe_do_jogador(pdata: dict | None) -> str:
    pdata = pdata or {}
    return str(pdata.get("class_key") or pdata.get("class") or pdata.get("classe") or "").strip().lower()


def eh_necromante(pdata: dict | None) -> bool:
    """Necromante ou uma das suas evoluções."""
    from modules.combat.necromante_habilidades import eh_linha_necromante
    return eh_linha_necromante(classe_do_jogador(pdata))


def efeito_invocacao(skill_info: dict | None) -> dict:
    efeitos = (skill_info or {}).get("effects", {}) or {}
    efeito = efeitos.get("summon_skeletons") or {}
    return efeito if isinstance(efeito, dict) else {}


def novo_estado() -> dict:
    return {"esqueletos": 0, "escala": ESCALA_PADRAO}


def consumir_ectoplasma(users_collection, player_id) -> bool:
    """Gasta 1 Ectoplasma do banco de forma atômica. Devolve False se não houver."""
    from bson import ObjectId

    oid = ObjectId(str(player_id))
    for campo in ("inventory.ectoplasma.quantity", "inventory.ectoplasma.qtd", "inventory.ectoplasma"):
        resultado = users_collection.update_one(
            {"_id": oid, campo: {"$gte": 1}},
            {"$inc": {campo: -1}},
        )
        if resultado.modified_count:
            # Pilha vazia sai da mochila, como no combate do mapa.
            users_collection.update_one({"_id": oid, campo: {"$lte": 0}}, {"$unset": {"inventory.ectoplasma": ""}})
            return True
    return False


def contar_ectoplasma(users_collection, player_id) -> int | None:
    """Quantos Ectoplasmas restam, para o botão da habilidade. None se não der para ler."""
    try:
        from bson import ObjectId
        doc = users_collection.find_one({"_id": ObjectId(str(player_id))}, {"inventory.ectoplasma": 1}) or {}
        ecto = (doc.get("inventory") or {}).get("ectoplasma", 0)
        if isinstance(ecto, dict):
            ecto = ecto.get("quantity", ecto.get("qtd", 0))
        return max(0, int(ecto or 0))
    except Exception:
        return None


def invocar(estado: dict, efeito: dict, users_collection, player_id, pdata: dict | None = None) -> tuple[int, str]:
    """Tenta erguer esqueletos depois de um uso bem-sucedido da habilidade."""
    from modules.combat.necromante_habilidades import limite_legiao, regra_exercito
    maximo = limite_legiao(int(efeito.get("cap", 4) or 4), pdata)
    _, gratis = regra_exercito(pdata)
    por_conjuracao = max(1, int(efeito.get("per_cast", 1) or 1))
    estado["escala"] = float(efeito.get("attack_scale", ESCALA_PADRAO) or ESCALA_PADRAO)
    estado["maximo"] = maximo
    antes = int(estado.get("esqueletos", 0) or 0)
    if antes >= maximo:
        return 0, f"💀 Sua legião já atingiu o limite de {maximo} esqueletos."
    invocados = 0
    pagos = 0
    primeiro_gratis = False
    for _ in range(min(por_conjuracao, maximo - antes)):
        if gratis:
            invocados += 1
            continue
        # O primeiro esqueleto de cada luta não gasta Ectoplasma.
        if not estado.get("gratis_usado"):
            estado["gratis_usado"] = True
            primeiro_gratis = True
            invocados += 1
            continue
        if not consumir_ectoplasma(users_collection, player_id):
            break
        invocados += 1
        pagos += 1
    estado["ectoplasma"] = contar_ectoplasma(users_collection, player_id)
    if not invocados:
        estado["aviso"] = "sem_ecto"
        return 0, ("👻 Levantar Esqueletos não ergueu nenhum esqueleto: você está sem Ectoplasma. "
                   "O primeiro esqueleto de cada luta é grátis; os seguintes custam 1 Ectoplasma cada.")
    estado["esqueletos"] = antes + invocados
    if gratis:
        return invocados, f"💀 O Exército Eterno ergueu {invocados} esqueleto(s). Legião: {estado['esqueletos']}/{maximo}."
    if not pagos:
        return invocados, f"💀 O primeiro esqueleto da luta se ergueu sem gastar Ectoplasma. Legião: {estado['esqueletos']}/{maximo}."
    if primeiro_gratis:
        return invocados, (
            f"💀 Ergueu {invocados} esqueleto(s): o primeiro da luta é grátis e {pagos} gastou Ectoplasma. "
            f"Legião: {estado['esqueletos']}/{maximo}."
        )
    return invocados, (
        f"💀 Consumiu {pagos} Ectoplasma(s) e ergueu {invocados} esqueleto(s). "
        f"Legião: {estado['esqueletos']}/{maximo}."
    )


def dano_da_legiao(estado: dict, ataque_magico: int, hp_alvo: int) -> int:
    quantidade = max(0, min(LIMITE_ABSOLUTO, int(estado.get("esqueletos", 0) or 0)))
    if not quantidade or hp_alvo <= 0:
        return 0
    escala = float(estado.get("escala", ESCALA_PADRAO) or ESCALA_PADRAO)
    dano = max(1, int(int(ataque_magico or 0) * escala * quantidade))
    return min(dano, int(hp_alvo))
