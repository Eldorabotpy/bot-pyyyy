"""Habilidades de classe do Necromante no combate do mapa.

Explosão de Cadáver detona esqueletos da legião para aumentar o dano;
Maldição da Decadência enfraquece o monstro; Armadura de Ossos cria um
escudo que cresce com a legião. Pacto Sombrio é passiva e usa as chaves
comuns (stat_add_mult e lifesteal_flat), sem código próprio.

O estado fica em player["necromante_combate"] (o mesmo da legião), vale
para uma luta só e some quando ela acaba. A duração conta turnos do
jogador: o turno em que a habilidade é usada não gasta duração, e cada
turno seguinte gasta 1 depois do contra-ataque do monstro.
"""

from __future__ import annotations

LIMITE_ESQUELETOS = 10  # 8 normalmente; o Exército Eterno libera +2.
LIMITE_LEGIAO_NORMAL = 8


# ---------------------------------------------------------------------------
# Linhagem e passivas das evoluções
# ---------------------------------------------------------------------------

def eh_linha_necromante(classe: str | None) -> bool:
    """Necromante ou uma das suas evoluções (Ceifador de Almas, Lich...)."""
    classe = str(classe or "").strip().lower()
    if classe == "necromante":
        return True
    try:
        from modules.game_data.class_evolution import get_class_ancestry
        return "necromante" in get_class_ancestry(classe)
    except Exception:
        return False


def efeito_passivo(pdata: dict | None, chave: str):
    """Valor de um efeito de passiva aprendida, na raridade do jogador."""
    from modules.game_data.skills import SKILL_DATA
    skills = (pdata or {}).get("skills") or {}
    if not isinstance(skills, dict):
        return None
    for skill_id, info in skills.items():
        dados = SKILL_DATA.get(skill_id) or {}
        if dados.get("type") != "passive":
            continue
        raridade = (info or {}).get("rarity", "comum") if isinstance(info, dict) else "comum"
        from modules.skill_progression import chave_efeitos_raridade
        efeitos = ((dados.get("rarity_effects") or {}).get(chave_efeitos_raridade(raridade)) or {}).get("effects") or {}
        if chave in efeitos:
            return efeitos[chave]
    return None


def regra_exercito(pdata: dict | None) -> tuple[int, bool]:
    """(esqueletos a mais no limite, invocação sem Ectoplasma)."""
    cfg = efeito_passivo(pdata, "necro_exercito") or {}
    if not isinstance(cfg, dict):
        return 0, False
    return max(0, int(cfg.get("cap_bonus", 0) or 0)), bool(cfg.get("free"))


def limite_legiao(cap_habilidade: int, pdata: dict | None) -> int:
    bonus, _ = regra_exercito(pdata)
    base = max(1, min(LIMITE_LEGIAO_NORMAL, int(cap_habilidade or 4)))
    return min(LIMITE_ESQUELETOS, base + bonus)


def efeitos_da_skill(skill_data: dict | None) -> dict:
    efeitos = (skill_data or {}).get("effects", {}) or {}
    return efeitos if isinstance(efeitos, dict) else {}


def eh_habilidade_de_efeito(skill_data: dict | None) -> bool:
    """Maldição e Armadura: gastam o turno sem causar dano direto."""
    efeitos = efeitos_da_skill(skill_data)
    return bool(efeitos.get("necro_maldicao") or efeitos.get("necro_armadura") or efeitos.get("necro_praga"))


# ---------------------------------------------------------------------------
# Explosão de Cadáver
# ---------------------------------------------------------------------------

def preparar_explosao(skill_data: dict | None, estado: dict) -> tuple[int, float]:
    """Quantos esqueletos detonar e o bônus multiplicativo de dano.

    O dano da habilidade é base + por_esqueleto x detonados. O motor aplica
    damage_mult_add como (1 + bônus), então o bônus é proporcional à base.
    """
    efeitos = efeitos_da_skill(skill_data)
    explosao = efeitos.get("corpse_explosion") or {}
    if not isinstance(explosao, dict) or not explosao:
        return 0, 0.0
    vivos = max(0, min(LIMITE_ESQUELETOS, int((estado or {}).get("esqueletos", 0) or 0)))
    detonados = min(vivos, max(0, int(explosao.get("max", 0) or 0)))
    base = float(efeitos.get("damage_multiplier", 1.0) or 1.0)
    por_esqueleto = float(explosao.get("per_skeleton", 0.3) or 0.0)
    if detonados <= 0 or base <= 0:
        return detonados, 0.0
    return detonados, (por_esqueleto * detonados) / base


def detonar(estado: dict, detonados: int) -> int:
    restantes = max(0, int(estado.get("esqueletos", 0) or 0) - max(0, int(detonados)))
    estado["esqueletos"] = restantes
    return restantes


# ---------------------------------------------------------------------------
# Maldição da Decadência
# ---------------------------------------------------------------------------

