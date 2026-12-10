"""Ciclo da Fenda Dimensional: fecha ao terminar, prazo da rodada e saída no meio."""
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
finally:
    if _mongo_env is None:
        os.environ.pop("MONGO_CONNECTION_STRING", None)
    else:
        os.environ["MONGO_CONNECTION_STRING"] = _mongo_env


def _jogador(uid, nome):
    return {
        "user_id": uid, "id": uid, "char_id": uid, "_id": uid, "nome": nome,
        "classe": "guerreiro", "level": 30, "hp": 500, "hp_max": 500, "mp": 100, "mp_max": 100,
        "attack": 80, "defense": 40, "initiative": 10, "luck": 5, "magic_attack": 0,
        "vivo": True, "acao_enviada": False,
    }


class FendaCicloTests(unittest.TestCase):
    def setUp(self):
        self.t = [1_000_000.0]
        self.removidos = []
        agora = lambda: self.t[0]
        self.patches = [
            patch.object(dbm, "_agora", agora),
            patch.object(engine, "_agora", agora),
            patch.object(dbm, "_persistir_evento_dimensional", lambda evento: True),
            patch.object(dbm, "_remover_evento_dimensional_persistido", lambda evento_id=None: self.removidos.append(evento_id)),
            patch.object(dbm, "_aplicar_desgaste_evento_dimensional", lambda evento, player_ids=None: None),
            patch.object(dbm, "_colecao_estado_dimensional", lambda: None),
            patch.object(dbm, "_buscar_player", lambda uid: None),
        ]
        for p in self.patches:
            p.start()
        dbm._evento_dimensional_ativo = None
        dbm._contadores_abates_dimensional.clear()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        dbm._evento_dimensional_ativo = None
        dbm._contadores_abates_dimensional.clear()

    def _luta(self, *jogadores):
        evento = dbm.criar_evento_debug("capital_eldora")
        evento = dbm._evento_dimensional_ativo
        for uid, nome in jogadores:
            evento["jogadores"][uid] = _jogador(uid, nome)
        self.assertTrue(engine.iniciar_batalha_evento(evento)["success"])
        return evento

    def _avancar(self, segundos):
        self.t[0] += segundos

    def test_vitoria_mostra_resultado_e_depois_fecha(self):
        evento = self._luta(("a", "Ana"))
        evento["status"] = "vitoria"
        self.assertIs(dbm.obter_evento_ativo(), evento)
        self._avancar(dbm.RESULTADO_VISIVEL_SEGUNDOS - 1)
        self.assertIs(dbm.obter_evento_ativo(), evento)
        self._avancar(2)
        self.assertIsNone(dbm.obter_evento_ativo())
        self.assertEqual(evento["resultado"], "vitoria")
        self.assertIn(evento["evento_id"], self.removidos)

    def test_derrota_fecha_e_contador_volta_a_contar(self):
        evento = self._luta(("a", "Ana"))
        evento["status"] = "derrota"
        bloqueado = dbm.registrar_abate_mapa("capital_eldora", "s1", "slime")
        self.assertEqual(bloqueado.get("motivo"), "fenda_ja_ativa")
        self._avancar(dbm.RESULTADO_VISIVEL_SEGUNDOS + 1)
        self.assertIsNone(dbm.obter_evento_ativo())
        contou = dbm.registrar_abate_mapa("capital_eldora", "s1", "slime")
        self.assertTrue(contou.get("contou"))

    def test_proxima_fenda_surge_depois_do_fechamento(self):
        evento = self._luta(("a", "Ana"))
        evento["status"] = "vitoria"
        self.assertIs(dbm.obter_evento_ativo(), evento)
        self._avancar(dbm.RESULTADO_VISIVEL_SEGUNDOS + 1)
        self.assertIsNone(dbm.obter_evento_ativo())
        dbm._contadores_abates_dimensional["__global__"] = {"abates": 499}
        with patch.object(dbm, "_incrementar_contador_global_dimensional",
                          lambda *a: {"abates": 500}), \
             patch.object(dbm, "_resetar_contador_apos_meta", lambda limite: {"abates": 0}):
            r = dbm.registrar_abate_mapa("pradaria_inicial", "s2", "slime")
        self.assertTrue(r.get("evento_criado"))
        self.assertNotEqual(r["evento_id"], evento["evento_id"])

    def test_unico_heroi_sai_no_meio_vira_derrota_e_fecha(self):
        self._luta(("a", "Ana"))
        r = dbm.sair_do_evento("a")
        self.assertTrue(r["success"])
        evento = dbm._evento_dimensional_ativo
        self.assertEqual(evento["status"], "derrota")
        self._avancar(dbm.RESULTADO_VISIVEL_SEGUNDOS + 1)
        self.assertIsNone(dbm.obter_evento_ativo())

    def test_saida_de_quem_falta_agir_destrava_a_rodada(self):
        evento = self._luta(("a", "Ana"), ("b", "Bia"))
        evento["jogadores"]["a"]["acao_enviada"] = True
        dbm.sair_do_evento("b")
        self.assertEqual(evento["rodada"], 2)
        self.assertFalse(evento["jogadores"]["a"]["acao_enviada"])

    def test_prazo_da_rodada_passa_a_vez_de_quem_nao_agiu(self):
        evento = self._luta(("a", "Ana"), ("b", "Bia"))
        evento["jogadores"]["a"]["acao_enviada"] = True
        self._avancar(dbm.LIMITE_RODADA_SEGUNDOS - 1)
        dbm.obter_evento_ativo()
        self.assertEqual(evento["rodada"], 1)
        self._avancar(2)
        dbm.obter_evento_ativo()
        self.assertEqual(evento["rodada"], 2)
        self.assertEqual(evento["jogadores"]["b"]["rodadas_perdidas"], 1)
        self.assertTrue(any("perdeu a vez" in log.get("texto", "") for log in evento["logs"]))
        # Nova rodada com prazo novo.
        self.assertEqual(evento["rodada_iniciada_em"], self.t[0])

    def test_rodada_avanca_mesmo_se_ninguem_agir(self):
        evento = self._luta(("a", "Ana"), ("b", "Bia"))
        self._avancar(dbm.LIMITE_RODADA_SEGUNDOS + 1)
        dbm.obter_evento_ativo()
        self.assertEqual(evento["rodada"], 2)

    def test_quem_some_varias_rodadas_sai_e_luta_termina(self):
        evento = self._luta(("a", "Ana"))
        for _ in range(dbm.RODADAS_PERDIDAS_PARA_SAIR):
            self._avancar(dbm.LIMITE_RODADA_SEGUNDOS + 1)
            dbm.obter_evento_ativo()
        self.assertNotIn("a", evento["jogadores"])
        self.assertEqual(evento["status"], "derrota")
        self._avancar(dbm.RESULTADO_VISIVEL_SEGUNDOS + 1)
        self.assertIsNone(dbm.obter_evento_ativo())

    def test_agir_zera_as_rodadas_perdidas(self):
        evento = self._luta(("a", "Ana"))
        self._avancar(dbm.LIMITE_RODADA_SEGUNDOS + 1)
        dbm.obter_evento_ativo()
        self.assertEqual(evento["jogadores"]["a"]["rodadas_perdidas"], 1)
        r = dbm.executar_acao("a", "lacaio_guardiao_fenda", "ataque_basico")
        self.assertTrue(r["success"], r)
        self.assertEqual(evento["jogadores"]["a"]["rodadas_perdidas"], 0)

    def test_fenda_antiga_sem_prazo_ganha_prazo_ao_ser_lida(self):
        evento = self._luta(("a", "Ana"))
        evento.pop("rodada_iniciada_em")
        dbm.obter_evento_ativo()
        self.assertEqual(evento["rodada_iniciada_em"], self.t[0])
        self.assertEqual(evento["rodada"], 1)


if __name__ == "__main__":
    unittest.main()
