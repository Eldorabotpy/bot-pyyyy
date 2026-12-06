import unittest

from modules.missoes import marcadores_npc


class MarcadoresNpcTest(unittest.TestCase):
    def test_jogador_novo_tem_missao_com_varek(self):
        jogador = {"level": 1, "quests": {}, "inventory": {}, "class": "aventureiro"}
        marcas = marcadores_npc(jogador)
        self.assertEqual(marcas.get("varek"), "!")

    def test_so_retorna_simbolos_conhecidos(self):
        jogador = {"level": 30, "quests": {}, "inventory": {}, "class": "guerreiro"}
        for valor in marcadores_npc(jogador).values():
            self.assertIn(valor, ("!", "?"))

    def test_nao_altera_o_jogador(self):
        jogador = {"level": 1, "quests": {}, "inventory": {}}
        antes = repr(jogador)
        marcadores_npc(jogador)
        self.assertEqual(repr(jogador), antes)


if __name__ == "__main__":
    unittest.main()
