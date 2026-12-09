"""Legião do Necromante fora do combate do mapa.

As regras são as mesmas do combate do mapa (modules/player/stats.py):
cada uso de "Levantar Esqueletos" gasta 1 Ectoplasma e ergue 1 esqueleto,
até o limite da raridade da habilidade (no máximo 8); a cada ação do
Necromante a legião causa 18% do Ataque Mágico por esqueleto. A legião
é permanente: veja "Legião permanente" no fim do arquivo.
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


# ---------------------------------------------------------------------------
# Legião permanente
#
# Cada esqueleto tem vida própria (25% da vida máxima do Necromante quando
# foi erguido) e fica salvo no personagem, em "legiao_necro". A legião não
# some no fim da luta: um esqueleto só vai embora quando a vida dele chega
# a zero. Em combate, o esqueleto da frente apara metade de cada golpe do
# inimigo; o que passar da vida dele vai para o herói. Na derrota do
# Necromante, metade dos esqueletos (arredondada para baixo) se desfaz.
# Fora da luta, 1 Ectoplasma devolve a vida cheia a um esqueleto ferido.
# ---------------------------------------------------------------------------
CAMPO_LEGIAO = "legiao_necro"
FRACAO_VIDA_ESQUELETO = 0.25


def vida_de_esqueleto(max_hp_heroi) -> int:
    try:
        return max(1, int(round(float(max_hp_heroi or 0) * FRACAO_VIDA_ESQUELETO)))
    except (TypeError, ValueError):
        return 1


def lista_persistente(pdata: dict | None) -> list[dict]:
    """Esqueletos vivos guardados no personagem, já limpos."""
    bruto = (pdata or {}).get(CAMPO_LEGIAO)
    if isinstance(bruto, dict):
        bruto = bruto.get("esqueletos")
    lista = []
    for e in bruto if isinstance(bruto, list) else []:
        if not isinstance(e, dict):
            continue
        try:
            maximo = max(1, int(e.get("max", 1) or 1))
            hp = max(0, min(maximo, int(e.get("hp", maximo) or 0)))
        except (TypeError, ValueError):
            continue
        if hp > 0:
            lista.append({"hp": hp, "max": maximo})
    return lista[:LIMITE_ABSOLUTO]


def sincronizar(lista: list[dict], quantidade: int, max_hp_heroi) -> list[dict]:
    """Ajusta a lista ao número de esqueletos da luta: novos entram com vida
    cheia no fim da fila; os que saem (explosão) saem do fim."""
    quantidade = max(0, min(LIMITE_ABSOLUTO, int(quantidade or 0)))
    lista = list(lista or [])[:quantidade]
    vida = vida_de_esqueleto(max_hp_heroi)
    while len(lista) < quantidade:
        lista.append({"hp": vida, "max": vida})
    return lista


def aparar_golpe(lista: list[dict], dano: int) -> tuple[int, int, bool, int]:
    """O esqueleto da frente apara metade do golpe.
    Devolve (dano no herói, dano aparado, se o esqueleto caiu, vida que sobrou nele)."""
    dano = max(0, int(dano or 0))
    if not lista or dano <= 0:
        return dano, 0, False, 0
    frente = lista[0]
    metade = (dano + 1) // 2
    aparado = min(metade, int(frente.get("hp", 0) or 0))
    frente["hp"] = int(frente.get("hp", 0) or 0) - aparado
    caiu = frente["hp"] <= 0
    restante = max(0, frente["hp"])
    if caiu:
        lista.pop(0)
    return dano - aparado, aparado, caiu, restante


def perder_metade(lista: list[dict]) -> int:
    """Derrota do Necromante: metade da legião se desfaz (a favor do jogador)."""
    perdidos = len(lista or []) // 2
    for _ in range(perdidos):
        lista.pop()
    return perdidos


def restaurar_um(lista: list[dict]) -> int | None:
    """Devolve a vida cheia ao esqueleto mais ferido. Índice dele, ou None."""
    feridos = [(e["hp"] / e["max"], i) for i, e in enumerate(lista or []) if e["hp"] < e["max"]]
    if not feridos:
        return None
    _, i = min(feridos)
    lista[i]["hp"] = lista[i]["max"]
    return i


def resumo(lista: list[dict]) -> list[dict]:
    return [{"hp": int(e["hp"]), "max": int(e["max"])} for e in (lista or [])]


def salvar_lista(users_collection, player_id, lista: list[dict]) -> None:
    from bson import ObjectId
    users_collection.update_one({"_id": ObjectId(str(player_id))}, {"$set": {CAMPO_LEGIAO: resumo(lista)}})
    try:
        from modules.player import core
        chave = core._get_cache_key(str(player_id))
        core._player_cache.pop(chave, None)
        core._player_cache_time.pop(chave, None)
    except Exception:
        pass


def estado_raid(raid: dict, jogador_id, pdata: dict | None) -> dict:
    """Estado da legião numa raid, começando com a legião salva do herói."""
    legioes = raid.setdefault("legioes", {})
    estado = legioes.get(jogador_id)
    if estado is None:
        lista = lista_persistente(pdata)
        estado = {"esqueletos": len(lista), "escala": ESCALA_PADRAO, "lista": lista}
        legioes[jogador_id] = estado
    estado.setdefault("lista", [])
    return estado
