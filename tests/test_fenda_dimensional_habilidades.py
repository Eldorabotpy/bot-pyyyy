"""Habilidades na Fenda Dimensional com as regras do combate normal (parte B)."""
import os
import sys
import unittest
from unittest.mock import patch

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

# Nenhum teste aqui toca o banco: a conexão aponta para uma porta fechada.
_mongo_env = os.environ.get("MONGO_CONNECTION_STRING")
os.environ["MONGO_CONNECTION_STRING"] = "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=10"
try:
    from modules.events import dimensional_boss_engine as engine
    from modules.events import dimensional_boss_manager as dbm
    from modules.events import dimensional_habilidades as hab
    from modules.game_data.skills import SKILL_DATA
    from modules.skill_progression import is_evolution_skill
finally:
    if _mongo_env is None:
        os.environ.pop("MONGO_CONNECTION_STRING", None)
    else:
        os.environ["MONGO_CONNECTION_STRING"] = _mongo_env

LEVANTAR = "necromante_levantar_esqueletos"
EXPLOSAO = "necromante_explosao_cadaver"
MALDICAO = "necromante_maldicao_decadencia"
ARMADURA = "necromante_armadura_ossos"


def _skill_de_cura_do_grupo():
    for sid, dados in SKILL_DATA.items():
        comum = (dados.get("rarity_effects") or {}).get("comum") or {}
        efeitos = comum.get("effects") or dados.get("effects") or {}
        if dados.get("type") != "passive" and "party_heal" in efeitos and not is_evolution_skill(sid):
            return sid
    return None


def _ficha(classe, skills, ecto=0):
    return {
        "_id": "x",
        "class": classe,
        "skills": {s: {"unlocked": True, "rarity": "comum", "level": 1} for s in skills},
        "equipped_skills": {f"slot_{i}": s for i, s in enumerate(skills, start=1)},
        "inventory": {"ectoplasma": {"quantity": ecto}} if ecto else {},
        "legiao_necro": [],
    }


def _heroi(uid, nome, classe):
    return {
        "user_id": uid, "id": uid, "char_id": uid, "_id": uid, "nome": nome, "classe": classe,
        "level": 30, "hp": 600, "hp_max": 600, "mp": 300, "mp_max": 300,
        "attack": 120, "defense": 60, "initiative": 0, "luck": 5, "magic_attack": 200,
        "vivo": True, "acao_enviada": False,
    }


