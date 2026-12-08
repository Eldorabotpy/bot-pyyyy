"""Ritual tardio do Necromante (q8): o que a troca de classe leva embora.

Quem já tem outra classe e conclui "O Eco das Catacumbas" pode virar
Necromante. A troca leva junto o que só servia para a classe antiga:
habilidades da classe e da evolução, a própria evolução e os equipamentos
exclusivos (que voltam para a mochila). Tudo é mostrado antes, na prévia,
e guardado em "ritual_classe_anterior" para consulta.
"""

from __future__ import annotations

from datetime import datetime, timezone

CLASSE_DESTINO = "necromante"
CAMPOS_HABILIDADES = ("skills", "skills_desbloqueadas", "database_skills")


def classe_do_jogador(player: dict) -> str:
    return str(player.get("class_key") or player.get("class") or player.get("classe") or "aventureiro").strip().lower()


def _habilidade_some(skill_id: str) -> bool:
    from modules.game_data.skills import SKILL_DATA
    from modules.skill_progression import skill_is_available_to_class

    dados = SKILL_DATA.get(str(skill_id)) or {}
    if not dados:
        return False  # habilidade desconhecida: não mexe
    return not skill_is_available_to_class(CLASSE_DESTINO, str(skill_id), dados.get("allowed_classes") or [])


def _nome_habilidade(skill_id: str) -> str:
    from modules.game_data.skills import SKILL_DATA

    nome = (SKILL_DATA.get(str(skill_id)) or {}).get("display_name") or str(skill_id).replace("_", " ").title()
    # Alguns nomes usam letras decoradas em negrito; o aviso mostra o texto simples.
    import unicodedata
    return unicodedata.normalize("NFKC", nome)


def _evolucao_atual(classe: str) -> dict | None:
    from modules.game_data.class_evolution import EVOLUTIONS

    for base, caminho in (EVOLUTIONS or {}).items():
        for opcao in caminho or []:
            if str(opcao.get("to") or "").strip().lower() == classe:
                return {
                    "classe": classe,
                    "nome": opcao.get("display_name") or classe.title(),
                    "base": base,
                    "tier": opcao.get("tier_num"),
                }
    return None


def _nome_classe(classe: str) -> str:
    from modules.game_data.classes import CLASSES_DATA

    return (CLASSES_DATA.get(classe) or {}).get("display_name") or classe.replace("_", " ").title()


def _equipamentos_sem_uso(player: dict) -> list[dict]:
    from modules.game_data.items import ITEMS_DATA

    inventario = player.get("inventory") if isinstance(player.get("inventory"), dict) else {}
    equipamento = player.get("equipment") if isinstance(player.get("equipment"), dict) else {}
    perdidos = []
    for slot, uid in equipamento.items():
        if not uid:
            continue
        item = inventario.get(uid) if isinstance(inventario.get(uid), dict) else {}
        base_id = item.get("base_id") or uid
        info = ITEMS_DATA.get(base_id) or {}
        req = item.get("required_class") or info.get("required_class") or item.get("class_req") or info.get("class_req")
        if not req:
            continue
        permitidas = [str(x).lower() for x in (req if isinstance(req, (list, tuple, set)) else [req])]
        if "any" in permitidas or CLASSE_DESTINO in permitidas:
            continue
        nome = item.get("display_name") or info.get("display_name") or base_id
        perdidos.append({"slot": slot, "uid": uid, "nome": str(nome)})
    return perdidos


def previa(player: dict) -> dict:
    """O que a pessoa perde ao trocar a classe atual pelo Necromante."""
    classe = classe_do_jogador(player)
    ids = set()
    for campo in CAMPOS_HABILIDADES:
        habilidades = player.get(campo)
        if isinstance(habilidades, dict):
            ids.update(sid for sid in habilidades if _habilidade_some(sid))
    evolucao = _evolucao_atual(classe)
    return {
        "classe_atual": classe,
        "nome_classe": evolucao["nome"] if evolucao else _nome_classe(classe),
        "evolucao": evolucao,
        "habilidades": sorted(({"id": sid, "nome": _nome_habilidade(sid)} for sid in ids), key=lambda h: h["nome"]),
        "equipamentos": _equipamentos_sem_uso(player),
    }


def campos_do_ritual(player: dict, agora: datetime | None = None) -> dict:
    """Campos a gravar junto com a troca de classe (sem a habilidade nova)."""
    resumo = previa(player)
    perdidas = {h["id"] for h in resumo["habilidades"]}
    campos: dict = {}

    for campo in CAMPOS_HABILIDADES:
        habilidades = player.get(campo)
        if isinstance(habilidades, dict):
            campos[campo] = {sid: dados for sid, dados in habilidades.items() if sid not in perdidas}

    equipadas = player.get("equipped_skills")
    if isinstance(equipadas, dict):
        campos["equipped_skills"] = {k: v for k, v in equipadas.items() if v not in perdidas}
    elif isinstance(equipadas, list):
        campos["equipped_skills"] = [v for v in equipadas if v not in perdidas]

    equipamento = player.get("equipment") if isinstance(player.get("equipment"), dict) else None
    if equipamento is not None:
        sem_uso = {e["slot"] for e in resumo["equipamentos"]}
        campos["equipment"] = {slot: uid for slot, uid in equipamento.items() if slot not in sem_uso}

    # A evolução pertence à classe antiga.
    campos["evolution_progress"] = {}
    campos["evolution_trial"] = None

    campos["ritual_classe_anterior"] = {
        "classe": resumo["classe_atual"],
        "nome_classe": resumo["nome_classe"],
        "evolucao": resumo["evolucao"],
        "habilidades": {
            campo: {sid: dados for sid, dados in (player.get(campo) or {}).items() if sid in perdidas}
            for campo in CAMPOS_HABILIDADES if isinstance(player.get(campo), dict)
        },
        "equipped_skills": equipadas,
        "equipamentos_removidos": resumo["equipamentos"],
        "data": (agora or datetime.now(timezone.utc)).isoformat(),
    }
    return campos


def equipar_habilidade_inicial(equipadas, skill_id: str):
    """Coloca a habilidade do Necromante no primeiro espaço livre."""
    if isinstance(equipadas, list):
        return equipadas if skill_id in equipadas else equipadas + [skill_id]
    equipadas = dict(equipadas or {}) if isinstance(equipadas, dict) else {}
    if skill_id in equipadas.values():
        return equipadas
    numero = 1
    while f"slot_{numero}" in equipadas:
        numero += 1
    equipadas[f"slot_{numero}"] = skill_id
    return equipadas
