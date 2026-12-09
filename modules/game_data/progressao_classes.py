"""Modificadores de atributo efetivos de cada classe ao longo das ascensões.

Regra: nenhuma ascensão pode deixar o herói mais fraco do que a classe
anterior. Para cada atributo, a classe nova usa o maior valor entre o seu
próprio modificador (classes.py) e o da classe anterior com um ganho mínimo:
+10% no atributo principal da linhagem e +3% nos outros. Classes sem
modificadores cadastrados herdam os da anterior com esse mesmo ganho.
"""
from __future__ import annotations

from modules.game_data.class_evolution import EVOLUTIONS
from modules.game_data.classes import CLASSES_DATA

ATRIBUTOS = ("hp", "max_mana", "attack", "defense", "initiative", "luck")

# Atributo que define cada linhagem; ele cresce mais a cada ascensão.
PRINCIPAL = {
    "guerreiro": "defense",
    "berserker": "attack",
    "cacador": "attack",
    "monge": "attack",
    "mago": "attack",
    "necromante": "attack",
    "bardo": "max_mana",
    "assassino": "attack",
    "samurai": "attack",
    "curandeiro": "max_mana",
}
GANHO_PRINCIPAL = 1.10
GANHO_OUTROS = 1.03


def _proprios(classe: str) -> dict:
    return dict((CLASSES_DATA.get(classe) or {}).get("stat_modifiers") or {})


def _montar() -> dict:
    efetivos: dict = {}
    for base, ascensoes in EVOLUTIONS.items():
        anterior = {k: float(v) for k, v in _proprios(base).items()}
        efetivos[base] = dict(anterior)
        principal = PRINCIPAL.get(base, "attack")
        for opcao in ascensoes:
            classe = str(opcao.get("to") or "").lower()
            if not classe:
                continue
            proprios = _proprios(classe)
            atual = {}
            for chave in ATRIBUTOS:
                if chave not in anterior:
                    if chave in proprios:
                        atual[chave] = float(proprios[chave])
                    continue
                ganho = GANHO_PRINCIPAL if chave == principal else GANHO_OUTROS
                piso = round(anterior[chave] * ganho, 3)
                atual[chave] = max(float(proprios.get(chave, 0.0)), piso)
            efetivos[classe] = atual
            anterior = atual
    return efetivos


_EFETIVOS = _montar()


def modificadores(classe: str) -> dict:
    """Modificadores usados no cálculo de atributos (nunca menores que a classe anterior)."""
    chave = (classe or "").lower()
    if chave in _EFETIVOS:
        return dict(_EFETIVOS[chave])
    return _proprios(chave)
