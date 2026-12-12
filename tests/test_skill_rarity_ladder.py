import copy
import unittest

from bson import ObjectId

from modules.class_evolution_service import (
    apply_skill_upgrade_to_player_data,
    get_skill_upgrade_quote,
)
from modules.skill_progression import (
    proxima_raridade,
    registrar_uso_habilidade,
    tentativas_para_proximo_nivel,
    teto_nivel_da_raridade,
)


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
        self.assertEqual(teto_nivel_da_raridade("lendaria"), 9)
        self.assertEqual(teto_nivel_da_raridade("mitica"), 10)

    def test_proximo_degrau_e_topo(self):
        self.assertEqual(proxima_raridade("comum"), "incomum")
        self.assertEqual(proxima_raridade("epica"), "lendaria")
        self.assertEqual(proxima_raridade("lendaria"), "mitica")
        self.assertIsNone(proxima_raridade("mitica"))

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

    def test_lendaria_no_teto_sobe_para_mitica(self):
        pdata = _jogador(9, rarity="lendaria")
        quote = get_skill_upgrade_quote(pdata, SKILL_ID)
        self.assertEqual(quote["rarity_up"], "mitica")
        ok, _msg, skill = apply_skill_upgrade_to_player_data(pdata, SKILL_ID)
        self.assertTrue(ok)
        self.assertEqual(skill["rarity"], "mitica")
        self.assertEqual(skill["level"], 9)

    def test_mitica_no_nivel_10_nao_aprimora(self):
        pdata = _jogador(10, rarity="mitica")
        quote = get_skill_upgrade_quote(pdata, SKILL_ID)
        self.assertFalse(quote["can_upgrade"])
        ok, _msg, _skill = apply_skill_upgrade_to_player_data(pdata, SKILL_ID)
        self.assertFalse(ok)

    def test_efeitos_da_mitica_vem_da_lendaria(self):
        from modules.skill_progression import chave_efeitos_raridade
        self.assertEqual(chave_efeitos_raridade("mitica"), "lendaria")
        self.assertEqual(chave_efeitos_raridade("rara"), "rara")


class GanhoPorUsoTest(unittest.TestCase):
    def test_limite_cresce_por_nivel(self):
        self.assertEqual(tentativas_para_proximo_nivel(1), 50)
        self.assertEqual(tentativas_para_proximo_nivel(2), 80)
        self.assertEqual(tentativas_para_proximo_nivel(3), 128)

    def test_uso_soma_e_sobe_no_limite(self):
        pdata = _jogador(1)
        for _ in range(49):
            self.assertFalse(registrar_uso_habilidade(pdata, SKILL_ID))
        self.assertTrue(registrar_uso_habilidade(pdata, SKILL_ID))
        self.assertEqual(pdata["skills"][SKILL_ID]["level"], 2)
        self.assertEqual(pdata["skills"][SKILL_ID]["progress"], 0)
        self.assertEqual(pdata["skills_desbloqueadas"][SKILL_ID]["level"], 2)

    def test_uso_para_no_teto_da_raridade(self):
        pdata = _jogador(5)
        self.assertFalse(registrar_uso_habilidade(pdata, SKILL_ID))
        self.assertEqual(pdata["skills"][SKILL_ID]["level"], 5)
        self.assertEqual(pdata["skills"][SKILL_ID].get("progress", 0), 0)

    def test_skill_ausente_nao_quebra(self):
        pdata = _jogador(1)
        self.assertFalse(registrar_uso_habilidade(pdata, "nao_existe"))


if __name__ == "__main__":
    unittest.main()
