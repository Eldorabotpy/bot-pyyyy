# modules/game_data/monster_xp.py
"""XP que um monstro do mapa entrega, de acordo com o nível dele.

Curva aprovada pelo dono em 2026-12-06: ~12 lutas por nível no começo e
~160 no fim (do 1 ao 100, umas 8.400 lutas).
Nunca entrega menos do que o valor fixo que o monstro já dava, e monstros
cadastrados com XP 0 (provas de evolução, eventos) continuam dando 0.
Bônus de elite, corrupção, premium, runas e eventos continuam por cima.
"""
import math


def xp_por_nivel(nivel) -> int:
    """XP-base da curva para um monstro do nível informado."""
    try:
        m = max(1, int(nivel))
    except (TypeError, ValueError):
        m = 1
    return int(round((20 * m * m + 80) / (10 + 1.5 * m)))


def xp_do_monstro(xp_fixo, nivel, mult_recompensa: float = 1.0) -> int:
    """XP final de um monstro recém-nascido no mapa (antes de elite/corrupção)."""
    try:
        base = int(xp_fixo or 0)
    except (TypeError, ValueError):
        base = 0
    if base <= 0:
        return 0
    antigo = math.floor(base * float(mult_recompensa or 1.0))
    return max(antigo, xp_por_nivel(nivel))
