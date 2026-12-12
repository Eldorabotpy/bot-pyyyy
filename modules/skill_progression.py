"""Shared rules for class skills, tomes, and evolution unlocks."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone


Q6_INITIAL_SKILLS_BY_CLASS = {
    "guerreiro": "guerreiro_corte_perfurante",
    "mago": "mago_bola_de_fogo",
    "cacador": "cacador_flecha_precisa",
    "assassino": "assassino_ataque_furtivo",
    "monge": "monge_rajada_de_punhos",
    "samurai": "samurai_corte_iaijutsu",
    "berserker": "berserker_golpe_selvagem",
    "curandeiro": "curandeiro_chama_sagrada",
    "bardo": "bardo_nota_cortante",
    "necromante": "necromante_levantar_esqueletos",
}

Q6_INITIAL_SKILLS = frozenset(Q6_INITIAL_SKILLS_BY_CLASS.values())

SKILL_MAX_LEVEL = 10
SKILL_POWER_BONUS_PER_LEVEL = 0.04

# Escada de raridade: cada tomo sobe um degrau e o degrau define o nível máximo.
ESCADA_RARIDADE = ("comum", "incomum", "rara", "epica", "lendaria", "mitica")
TETO_NIVEL_POR_RARIDADE = {
    "comum": 5,
    "incomum": 6,
    "rara": 7,
    "epica": 8,
    "lendaria": 9,
    "mitica": 10,
}

# Mítica usa os efeitos da lendária até existirem efeitos próprios.
EFEITOS_DA_RARIDADE = {"mitica": "lendaria"}


def chave_efeitos_raridade(rarity) -> str:
    chave = str(rarity or "comum").lower()
    return EFEITOS_DA_RARIDADE.get(chave, chave)


def teto_nivel_da_raridade(rarity) -> int:
    chave = str(rarity or "comum").lower()
    return TETO_NIVEL_POR_RARIDADE.get(chave, TETO_NIVEL_POR_RARIDADE["comum"])


def proxima_raridade(rarity):
    """Próximo degrau da escada, ou None quando já está no topo."""
    chave = str(rarity or "comum").lower()
    if chave not in ESCADA_RARIDADE:
        chave = "comum"
    indice = ESCADA_RARIDADE.index(chave)
    if indice + 1 >= len(ESCADA_RARIDADE):
        return None
    return ESCADA_RARIDADE[indice + 1]


def get_skill_level_multiplier(level: int | float | None) -> float:
    """Ordinary skill ranks add 4% potency per rank above the first, capped at 10."""
    try:
        normalized_level = int(level or 1)
    except (TypeError, ValueError):
        normalized_level = 1
    normalized_level = max(1, min(SKILL_MAX_LEVEL, normalized_level))
    return 1.0 + (normalized_level - 1) * SKILL_POWER_BONUS_PER_LEVEL


def evolution_skill_targets() -> dict[str, str]:
    """Map each evolution-granted skill to the class that unlocks it."""
    from modules.game_data.class_evolution import EVOLUTIONS

    targets = {}
    for evolution_path in EVOLUTIONS.values():
        for option in evolution_path:
            target_class = str(option.get("to") or "").strip().lower()
            for skill_id in option.get("unlocks_skills", []) or []:
                if skill_id and target_class:
                    targets[str(skill_id)] = target_class
    return targets


def get_evolution_skill_target(skill_id: str) -> str | None:
    return evolution_skill_targets().get(str(skill_id or ""))


def is_evolution_skill(skill_id: str) -> bool:
    # The prefix is a fail-closed guard if a future evo skill is accidentally
    # omitted from the evolution tree's unlock list.
    return str(skill_id or "").startswith("evo_") or get_evolution_skill_target(skill_id) is not None


def is_q6_initial_skill(skill_id: str) -> bool:
    return str(skill_id or "") in Q6_INITIAL_SKILLS


def is_skill_tome_learnable(skill_id: str) -> bool:
    """Only ordinary class tomes teach skills; Q6 and evo skills have gates."""
    return bool(skill_id) and not is_evolution_skill(skill_id) and not is_q6_initial_skill(skill_id)


def skill_is_available_to_class(player_class: str, skill_id: str, allowed_classes=None) -> bool:
    """Check class ancestry and, for evo skills, the exact evolution tier."""
    from modules.game_data.class_evolution import can_player_use_skill, get_class_ancestry

    player_class = str(player_class or "").strip().lower()
    target_class = get_evolution_skill_target(skill_id)
    if is_evolution_skill(skill_id):
        if not target_class or target_class not in get_class_ancestry(player_class):
            return False

    if allowed_classes is None:
        from modules.game_data.skills import SKILL_DATA
        allowed_classes = (SKILL_DATA.get(skill_id) or {}).get("allowed_classes") or []
    return can_player_use_skill(player_class, allowed_classes)


def player_has_skill(player: dict, skill_id: str) -> bool:
    for field in ("skills", "skills_desbloqueadas"):
        skills = player.get(field)
        if isinstance(skills, dict) and skill_id in skills:
            return True
        if isinstance(skills, list) and any(
            (str(item.get("skill_id") or item.get("id") or "") if isinstance(item, dict) else str(item)) == skill_id
            for item in skills
        ):
            return True
    return False


# Ganho por uso: cada uso bem-sucedido soma 1 tentativa. O limite cresce
# 60% a cada nível, e a habilidade só sobe até o teto da raridade atual.
TENTATIVAS_BASE_PROXIMO_NIVEL = 50
FATOR_CRESCIMENTO_TENTATIVAS = 1.6


def tentativas_para_proximo_nivel(nivel) -> int:
    try:
        nivel_num = max(1, int(nivel or 1))
    except (TypeError, ValueError):
        nivel_num = 1
    return round(TENTATIVAS_BASE_PROXIMO_NIVEL * FATOR_CRESCIMENTO_TENTATIVAS ** (nivel_num - 1))


TENTATIVAS_DIARIAS_POR_HABILIDADE = 30
# Pacote treinador: 50 tentativas extras no dia, uma compra por dia.
PACOTE_TREINADOR_TENTATIVAS = 50
FUSO_DIA_TREINO = timezone(timedelta(hours=-3))


def dia_de_treino(agora=None) -> str:
    """Dia do teto diário, pelo horário de Brasília."""
    referencia = agora or datetime.now(FUSO_DIA_TREINO)
    return referencia.astimezone(FUSO_DIA_TREINO).date().isoformat()


def registrar_uso_habilidade(pdata: dict, skill_id: str, agora=None) -> bool:
    """Soma uma tentativa se a habilidade está em treino e ainda tem cota no dia.

    Devolve True quando a habilidade subiu de nível.
    """
    # Só a habilidade escolhida para treino recebe tentativas.
    if pdata.get("habilidade_em_treino") != skill_id:
        return False

    campos = ("skills", "skills_desbloqueadas", "database_skills")
    entrada = None
    for campo in campos:
        mapa = pdata.get(campo)
        if isinstance(mapa, dict) and isinstance(mapa.get(skill_id), dict):
            entrada = mapa[skill_id]
            break
    if entrada is None:
        return False

    nivel = max(1, int(entrada.get("level", 1) or 1))
    teto = teto_nivel_da_raridade(entrada.get("rarity", "comum"))
    if nivel >= teto:
        return False

    hoje = dia_de_treino(agora)
    usados = int(entrada.get("tentativas_hoje", 0) or 0)
    if entrada.get("dia_tentativas") != hoje:
        usados = 0
    if usados >= teto_diario_de_treino(pdata, hoje):
        return False

    progresso = int(entrada.get("progress", 0) or 0) + 1
    subiu = False
    if progresso >= tentativas_para_proximo_nivel(nivel):
        nivel += 1
        progresso = 0
        subiu = True

    atualizada = dict(entrada)
    atualizada["level"] = nivel
    atualizada["progress"] = progresso
    atualizada["tentativas_hoje"] = usados + 1
    atualizada["dia_tentativas"] = hoje
    for campo in campos:
        mapa = pdata.get(campo)
        if isinstance(mapa, dict) and isinstance(mapa.get(skill_id), dict):
            mapa = dict(mapa)
            mapa[skill_id] = dict(atualizada)
            pdata[campo] = mapa
    return subiu


def teto_diario_de_treino(pdata: dict, hoje: str) -> int:
    """Teto do dia: base mais 50 por pacote comprado hoje (pode comprar várias vezes)."""
    compras = pdata.get("pacotes_treino") or {}
    compras_hoje = int(compras.get(hoje, 0) or 0) if isinstance(compras, dict) else 0
    return TENTATIVAS_DIARIAS_POR_HABILIDADE + compras_hoje * PACOTE_TREINADOR_TENTATIVAS


def comprar_pacote_treinador(pdata: dict, agora=None) -> int:
    """Soma um pacote ao teto de hoje. Devolve o total de pacotes comprados no dia."""
    hoje = dia_de_treino(agora)
    compras = pdata.get("pacotes_treino")
    if not isinstance(compras, dict):
        compras = {}
    # Só guarda o dia atual: a cada dia novo a conta recomeça do zero.
    compras = {hoje: int(compras.get(hoje, 0) or 0) + 1}
    pdata["pacotes_treino"] = compras
    return compras[hoje]


def snapshot_treino(pdata: dict, agora=None):
    """Estado do treino antes do golpe. None quando não há habilidade em treino."""
    skill_id = pdata.get("habilidade_em_treino")
    if not skill_id:
        return None
    entrada = None
    for campo in ("skills", "skills_desbloqueadas", "database_skills"):
        mapa = pdata.get(campo)
        if isinstance(mapa, dict) and isinstance(mapa.get(skill_id), dict):
            entrada = mapa[skill_id]
            break
    if entrada is None:
        return None
    hoje = dia_de_treino(agora)
    usos = int(entrada.get("tentativas_hoje", 0) or 0) if entrada.get("dia_tentativas") == hoje else 0
    return {
        "habilidade": skill_id,
        "nivel": max(1, int(entrada.get("level", 1) or 1)),
        "usos_hoje": usos,
        "teto": teto_diario_de_treino(pdata, hoje),
    }


def resumo_treino(pdata: dict, antes, agora=None):
    """Resumo do treino depois do golpe, para o painel de vitória. None se não há treino."""
    if not antes:
        return None
    depois = snapshot_treino(pdata, agora)
    if not depois or depois["habilidade"] != antes["habilidade"]:
        return None
    nome = antes["habilidade"].replace("_", " ")
    try:
        from modules.game_data.skills import SKILL_DATA
        nome = (SKILL_DATA.get(antes["habilidade"]) or {}).get("display_name") or nome
    except Exception:
        pass
    return {
        "habilidade": antes["habilidade"],
        "nome": nome,
        "ganho": max(0, depois["usos_hoje"] - antes["usos_hoje"]),
        "usos_hoje": depois["usos_hoje"],
        "teto": depois["teto"],
        "nivel_antes": antes["nivel"],
        "nivel_depois": int(pdata_nivel(pdata, antes["habilidade"]) or antes["nivel"]),
    }


def pdata_nivel(pdata: dict, skill_id: str):
    for campo in ("skills", "skills_desbloqueadas", "database_skills"):
        mapa = pdata.get(campo)
        if isinstance(mapa, dict) and isinstance(mapa.get(skill_id), dict):
            return max(1, int(mapa[skill_id].get("level", 1) or 1))
    return None


def definir_habilidade_em_treino(pdata: dict, skill_id: str) -> bool:
    """Escolhe a habilidade que recebe tentativas. Não mexe no progresso das outras."""
    campos = ("skills", "skills_desbloqueadas")
    existe = any(
        isinstance(pdata.get(c), dict) and isinstance(pdata[c].get(skill_id), dict)
        for c in campos
    )
    if not existe:
        return False
    pdata["habilidade_em_treino"] = skill_id
    return True
