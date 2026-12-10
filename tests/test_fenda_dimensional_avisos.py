"""Fenda Dimensional: avisos na hora pelo socket (parte C)."""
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


class SocketFalso:
    def __init__(self):
        self.enviados = []

    def emit(self, nome, payload=None, **kwargs):
        self.enviados.append((nome, payload or {}))

    def nomes(self):
        return [nome for nome, _ in self.enviados]


def _jogador(uid, nome):
    return {
        "user_id": uid, "id": uid, "char_id": uid, "_id": uid, "nome": nome,
        "classe": "guerreiro", "level": 30, "hp": 500, "hp_max": 500, "mp": 100, "mp_max": 100,
        "attack": 80, "defense": 40, "initiative": 10, "luck": 5, "magic_attack": 0,
        "vivo": True, "acao_enviada": False,
    }


class FendaAvisosTests(unittest.TestCase):
    def setUp(self):
        self.t = [2_000_000.0]
        self.socket = SocketFalso()
        agora = lambda: self.t[0]
        self.patches = [
            patch.object(dbm, "_agora", agora),
            patch.object(engine, "_agora", agora),
            patch.object(dbm, "_persistir_evento_dimensional", lambda evento: True),
            patch.object(dbm, "_remover_evento_dimensional_persistido", lambda evento_id=None: None),
            patch.object(dbm, "_aplicar_desgaste_evento_dimensional", lambda evento, player_ids=None: None),
            patch.object(dbm, "_colecao_estado_dimensional", lambda: None),
            patch.object(dbm, "_buscar_player", lambda uid: None),
            patch.object(dbm, "_socketio_atual", lambda: self.socket),
        ]
        for p in self.patches:
            p.start()
        dbm._evento_dimensional_ativo = None

    def tearDown(self):
        for p in self.patches:
            p.stop()
        dbm._evento_dimensional_ativo = None

    def _fenda_com(self, *herois):
        dbm.criar_evento_debug("capital_eldora")
        evento = dbm._evento_dimensional_ativo
        for uid, nome in herois:
            evento["jogadores"][uid] = _jogador(uid, nome)
        return evento

    def test_luta_que_comeca_sozinha_avisa_inicio(self):
        evento = self._fenda_com(("a", "Ana"))
        self.t[0] = float(evento["entrada_encerra_em"]) + 1
        dbm.verificar_inicio_automatico(evento, "teste")
        self.assertEqual(evento["status"], "em_combate")
        self.assertIn("fendaDimensionalIniciada", self.socket.nomes())
        payload = dict(self.socket.enviados)["fendaDimensionalIniciada"]
        self.assertEqual(payload["evento"]["status"], "em_combate")

    def test_acao_avisa_os_outros_com_as_animacoes_e_o_autor(self):
        evento = self._fenda_com(("a", "Ana"), ("b", "Bia"))
        engine.iniciar_batalha_evento(evento)
        self.socket.enviados.clear()
        r = dbm.executar_acao("a", "lacaio_guardiao_fenda", "ataque_basico")
        self.assertTrue(r["success"], r)
        nome, payload = self.socket.enviados[-1]
        self.assertEqual(nome, "fendaDimensionalAtualizada")
        self.assertEqual(payload["autor_id"], "a")
        self.assertTrue(payload["animacoes"])
        self.assertEqual(payload["evento"]["jogadores"]["a"]["acao_enviada"], True)

    def test_rodada_vencida_pelo_tempo_avisa_com_a_reacao_dos_inimigos(self):
        evento = self._fenda_com(("a", "Ana"))
        engine.iniciar_batalha_evento(evento)
        self.socket.enviados.clear()
        self.t[0] += dbm.LIMITE_RODADA_SEGUNDOS + 1
        dbm.obter_evento_ativo()
        nome, payload = self.socket.enviados[-1]
        self.assertEqual(nome, "fendaDimensionalAtualizada")
        self.assertEqual(payload["autor_id"], "")
        self.assertEqual(payload["evento"]["rodada"], 2)

    def test_saida_avisa(self):
        evento = self._fenda_com(("a", "Ana"), ("b", "Bia"))
        engine.iniciar_batalha_evento(evento)
        self.socket.enviados.clear()
        dbm.sair_do_evento("b")
        self.assertEqual(self.socket.nomes()[-1], "fendaDimensionalAtualizada")

    def test_fechamento_avisa_encerrada(self):
        evento = self._fenda_com(("a", "Ana"))
        engine.iniciar_batalha_evento(evento)
        evento["status"] = "vitoria"
        dbm.obter_evento_ativo()
        self.t[0] += dbm.RESULTADO_VISIVEL_SEGUNDOS + 1
        self.assertIsNone(dbm.obter_evento_ativo())
        nome, payload = self.socket.enviados[-1]
        self.assertEqual(nome, "fendaDimensionalEncerrada")
        self.assertEqual(payload["resultado"], "vitoria")
        self.assertEqual(payload["evento_id"], evento["evento_id"])

    def test_fenda_vazia_que_fecha_avisa_encerrada(self):
        evento = self._fenda_com()
        self.t[0] = float(evento["entrada_encerra_em"]) + 1
        self.assertIsNone(dbm.verificar_inicio_automatico(evento, "teste"))
        nome, payload = self.socket.enviados[-1]
        self.assertEqual(nome, "fendaDimensionalEncerrada")
        self.assertEqual(payload["resultado"], "cancelado")

    def test_sem_socket_a_luta_segue(self):
        evento = self._fenda_com(("a", "Ana"), ("b", "Bia"))
        engine.iniciar_batalha_evento(evento)
        with patch.object(dbm, "_socketio_atual", lambda: None):
            r = dbm.executar_acao("a", "lacaio_guardiao_fenda", "ataque_basico")
        self.assertTrue(r["success"])

    def test_falha_do_socket_nao_derruba_a_acao(self):
        evento = self._fenda_com(("a", "Ana"), ("b", "Bia"))
        engine.iniciar_batalha_evento(evento)

        class Quebrado:
            def emit(self, *a, **k):
                raise RuntimeError("caiu")

        with patch.object(dbm, "_socketio_atual", lambda: Quebrado()):
            r = dbm.executar_acao("a", "lacaio_guardiao_fenda", "ataque_basico")
        self.assertTrue(r["success"])


if __name__ == "__main__":
    unittest.main()
