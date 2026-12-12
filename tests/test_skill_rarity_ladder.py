import copy
import unittest
from datetime import datetime, timedelta, timezone

from bson import ObjectId

from modules.class_evolution_service import (
    apply_skill_upgrade_to_player_data,
    get_skill_upgrade_quote,
)
from modules.skill_progression import (
    PACOTE_TREINADOR_TENTATIVAS,
    TENTATIVAS_DIARIAS_POR_HABILIDADE,
    comprar_pacote_treinador,
    definir_habilidade_em_treino,
    proxima_raridade,
    registrar_uso_habilidade,
    resumo_treino,
    snapshot_treino,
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
    def _em_treino(self, level=1, rarity="comum"):
        pdata = _jogador(level, rarity=rarity)
        self.assertTrue(definir_habilidade_em_treino(pdata, SKILL_ID))
        return pdata

    def test_limite_cresce_por_nivel(self):
        self.assertEqual(tentativas_para_proximo_nivel(1), 50)
        self.assertEqual(tentativas_para_proximo_nivel(2), 80)
        self.assertEqual(tentativas_para_proximo_nivel(3), 128)

    def test_sem_treino_escolhido_nada_soma(self):
        pdata = _jogador(1)
        for _ in range(60):
            self.assertFalse(registrar_uso_habilidade(pdata, SKILL_ID))
        self.assertEqual(pdata["skills"][SKILL_ID].get("progress", 0), 0)

    def test_so_a_habilidade_em_treino_recebe(self):
        pdata = self._em_treino()
        pdata["skills"]["outra"] = {"unlocked": True, "level": 1, "rarity": "comum"}
        pdata["skills_desbloqueadas"]["outra"] = dict(pdata["skills"]["outra"])
        pdata["database_skills"]["outra"] = dict(pdata["skills"]["outra"])
        self.assertFalse(registrar_uso_habilidade(pdata, "outra"))
        self.assertEqual(pdata["skills"]["outra"].get("progress", 0), 0)
        self.assertEqual(pdata["skills_desbloqueadas"]["outra"].get("progress", 0), 0)

    def test_uso_soma_e_sobe_no_limite(self):
        pdata = self._em_treino(level=1)
        base = datetime(2026, 12, 12, 12, 0, tzinfo=timezone(timedelta(hours=-3)))
        for i in range(49):
            self.assertFalse(registrar_uso_habilidade(pdata, SKILL_ID, agora=base + timedelta(days=i // TENTATIVAS_DIARIAS_POR_HABILIDADE)))
        self.assertTrue(registrar_uso_habilidade(pdata, SKILL_ID, agora=base + timedelta(days=49 // TENTATIVAS_DIARIAS_POR_HABILIDADE)))
        self.assertEqual(pdata["skills"][SKILL_ID]["level"], 2)
        self.assertEqual(pdata["skills"][SKILL_ID]["progress"], 0)
        self.assertEqual(pdata["skills_desbloqueadas"][SKILL_ID]["level"], 2)

    def test_uso_para_no_teto_da_raridade(self):
        pdata = self._em_treino(level=5)
        self.assertFalse(registrar_uso_habilidade(pdata, SKILL_ID))
        self.assertEqual(pdata["skills"][SKILL_ID]["level"], 5)
        self.assertEqual(pdata["skills"][SKILL_ID].get("progress", 0), 0)

    def test_teto_diario_de_200_tentativas(self):
        pdata = self._em_treino(level=1)
        agora = datetime(2026, 12, 12, 12, 0, tzinfo=timezone(timedelta(hours=-3)))
        for _ in range(TENTATIVAS_DIARIAS_POR_HABILIDADE):
            registrar_uso_habilidade(pdata, SKILL_ID, agora=agora)
        self.assertEqual(pdata["skills"][SKILL_ID]["tentativas_hoje"], TENTATIVAS_DIARIAS_POR_HABILIDADE)
        progresso = pdata["skills"][SKILL_ID]["progress"]
        self.assertFalse(registrar_uso_habilidade(pdata, SKILL_ID, agora=agora))
        self.assertEqual(pdata["skills"][SKILL_ID]["progress"], progresso)

    def test_teto_zera_no_dia_seguinte(self):
        pdata = self._em_treino(level=1)
        dia1 = datetime(2026, 12, 12, 12, 0, tzinfo=timezone(timedelta(hours=-3)))
        dia2 = dia1 + timedelta(days=1)
        for _ in range(TENTATIVAS_DIARIAS_POR_HABILIDADE):
            registrar_uso_habilidade(pdata, SKILL_ID, agora=dia1)
        registrar_uso_habilidade(pdata, SKILL_ID, agora=dia2)
        self.assertEqual(pdata["skills"][SKILL_ID]["tentativas_hoje"], 1)

    def test_trocar_treino_mantem_progresso_da_outra(self):
        pdata = self._em_treino(level=1)
        for _ in range(10):
            registrar_uso_habilidade(pdata, SKILL_ID)
        self.assertEqual(pdata["skills"][SKILL_ID]["progress"], 10)
        pdata["skills"]["outra"] = {"unlocked": True, "level": 1, "rarity": "comum", "progress": 3}
        pdata["skills_desbloqueadas"]["outra"] = dict(pdata["skills"]["outra"])
        pdata["database_skills"]["outra"] = dict(pdata["skills"]["outra"])
        self.assertTrue(definir_habilidade_em_treino(pdata, "outra"))
        registrar_uso_habilidade(pdata, "outra")
        self.assertEqual(pdata["skills"]["outra"]["progress"], 4)
        self.assertEqual(pdata["skills"][SKILL_ID]["progress"], 10)

    def test_definir_treino_de_habilidade_inexistente_falha(self):
        pdata = _jogador(1)
        self.assertFalse(definir_habilidade_em_treino(pdata, "nao_existe"))
        self.assertNotIn("habilidade_em_treino", pdata)

    def test_pacote_soma_50_e_pode_repetir_no_dia(self):
        pdata = self._em_treino(level=1)
        hoje = datetime(2026, 12, 12, 12, 0, tzinfo=timezone(timedelta(hours=-3)))
        self.assertEqual(comprar_pacote_treinador(pdata, agora=hoje), 1)
        self.assertEqual(comprar_pacote_treinador(pdata, agora=hoje), 2)
        for _ in range(TENTATIVAS_DIARIAS_POR_HABILIDADE + 100):
            registrar_uso_habilidade(pdata, SKILL_ID, agora=hoje)
        self.assertEqual(pdata["skills"][SKILL_ID]["tentativas_hoje"], 130)

    def test_pacote_nao_soma_no_dia_seguinte(self):
        pdata = self._em_treino(level=1)
        dia1 = datetime(2026, 12, 12, 12, 0, tzinfo=timezone(timedelta(hours=-3)))
        comprar_pacote_treinador(pdata, agora=dia1)
        dia2 = dia1 + timedelta(days=1)
        for _ in range(TENTATIVAS_DIARIAS_POR_HABILIDADE + 5):
            registrar_uso_habilidade(pdata, SKILL_ID, agora=dia2)
        self.assertEqual(pdata["skills"][SKILL_ID]["tentativas_hoje"], TENTATIVAS_DIARIAS_POR_HABILIDADE)

    def test_skill_ausente_nao_quebra(self):
        pdata = _jogador(1)
        pdata["habilidade_em_treino"] = "nao_existe"
        self.assertFalse(registrar_uso_habilidade(pdata, "nao_existe"))

class ResumoTreinoTest(unittest.TestCase):
    def test_sem_treino_nao_mostra_nada(self):
        pdata = _jogador(1)
        self.assertIsNone(snapshot_treino(pdata))
        self.assertIsNone(resumo_treino(pdata, snapshot_treino(pdata)))

    def test_resumo_mostra_ganho_e_subida(self):
        pdata = _jogador(1)
        definir_habilidade_em_treino(pdata, SKILL_ID)
        hoje = datetime(2026, 12, 12, 12, 0, tzinfo=timezone(timedelta(hours=-3)))
        comprar_pacote_treinador(pdata, agora=hoje)
        comprar_pacote_treinador(pdata, agora=hoje)
        antes = snapshot_treino(pdata, agora=hoje)
        for _ in range(49):
            registrar_uso_habilidade(pdata, SKILL_ID, agora=hoje)
        self.assertTrue(registrar_uso_habilidade(pdata, SKILL_ID, agora=hoje))
        resumo = resumo_treino(pdata, antes, agora=hoje)
        self.assertEqual(resumo["ganho"], 50)
        self.assertEqual(resumo["nivel_antes"], 1)
        self.assertEqual(resumo["nivel_depois"], 2)
        self.assertEqual(resumo["usos_hoje"], 50)
        self.assertEqual(resumo["teto"], TENTATIVAS_DIARIAS_POR_HABILIDADE + 2 * PACOTE_TREINADOR_TENTATIVAS)


if __name__ == "__main__":
    unittest.main()