def aplicar_maldicao(skill_data: dict | None, estado: dict, sala_grupo: dict | None = None, user_id=None) -> str:
    cfg = efeitos_da_skill(skill_data).get("necro_maldicao") or {}
    defesa = float(cfg.get("defense", 0) or 0)
    cura = float(cfg.get("healing", 0) or 0)
    ataque = float(cfg.get("attack", 0) or 0)
    turnos = max(1, int(cfg.get("turns", 3) or 3))
    estado["maldicao"] = {"defesa": defesa, "cura": cura, "ataque": ataque, "turnos": turnos, "novo": True}
    # Em grupo o monstro é um só: a maldição vale para os golpes de todos,
    # e a duração conta os turnos de quem a lançou.
    if sala_grupo is not None:
        sala_grupo["maldicao_necro"] = {**estado["maldicao"], "dono": str(user_id)}
    partes = [f"Defesa -{round(defesa * 100)}%", f"cura recebida -{round(cura * 100)}%"]
    if ataque:
        partes.append(f"Ataque -{round(ataque * 100)}%")
    return f"☠️ Maldição da Decadência: {', '.join(partes)} por {turnos} turnos."


def _maldicao_ativa(estado: dict | None, sala_grupo: dict | None) -> dict:
    maldicao = (estado or {}).get("maldicao") or {}
    if maldicao:
        return maldicao
    da_sala = (sala_grupo or {}).get("maldicao_necro") or {}
    if da_sala and int(da_sala.get("turnos", 0) or 0) > 0:
        return da_sala
    return {}


def mob_amaldicoado(mob_stats: dict, estado: dict | None, sala_grupo: dict | None = None) -> dict:
    """Cópia dos atributos do monstro com a defesa reduzida pela maldição."""
    maldicao = _maldicao_ativa(estado, sala_grupo)
    if not maldicao:
        return mob_stats
    copia = dict(mob_stats)
    copia["defense"] = int(int(copia.get("defense", 0) or 0) * (1.0 - float(maldicao.get("defesa", 0) or 0)))
    return copia


def atacante_amaldicoado(mob_stats: dict, estado: dict | None, sala_grupo: dict | None = None) -> dict:
    """Cópia do monstro atacante com o ataque reduzido (só na lendária)."""
    maldicao = _maldicao_ativa(estado, sala_grupo)
    reducao = float(maldicao.get("ataque", 0) or 0)
    if not reducao:
        return mob_stats
    copia = dict(mob_stats)
    copia["attack"] = int(int(copia.get("attack", 0) or 0) * (1.0 - reducao))
    return copia


# ---------------------------------------------------------------------------
# Armadura de Ossos
# ---------------------------------------------------------------------------

def valor_armadura(skill_data: dict | None, esqueletos: int, max_hp: int) -> tuple[int, dict]:
    cfg = efeitos_da_skill(skill_data).get("necro_armadura") or {}
    base = float(cfg.get("base", 0.15) or 0)
    por_esqueleto = float(cfg.get("per_skeleton", 0.03) or 0)
    vivos = max(0, min(LIMITE_ESQUELETOS, int(esqueletos or 0)))
    valor = max(1, int(int(max_hp or 0) * (base + por_esqueleto * vivos)))
    return valor, cfg


def aplicar_armadura(skill_data: dict | None, estado: dict, max_hp: int, sala_grupo: dict | None, user_id) -> str:
    valor, cfg = valor_armadura(skill_data, estado.get("esqueletos", 0), max_hp)
    turnos = max(1, int(cfg.get("turns", 2) or 2))
    estado["escudo"] = {"valor": valor, "turnos": turnos, "novo": True}
    texto = f"🦴 Armadura de Ossos: escudo de {valor} HP por {turnos} turnos."
    fracao_grupo = float(cfg.get("party_share", 0) or 0)
    if fracao_grupo > 0 and sala_grupo and isinstance(sala_grupo.get("herois"), dict):
        protegidos = 0
        for hid, heroi in sala_grupo["herois"].items():
            if str(hid) == str(user_id) or not isinstance(heroi, dict):
                continue
            if int(heroi.get("current_hp", heroi.get("hp", 0)) or 0) <= 0:
                continue
            heroi["escudo_ossos"] = {"valor": max(1, int(valor * fracao_grupo)), "turnos": turnos, "novo": True}
            protegidos += 1
        if protegidos:
            texto += f" Aliados recebem {max(1, int(valor * fracao_grupo))} de escudo."
    return texto


def _escudo_do_heroi(estado: dict | None, sala_grupo: dict | None, user_id) -> dict | None:
    escudo = (estado or {}).get("escudo")
    if escudo and int(escudo.get("valor", 0) or 0) > 0:
        return escudo
    if sala_grupo and isinstance(sala_grupo.get("herois"), dict):
        heroi = sala_grupo["herois"].get(str(user_id))
        if isinstance(heroi, dict):
            escudo = heroi.get("escudo_ossos")
            if escudo and int(escudo.get("valor", 0) or 0) > 0:
                return escudo
    return None