class FendaHabilidadesTests(unittest.TestCase):
    def setUp(self):
        self.fichas = {}
        self.salvas = {}
        stats = {"attack": 120, "magic_attack": 200, "defense": 60, "max_hp": 600, "max_mana": 300,
                 "initiative": 0, "luck": 5, "crit_chance_flat": 0}
        self.patches = [
            patch.object(dbm, "_persistir_evento_dimensional", lambda evento: True),
            patch.object(dbm, "_remover_evento_dimensional_persistido", lambda evento_id=None: None),
            patch.object(dbm, "_aplicar_desgaste_evento_dimensional", lambda evento, player_ids=None: None),
            patch.object(dbm, "_colecao_estado_dimensional", lambda: None),
            patch.object(dbm, "_buscar_player", lambda uid: None),
            patch.object(hab, "_buscar_ficha", lambda uid: self.fichas.get(str(uid))),
            patch.object(hab, "_salvar_legiao", self._salvar_legiao),
            patch.object(hab, "_invocar", self._invocar),
            patch.object(hab, "_stats_de_combate", lambda pdata: dict(stats)),
            # Sem esquiva nem crítico aleatório: resultados estáveis.
            patch("modules.combat.criticals.random.random", lambda: 0.99),
        ]
        for p in self.patches:
            p.start()
        dbm._evento_dimensional_ativo = None

    def tearDown(self):
        for p in self.patches:
            p.stop()
        dbm._evento_dimensional_ativo = None

    def _salvar_legiao(self, estado, jogador, uid):
        from modules.combat import legiao_necromante
        estado["lista"] = legiao_necromante.sincronizar(estado.get("lista") or [], estado.get("esqueletos", 0),
                                                        jogador.get("hp_max") or 1)
        self.salvas[uid] = [dict(e) for e in estado["lista"]]

    def _invocar(self, estado, efeito, uid, pdata):
        from modules.combat import legiao_necromante

        class Colecao:
            def update_one(self, *a, **k):
                class R:
                    modified_count = 0
                return R()

            def find_one(self, *a, **k):
                return {}
        return legiao_necromante.invocar(estado, efeito, Colecao(), uid, pdata)

    def _luta(self, *herois):
        dbm.criar_evento_debug("capital_eldora")
        evento = dbm._evento_dimensional_ativo
        for uid, nome, classe, skills in herois:
            evento["jogadores"][uid] = _heroi(uid, nome, classe)
            self.fichas[uid] = _ficha(classe, skills)
        self.assertTrue(engine.iniciar_batalha_evento(evento)["success"])
        return evento

    def _lacaio(self, evento):
        return evento["inimigos"]["lacaio_guardiao_fenda"]

    def test_habilidade_nao_equipada_e_recusada_sem_gastar_a_vez(self):
        evento = self._luta(("n", "Necro", "necromante", [LEVANTAR]))
        r = engine.executar_skill(evento, "n", "lacaio_guardiao_fenda", MALDICAO)
        self.assertFalse(r["success"])
        self.assertIn("equipada", r["error"])
        self.assertFalse(evento["jogadores"]["n"]["acao_enviada"])
        self.assertEqual(evento["jogadores"]["n"]["mp"], 300)

    def test_levantar_esqueletos_ergue_legiao_que_ataca_junto(self):
        evento = self._luta(("n", "Necro", "necromante", [LEVANTAR]), ("b", "Bia", "guerreiro", []))
        hp_antes = self._lacaio(evento)["hp"]
        r = engine.executar_skill(evento, "n", "lacaio_guardiao_fenda", LEVANTAR)
        self.assertTrue(r["success"], r)
        legiao = evento["legioes"]["n"]
        self.assertEqual(legiao["esqueletos"], 1)
        self.assertEqual(len(self.salvas["n"]), 1)
        self.assertEqual(evento["jogadores"]["n"]["mp"], 300 - 22)
        self.assertEqual(evento["jogadores"]["n"]["cooldowns"].get(LEVANTAR), 3)
        textos = " | ".join(l["texto"] for l in evento["logs"])
        self.assertIn("esqueleto", textos)
        self.assertIn("A legião de Necro ataca", textos)
        self.assertLess(self._lacaio(evento)["hp"], hp_antes)

    def test_legiao_ataca_tambem_no_ataque_basico(self):
        evento = self._luta(("n", "Necro", "necromante", [LEVANTAR]), ("b", "Bia", "guerreiro", []))
        self.fichas["n"]["legiao_necro"] = [{"hp": 150, "max": 150}, {"hp": 150, "max": 150}]
        r = engine.executar_ataque_basico(evento, "n", "lacaio_guardiao_fenda")
        self.assertTrue(r["success"], r)
        self.assertEqual(evento["legioes"]["n"]["esqueletos"], 2)
        self.assertTrue(any("A legião de Necro ataca" in l["texto"] for l in evento["logs"]))

    def test_esqueleto_da_frente_apara_metade_do_golpe(self):
        evento = self._luta(("n", "Necro", "necromante", [LEVANTAR]))
        self.fichas["n"]["legiao_necro"] = [{"hp": 150, "max": 150}]
        dano, textos = hab.defender_golpe(evento, "n", 100)
        self.assertEqual(dano, 50)
        self.assertEqual(evento["legioes"]["n"]["lista"][0]["hp"], 100)
        self.assertTrue(textos and "aparou 50" in textos[0])

    def test_queda_do_necromante_desfaz_metade_da_legiao(self):
        evento = self._luta(("n", "Necro", "necromante", [LEVANTAR]))
        self.fichas["n"]["legiao_necro"] = [{"hp": 150, "max": 150}] * 4
        textos = hab.ao_cair(evento, "n")
        self.assertEqual(evento["legioes"]["n"]["esqueletos"], 2)
        self.assertIn("2 esqueleto(s) se desfizeram", textos[0])

    def test_maldicao_enfraquece_o_alvo_e_corta_a_cura_dele(self):
        evento = self._luta(("n", "Necro", "necromante", [MALDICAO]), ("b", "Bia", "guerreiro", []))
        lacaio = self._lacaio(evento)
        defesa_antes = hab._stats_alvo(lacaio)["defense"]
        r = engine.executar_skill(evento, "n", "lacaio_guardiao_fenda", MALDICAO)
        self.assertTrue(r["success"], r)
        self.assertIn("maldicao_necro", lacaio)
        self.assertLess(hab._stats_alvo(lacaio)["defense"], defesa_antes)
        self.assertAlmostEqual(hab.fator_cura_inimigo(lacaio), 0.85)
        # Dura 3 rodadas depois da rodada em que foi lançada.
        for _ in range(4):
            hab.fim_da_rodada(evento)
        self.assertNotIn("maldicao_necro", lacaio)

    def test_armadura_de_ossos_absorve_o_golpe(self):
        evento = self._luta(("n", "Necro", "necromante", [ARMADURA]), ("b", "Bia", "guerreiro", []))
        r = engine.executar_skill(evento, "n", "", ARMADURA)
        self.assertTrue(r["success"], r)
        escudo = evento["jogadores"]["n"]["necro"]["escudo"]["valor"]
        self.assertEqual(escudo, int(600 * 0.15))
        dano, textos = hab.defender_golpe(evento, "n", 50)
        self.assertEqual(dano, 0)
        self.assertIn("absorveu 50", textos[0])

    def test_explosao_detona_esqueletos(self):
        evento = self._luta(("n", "Necro", "necromante", [EXPLOSAO]), ("b", "Bia", "guerreiro", []))
        self.fichas["n"]["legiao_necro"] = [{"hp": 150, "max": 150}] * 3
        r = engine.executar_skill(evento, "n", "lacaio_guardiao_fenda", EXPLOSAO)
        self.assertTrue(r["success"], r)
        self.assertEqual(evento["legioes"]["n"]["esqueletos"], 1)
        self.assertTrue(any("detonou 2 esqueleto" in l["texto"] for l in evento["logs"]))

    def test_boss_protegido_recusa_habilidade(self):
        evento = self._luta(("n", "Necro", "necromante", [LEVANTAR]))
        r = engine.executar_skill(evento, "n", "boss_arauto_vazio", LEVANTAR)
        self.assertFalse(r["success"])
        self.assertIn("protegido", r["error"])

    def test_recarga_impede_reuso(self):
        evento = self._luta(("n", "Necro", "necromante", [LEVANTAR]), ("b", "Bia", "guerreiro", []))
        evento["jogadores"]["n"]["cooldowns"] = {LEVANTAR: 2}
        r = engine.executar_skill(evento, "n", "lacaio_guardiao_fenda", LEVANTAR)
        self.assertFalse(r["success"])
        self.assertIn("recarga", r["error"])

    def test_cura_de_grupo_segue_o_combate_normal(self):
        sid = _skill_de_cura_do_grupo()
        if not sid:
            self.skipTest("sem habilidade de cura de grupo fora das evoluções")
        classe = str(SKILL_DATA[sid].get("allowed_classes", ["clerigo"])[0]) if SKILL_DATA[sid].get("allowed_classes") else "clerigo"
        evento = self._luta(("c", "Clara", classe, [sid]), ("b", "Bia", "guerreiro", []))
        for j in evento["jogadores"].values():
            j["hp"] = 100
        r = engine.executar_skill(evento, "c", "", sid)
        self.assertTrue(r["success"], r)
        self.assertGreater(evento["jogadores"]["b"]["hp"], 100)
        self.assertGreater(evento["jogadores"]["c"]["hp"], 100)

    def test_classe_sem_legiao_nao_le_o_banco_no_ataque_basico(self):
        evento = self._luta(("b", "Bia", "guerreiro", []), ("c", "Caio", "guerreiro", []))
        chamadas = []
        with patch.object(hab, "_buscar_ficha", lambda uid: chamadas.append(uid)):
            r = engine.executar_ataque_basico(evento, "b", "lacaio_guardiao_fenda")
        self.assertTrue(r["success"])
        self.assertEqual(chamadas, [])
        self.assertNotIn("legioes", evento)


if __name__ == "__main__":
    unittest.main()
