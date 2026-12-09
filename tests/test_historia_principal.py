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
ATE_Q7C = ATE_Q7 + ("q7b_varek_muralhas_de_lapides", "q7c_varek_ultima_palavra")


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
            # Regiões com vários andares (ex.: mina_ferro, mina_ferro_2, mina_ferro_3)
            # contam juntas. Regiões ainda sem mapa ficam "em breve" e não são cobradas.
            no_mapa = {
                s["monster_id"]
                for chave, spawns in MAP_SPAWNS.items()
                if chave == regiao or chave.startswith(regiao + "_")
                for s in spawns
            }
            for monstro_id in dados.get("req_abates", {}):
                self.assertIn(monstro_id, monstros_da_regiao, f"{quest_id}: {monstro_id}")
                if missoes.regiao_tem_monstros(regiao):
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
            "quests": _resgatadas(*ATE_Q7C),
        }
        status = obter_status_npc(jogador, "varek")
        ids = [m["id"] for m in status["disponiveis"]]
        self.assertIn("q9_varek_palavras_do_rei", ids)

    def test_historia_aparece_antes_do_ritual_opcional(self):
        jogador = {
            "level": 30, "class": "guerreiro", "inventory": {},
            "quests": _resgatadas(*ATE_Q7C, "q9_varek_palavras_do_rei"),
        }
        status = obter_status_npc(jogador, "selene_arquimaga")
        ids = [m["id"] for m in status["disponiveis"]]
        self.assertEqual(ids[0], "q10_selene_linho_e_cinzas")
        self.assertIn("q8_selene_eco_das_catacumbas", ids)

    def test_regiao_sem_monstros_fica_em_breve(self):
        jogador = {
            "level": 25, "class": "guerreiro", "inventory": {},
            "quests": _resgatadas(*ATE_Q7C),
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
            "quests": _resgatadas(*ATE_Q7C, "q9_varek_palavras_do_rei", "q10_selene_linho_e_cinzas", "q11_varek_registro_apagado"),
        }
        status = obter_status_npc(jogador, "thorek_mestre")
        self.assertEqual(status["disponiveis"][0]["id"], "q12_thorek_estrada_antiga")


    def test_missao_ativa_continua_visivel_se_a_ordem_mudar(self):
        # q9 aceita antes de existir a q7c: o jogador não pode perder a missão.
        jogador = {
            "level": 26, "class": "guerreiro", "inventory": {}, "bestiario": {},
            "quests": {**_resgatadas(*ATE_Q7), "q9_varek_palavras_do_rei": {"status": "ativa", "abates_inicio": {}}},
        }
        status = obter_status_npc(jogador, "varek")
        self.assertIn("q9_varek_palavras_do_rei", [m["id"] for m in status["em_andamento"]])

    def test_rei_caido_obrigatorio_antes_do_ato_dois(self):
        jogador = {
            "level": 25, "class": "guerreiro", "inventory": {},
            "quests": _resgatadas(*ATE_Q7, "q7b_varek_muralhas_de_lapides"),
        }
        ids = [m["id"] for m in obter_status_npc(jogador, "varek")["disponiveis"]]
        self.assertIn("q7c_varek_ultima_palavra", ids)
        self.assertNotIn("q9_varek_palavras_do_rei", ids)
        self.assertTrue(QUESTS_DATA["q7c_varek_ultima_palavra"].get("evento_rei_caido"))

    def test_linha_principal_antes_da_secundaria(self):
        jogador = {
            "level": 17, "class": "mago", "inventory": {},
            "profession": {"key": "ferreiro"},
            "quests": _resgatadas(*ATE_Q7[:5]),
        }
        ids = [m["id"] for m in obter_status_npc(jogador, "selene_arquimaga")["disponiveis"]]
        # A linha principal vem antes da secundária, para não travar quem está adiantado.
        self.assertEqual(ids[:2], ["q6_selene_grimorio", "q5c_selene_tumulos_sem_nome"])

    def test_cada_escolha_inicial_tem_premio(self):
        for quest_id in ("q1_varek_recruta", "q2_varek_defesas", "q3_varek_provacao"):
            for escolha in QUESTS_DATA[quest_id]["escolhas"]:
                self.assertTrue(escolha.get("recompensas"), f"{quest_id}/{escolha['id']}")

    def test_premio_da_escolha_soma_na_entrega(self):
        dados = QUESTS_DATA["q1_varek_recruta"]
        extra = missoes._recompensa_da_escolha(dados, {"escolha": "avancar"})
        total = missoes._somar_recompensas(dados["recompensas"], extra)
        self.assertEqual(total["gold"], dados["recompensas"]["gold"] + 60)

    def test_inventario_com_itens_aceita_os_dois_formatos(self):
        inv = missoes.inventario_com_itens({"pocao_cura_leve": 2, "x": {"base_id": "x", "quantity": 1}},
                                           {"pocao_cura_leve": 3, "x": 2})
        self.assertEqual(inv["pocao_cura_leve"]["quantity"], 5)
        self.assertEqual(inv["x"]["quantity"], 3)

    def test_itens_de_recompensa_existem(self):
        from modules.game_data.items import ITEMS_DATA
        for quest_id, dados in QUESTS_DATA.items():
            itens = dict((dados.get("recompensas") or {}).get("itens", {}) or {})
            for escolha in dados.get("escolhas", []) or []:
                itens.update((escolha.get("recompensas") or {}).get("itens", {}) or {})
            for item_id in itens:
                if item_id == "carta_recomendacao":
                    continue
                self.assertIn(item_id, ITEMS_DATA, f"{quest_id}: {item_id}")


    def test_ato_tres_comeca_na_mina_com_thorek(self):
        jogador = {
            "level": 45, "class": "guerreiro", "inventory": {},
            "quests": _resgatadas(*ATE_Q7C, "q9_varek_palavras_do_rei", "q10_selene_linho_e_cinzas",
                                  "q11_varek_registro_apagado", "q12_thorek_estrada_antiga",
                                  "q13_varek_oferta_do_arauto", "q14_selene_o_que_ela_guardava"),
        }
        ids = [m["id"] for m in obter_status_npc(jogador, "thorek_mestre")["disponiveis"]]
        self.assertEqual(ids[0], "q15_thorek_veio_do_cristal")

    def test_forja_sem_mapa_fica_em_breve(self):
        self.assertFalse(missoes.regiao_tem_monstros("forja_abandonada"))
        jogador = {
            "level": 56, "class": "guerreiro", "inventory": {},
            "quests": _resgatadas("q17_varek_selo_mais_antigo"),
        }
        status = obter_status_npc(jogador, "thorek_mestre")
        bloqueada = [m for m in status["bloqueadas"] if m["id"] == "q18_thorek_bigorna_das_correntes"]
        self.assertEqual(bloqueada[0]["tipo"], "regiao")

    def test_cadeia_principal_sem_buracos_ate_o_ato_tres(self):
        cadeia = []
        atual = "q20_selene_fogo_que_guarda"
        while atual:
            cadeia.append(atual)
            atual = QUESTS_DATA[atual].get("pre_req")
        for etapa in ("q17_varek_selo_mais_antigo", "q14_selene_o_que_ela_guardava",
                      "q7c_varek_ultima_palavra", "q1_varek_recruta"):
            self.assertIn(etapa, cadeia)


if __name__ == "__main__":
    unittest.main()
