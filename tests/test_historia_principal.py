import unittest
from unittest import mock

from modules import missoes
from modules.game_data.map_spawns import MAP_SPAWNS
from modules.game_data.monsters import MONSTERS_DATA
from modules.missoes import QUESTS_DATA, obter_status_npc


def _resgatadas(*ids):
    return {quest_id: {"status": "resgatada"} for quest_id in ids}


ATE_Q7 = (
    "q1_varek_recruta", "q2_varek_defesas", "q3_varek_provacao",
    "q4_selene_classe", "q5_thorek_profissao", "q6_selene_grimorio",
    "q7_selene_guildas",
)


class HistoriaPrincipalTest(unittest.TestCase):
    def test_pre_requisitos_existem(self):
        for quest_id, dados in QUESTS_DATA.items():
            pre_req = dados.get("pre_req")
            if pre_req:
                self.assertIn(pre_req, QUESTS_DATA, quest_id)

    def test_alvos_de_abate_existem_na_regiao_e_no_mapa(self):
        for quest_id, dados in QUESTS_DATA.items():
            if not dados.get("requer_monstros_na_regiao"):
                continue
            regiao = dados["regiao_objetivo"]
            monstros_da_regiao = {m["id"] for m in MONSTERS_DATA.get(regiao, [])}
            no_mapa = {s["monster_id"] for s in MAP_SPAWNS.get(regiao, [])}
            for monstro_id in dados.get("req_abates", {}):
                self.assertIn(monstro_id, monstros_da_regiao, f"{quest_id}: {monstro_id}")
                self.assertIn(monstro_id, no_mapa, f"{quest_id}: {monstro_id} sem spawn")

    def test_ato_dois_nao_depende_do_ritual_opcional(self):
        cadeia = []
        atual = "q14_selene_o_que_ela_guardava"
        while atual:
            cadeia.append(atual)
            atual = QUESTS_DATA[atual].get("pre_req")
        self.assertNotIn("q8_selene_eco_das_catacumbas", cadeia)
        self.assertIn("q7_selene_guildas", cadeia)

    def test_necromante_recebe_o_ato_dois(self):
        jogador = {
            "level": 25, "class": "necromante", "inventory": {},
            "quests": _resgatadas(*ATE_Q7),
        }
        status = obter_status_npc(jogador, "varek")
        ids = [m["id"] for m in status["disponiveis"]]
        self.assertIn("q9_varek_palavras_do_rei", ids)

    def test_historia_aparece_antes_do_ritual_opcional(self):
        jogador = {
            "level": 30, "class": "guerreiro", "inventory": {},
            "quests": _resgatadas(*ATE_Q7, "q9_varek_palavras_do_rei"),
        }
        status = obter_status_npc(jogador, "selene_arquimaga")
        ids = [m["id"] for m in status["disponiveis"]]
        self.assertEqual(ids[0], "q10_selene_linho_e_cinzas")
        self.assertIn("q8_selene_eco_das_catacumbas", ids)

    def test_regiao_sem_monstros_fica_em_breve(self):
        jogador = {
            "level": 25, "class": "guerreiro", "inventory": {},
            "quests": _resgatadas(*ATE_Q7),
        }
        with mock.patch.object(missoes, "regiao_tem_monstros", return_value=False):
            status = obter_status_npc(jogador, "varek")
        bloqueada = [m for m in status["bloqueadas"] if m["id"] == "q9_varek_palavras_do_rei"]
        self.assertEqual(bloqueada[0]["tipo"], "regiao")
        self.assertNotIn("q9_varek_palavras_do_rei", [m["id"] for m in status["disponiveis"]])

    def test_missao_ativa_continua_mesmo_sem_monstros(self):
        jogador = {
            "level": 25, "class": "guerreiro", "inventory": {}, "bestiario": {},
            "quests": {**_resgatadas(*ATE_Q7), "q9_varek_palavras_do_rei": {"status": "ativa", "abates_inicio": {}}},
        }
        with mock.patch.object(missoes, "regiao_tem_monstros", return_value=False):
            status = obter_status_npc(jogador, "varek")
        self.assertIn("q9_varek_palavras_do_rei", [m["id"] for m in status["em_andamento"]])

    def test_thorek_tem_etapa_no_pico(self):
        jogador = {
            "level": 35, "class": "mago", "inventory": {},
            "quests": _resgatadas(*ATE_Q7, "q9_varek_palavras_do_rei", "q10_selene_linho_e_cinzas", "q11_varek_registro_apagado"),
        }
        status = obter_status_npc(jogador, "thorek_mestre")
        self.assertEqual(status["disponiveis"][0]["id"], "q12_thorek_estrada_antiga")


if __name__ == "__main__":
    unittest.main()
