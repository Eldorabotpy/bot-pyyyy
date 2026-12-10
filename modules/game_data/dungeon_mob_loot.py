"""Loot das Catacumbas: chances percentuais por abate, não por participante."""

from .items_evolution import EVOLUTION_ITEMS_DATA
from modules.evolution_drops import (
    CLASS_EVOLUTION_ESSENCE_MARKER,
    CLASS_EVOLUTION_MATERIAL_MARKER,
    OWN_SKILL_TOME_MARKER,
)
from .runes_data import RUNES_DB


def _pool(group, item_ids, chance):
    ids = sorted(item_ids)
    return [
        {"item_id": item_id, "drop_chance": chance / len(ids), "loot_group": group}
        for item_id in ids
    ]


def catacumbas_loot(*, elite=False, boss=False):
    # Materiais básicos e emblemas, sem antecipar almas/divinos de tiers finais.
    evolution = [
        item_id for item_id, item in EVOLUTION_ITEMS_DATA.items()
        if item_id.startswith("emblema_") or item.get("type") == "material_especial"
    ]
    # Um sorteio de material: 60% da classe de quem matou, 40% de qualquer classe.
    loot = [{
        "item_id": CLASS_EVOLUTION_MATERIAL_MARKER,
        "drop_chance": 100 if boss else 20 if elite else 12,
        "loot_group": "evolucao",
        "pool": sorted(evolution),
    }]
    # Essência da classe de quem matou (o chefe dá duas).
    loot.append({
        "item_id": CLASS_EVOLUTION_ESSENCE_MARKER,
        "drop_chance": 100 if boss else 20 if elite else 10,
        "loot_group": "essencia",
    })
    if boss:
        loot.append({"item_id": CLASS_EVOLUTION_ESSENCE_MARKER, "drop_chance": 100, "loot_group": "essencia_2"})
        # Tomo de uma habilidade já aprendida que ainda pode ser aprimorada.
        loot.append({"item_id": OWN_SKILL_TOME_MARKER, "drop_chance": 25, "loot_group": "tomo"})
    loot.append({
        "item_id": "fragmento_runa_ancestral",
        "drop_chance": 100 if boss else 10 if elite else 5,
    })
    if boss:
        # Um único sorteio: exatamente uma runa, 90% Maior / 10% Ancestral.
        for tier, chance in ((2, 90), (3, 10)):
            loot.extend(_pool("runa", [rid for rid, rune in RUNES_DB.items()
                                       if rune["tier"] == tier], chance))
    else:
        loot.extend(_pool("runa", [rid for rid, rune in RUNES_DB.items()
                                   if rune["tier"] == 1], 5 if elite else 2))
    return loot