def absorver_dano(dano: int, estado: dict | None, sala_grupo: dict | None, user_id) -> tuple[int, int]:
    """Desconta o dano do escudo de ossos. Devolve (dano que passa, absorvido)."""
    dano = max(0, int(dano or 0))
    escudo = _escudo_do_heroi(estado, sala_grupo, user_id)
    if not escudo or dano <= 0:
        return dano, 0
    valor = int(escudo.get("valor", 0) or 0)
    absorvido = min(valor, dano)
    escudo["valor"] = valor - absorvido
    return dano - absorvido, absorvido


# ---------------------------------------------------------------------------
# Evoluções: Praga Necrótica, Toque Vampírico, Filactéria e Colheita de Almas
# ---------------------------------------------------------------------------

def aplicar_praga(skill_data: dict | None, estado: dict) -> str:
    cfg = efeitos_da_skill(skill_data).get("necro_praga") or {}
    escala = float(cfg.get("scale", 0.12) or 0)
    turnos = max(1, int(cfg.get("turns", 4) or 4))
    estado["praga"] = {"escala": escala, "turnos": turnos}
    return f"🦠 Praga Necrótica: {round(escala * 100)}% do Ataque Mágico por turno, por {turnos} turnos."


def tique_praga(estado: dict | None, ataque_magico: int, hp_alvo: int) -> tuple[int, str]:
    """Dano da praga neste turno (o turno em que foi lançada também conta)."""
    praga = (estado or {}).get("praga")
    if not praga or hp_alvo <= 0:
        return 0, ""
    dano = min(int(hp_alvo), max(1, int(int(ataque_magico or 0) * float(praga.get("escala", 0) or 0))))
    praga["turnos"] = int(praga.get("turnos", 0) or 0) - 1
    restantes = praga["turnos"]
    if restantes <= 0:
        estado.pop("praga", None)
    texto = f"🦠 A praga corrói o inimigo: -{dano} HP" + (f" ({restantes} turno(s) restantes)." if restantes > 0 else " (a praga acabou).")
    return dano, texto


def cura_vampirica(skill_data: dict | None, dano_causado: int) -> int:
    fracao = float(efeitos_da_skill(skill_data).get("necro_vampirico", 0) or 0)
    if fracao <= 0 or dano_causado <= 0:
        return 0
    return max(1, int(dano_causado * fracao))


def tentar_filacteria(pdata: dict | None, estado: dict, max_hp: int) -> int:
    """HP de volta se a Filactéria ainda não foi usada nesta luta; 0 se não houver."""
    fracao = float(efeito_passivo(pdata, "necro_filacteria") or 0)
    if fracao <= 0 or estado.get("filacteria_usada"):
        return 0
    estado["filacteria_usada"] = True
    return max(1, int(int(max_hp or 0) * fracao))


def mana_da_colheita(pdata: dict | None, max_mp: int) -> int:
    fracao = float(efeito_passivo(pdata, "necro_colheita_mp") or 0)
    if fracao <= 0:
        return 0
    return max(1, int(int(max_mp or 0) * fracao))


def passar_turno(estado: dict | None, sala_grupo: dict | None, user_id) -> list[str]:
    """Gasta 1 turno dos efeitos (menos no turno em que foram usados)."""
    avisos = []
    if not estado:
        estado = {}
    for chave, nome in (("maldicao", "A Maldição da Decadência"), ("escudo", "A Armadura de Ossos")):
        efeito = estado.get(chave)
        if not efeito:
            continue
        if chave == "escudo" and int(efeito.get("valor", 0) or 0) <= 0:
            estado.pop(chave, None)
            avisos.append("🦴 A Armadura de Ossos se partiu.")
            continue
        if efeito.pop("novo", False):
            continue
        efeito["turnos"] = int(efeito.get("turnos", 0) or 0) - 1
        if efeito["turnos"] <= 0:
            estado.pop(chave, None)
            avisos.append(f"{'☠️' if chave == 'maldicao' else '🦴'} {nome} acabou.")
    maldicao_sala = (sala_grupo or {}).get("maldicao_necro")
    if maldicao_sala and str(maldicao_sala.get("dono")) == str(user_id):
        if not maldicao_sala.pop("novo", False):
            maldicao_sala["turnos"] = int(maldicao_sala.get("turnos", 0) or 0) - 1
            if maldicao_sala["turnos"] <= 0:
                sala_grupo.pop("maldicao_necro", None)
    if sala_grupo and isinstance(sala_grupo.get("herois"), dict):
        heroi = sala_grupo["herois"].get(str(user_id))
        escudo = heroi.get("escudo_ossos") if isinstance(heroi, dict) else None
        if escudo:
            if int(escudo.get("valor", 0) or 0) <= 0:
                heroi.pop("escudo_ossos", None)
            elif not escudo.pop("novo", False):
                escudo["turnos"] = int(escudo.get("turnos", 0) or 0) - 1
                if escudo["turnos"] <= 0:
                    heroi.pop("escudo_ossos", None)
    return avisos
