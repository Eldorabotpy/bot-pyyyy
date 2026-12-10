"""Drops de evolução e tomos escolhidos pela classe de quem recebe.

As tabelas de loot usam marcadores; na hora do sorteio o marcador vira o item
certo para o jogador:
- ESSENCIA: a essência que a linha de evolução da classe pede (níveis 25 a 60).
  Classes sem essência recebem o material que mais pedem.
- MATERIAL: 60% um material da própria classe, 40% qualquer material da lista
  (mantém o mercado com itens de outras classes).
- TOMO_PROPRIO: o tomo de uma habilidade que o jogador já aprendeu e ainda pode
  aprimorar.
"""
from __future__ import annotations

import random
from typing import Dict, Iterable, List, Optional

CLASS_EVOLUTION_ESSENCE_MARKER = "essencia_evolucao_classe"
CLASS_EVOLUTION_MATERIAL_MARKER = "material_evolucao_classe"
OWN_SKILL_TOME_MARKER = "tomo_habilidade_propria"

# Só as evoluções que já têm de onde tirar material no jogo (níveis 25 a 60).
NIVEL_MAXIMO_EVOLUCAO_COBERTA = 60
CHANCE_MATERIAL_DA_CLASSE = 0.6


def _classe_do_jogador(player: Optional[dict]) -> str:
    if not isinstance(player, dict):
        return ""
    return str(player.get("class") or player.get("class_key") or player.get("classe") or "").strip().lower()


def classe_base(player: Optional[dict]) -> str:
    """Classe de origem: Ceifador de Almas conta como Necromante."""
    from modules.game_data.class_evolution import EVOLUTIONS, get_class_ancestry

    atual = _classe_do_jogador(player)
    if not atual:
        return ""
    for nome in reversed(get_class_ancestry(atual)):
        if nome in EVOLUTIONS:
            return nome
    return atual if atual in EVOLUTIONS else ""


def necessidades_da_classe(base: str) -> Dict[str, int]:
    """Quantidade de cada material que a linha da classe pede até o nível coberto."""
    from modules.game_data.class_evolution import EVOLUTIONS

    total: Dict[str, int] = {}
    for opcao in EVOLUTIONS.get(base, []) or []:
        if int(opcao.get("min_level") or 0) > NIVEL_MAXIMO_EVOLUCAO_COBERTA:
            continue
        for no in opcao.get("ascension_path") or []:
            for item_id, qtd in (no.get("cost") or {}).items():
                if item_id == "gold":
                    continue
                total[item_id] = total.get(item_id, 0) + int(qtd or 0)
    return total


def _sortear_por_peso(pesos: Dict[str, int], rng) -> Optional[str]:
    itens = sorted((k, v) for k, v in pesos.items() if v > 0)
    if not itens:
        return None
    soma = sum(v for _, v in itens)
    alvo = rng.random() * soma
    acumulado = 0
    for item_id, peso in itens:
        acumulado += peso
        if alvo < acumulado:
            return item_id
    return itens[-1][0]


def resolver_essencia_da_classe(player: Optional[dict], rng=random) -> Optional[str]:
    from modules.game_data.items_evolution import EVOLUTION_ITEMS_DATA

    precisa = necessidades_da_classe(classe_base(player))
    essencias = {
        item_id: qtd for item_id, qtd in precisa.items()
        if (EVOLUTION_ITEMS_DATA.get(item_id) or {}).get("type") == "essencia"
    }
    if essencias:
        return _sortear_por_peso(essencias, rng)
    # Bardo e Samurai não usam essência: recebem o material de que mais precisam.
    outros = {k: v for k, v in precisa.items() if not k.startswith("emblema_")}
    if not outros:
        return None
    maior = max(outros.values())
    return _sortear_por_peso({k: v for k, v in outros.items() if v == maior}, rng)


def resolver_material_da_classe(player: Optional[dict], pool: Iterable[str], rng=random) -> Optional[str]:
    lista = sorted(set(pool or []))
    if not lista:
        return None
    if rng.random() < CHANCE_MATERIAL_DA_CLASSE:
        precisa = necessidades_da_classe(classe_base(player))
        da_classe = {k: v for k, v in precisa.items() if k in lista}
        escolhido = _sortear_por_peso(da_classe, rng)
        if escolhido:
            return escolhido
    return lista[int(rng.random() * len(lista)) % len(lista)]


def habilidades_aprimoraveis(player: Optional[dict]) -> List[str]:
    """Habilidades aprendidas que o Perfil deixa aprimorar agora (ignora custo)."""
    if not isinstance(player, dict):
        return []
    from modules.class_evolution_service import SKILL_UPGRADE_MAX_LEVEL, get_skill_upgrade_quote

    ids = set()
    for campo in ("skills", "skills_desbloqueadas"):
        colecao = player.get(campo)
        if isinstance(colecao, dict):
            ids.update(str(k) for k in colecao.keys())
        elif isinstance(colecao, list):
            for item in colecao:
                ids.add(str(item.get("skill_id") or item.get("id") or "") if isinstance(item, dict) else str(item))
    saida = []
    for skill_id in sorted(i for i in ids if i):
        try:
            cotacao = get_skill_upgrade_quote(player, skill_id)
        except Exception:
            continue
        if cotacao.get("eligible") and int(cotacao.get("current_level") or 1) < SKILL_UPGRADE_MAX_LEVEL:
            saida.append(skill_id)
    return saida


def resolver_tomo_proprio(player: Optional[dict], rng=random) -> Optional[str]:
    from modules.game_data.items import ITEMS_DATA

    opcoes = [f"tomo_{s}" for s in habilidades_aprimoraveis(player) if f"tomo_{s}" in ITEMS_DATA]
    if not opcoes:
        return None
    return opcoes[int(rng.random() * len(opcoes)) % len(opcoes)]


def resolver_marcador(item_id: str, player: Optional[dict], pool: Iterable[str] = (), rng=random) -> Optional[str]:
    """Troca um marcador pelo item do jogador. Item comum volta como veio."""
    if item_id == CLASS_EVOLUTION_ESSENCE_MARKER:
        return resolver_essencia_da_classe(player, rng)
    if item_id == CLASS_EVOLUTION_MATERIAL_MARKER:
        return resolver_material_da_classe(player, pool, rng)
    if item_id == OWN_SKILL_TOME_MARKER:
        return resolver_tomo_proprio(player, rng)
    return item_id
