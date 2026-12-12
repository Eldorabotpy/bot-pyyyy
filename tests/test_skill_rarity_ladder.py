import copy
import unittest

from bson import ObjectId

from modules.class_evolution_service import (
    apply_skill_upgrade_to_player_data,
    get_skill_upgrade_quote,
)
from modules.skill_progression import proxima_raridade, teto_nivel_da_raridade


SKILL_ID = "guerreiro_corte_perfurante"


def _jogador(level, rarity="comum"):
    skill = {"unlocked": True, "level": level, "rarity": rarity}
    return {
        "_id": ObjectId(),
        "class": "guerreiro",
        "gold": 10**7,
        "inventory": {
            f"tomo_{SKILL_ID}": {"quantity": 5},
            "pedra_de_aprimoramento": {"quantity": 50},
            "cristal_mana_bruto": {"quantity": 50},
            "essencia_purificadora": {"quantity": 50},
        },
        "skills": {SKILL_ID: copy.deepcopy(skill)},
        "skills_desbloqueadas": {SKILL_ID: copy.deepcopy(skill)},
        "database_skills": {SKILL_ID: copy.deepcopy(skill)},
    }


class EscadaDeRaridadeTest(unittest.TestCase):
    def test_tetos_por_degrau(self):
        self.assertEqual(teto_nivel_da_raridade("comum"), 5)
        self.assertEqual(teto_nivel_da_raridade("incomum"), 6)
        self.assertEqual(teto_nivel_da_raridade("rara"), 7)
        self.assertEqual(teto_nivel_da_raridade("epica"), 8)
        self.assertEqual(teto_nivel_da_raridade("lendaria"), 10)

    def test_proximo_degrau_e_topo(self):
        self.assertEqual(proxima_raridade("comum"), "incomum")
        self.assertEqual(proxima_raridade("epica"), "lendaria")
        self.assertIsNone(proxima_raridade("lendaria"))

    def test_raridade_desconhecida_cai_no_comum(self):
        self.assertEqual(teto_nivel_da_raridade("inexistente"), 5)


class AprimoramentoComEscadaTest(unittest.TestCase):
    def test_nivel_abaixo_do_teto_sobe_nivel_normal(self):
        quote = get_skill_upgrade_quote(_jogador(4), SKILL_ID)
        self.assertTrue(quote["can_upgrade"])
        self.assertEqual(quote["next_level"], 5)
        self.assertNotIn("rarity_up", quote)

    def test_no_teto_o_tomo_sobe_a_raridade_sem_subir_nivel(self):
        pdata = _jogador(5)
        quote = get_skill_upgrade_quote(pdata, SKILL_ID)
        self.assertEqual(quote["rarity_up"], "incomum")
        self.assertEqual(quote["next_level"], 5)
        self.assertEqual(quote["max_level"], 5)

        ok, _msg, skill = apply_skill_upgrade_to_player_data(pdata, SKILL_ID)
        self.assertTrue(ok)
        self.assertEqual(skill["rarity"], "incomum")
        self.assertEqual(skill["level"], 5)
        self.assertEqual(pdata["skills"][SKILL_ID]["rarity"], "incomum")

    def test_depois_da_raridade_nova_o_teto_sobe(self):
        pdata = _jogador(5, rarity="incomum")
        quote = get_skill_upgrade_quote(pdata, SKILL_ID)
        self.assertNotIn("rarity_up", quote)
        self.assertEqual(quote["next_level"], 6)
        self.assertEqual(quote["max_level"], 6)

    def test_lendaria_no_nivel_10_nao_aprimora(self):
        pdata = _jogador(10, rarity="lendaria")
        quote = get_skill_upgrade_quote(pdata, SKILL_ID)
        self.assertFalse(quote["can_upgrade"])
        ok, _msg, _skill = apply_skill_upgrade_to_player_data(pdata, SKILL_ID)
        self.assertFalse(ok)


if __name__ == "__main__":
    unittest.main()
