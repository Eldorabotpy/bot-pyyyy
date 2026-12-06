import unittest

from modules.game_data.monster_xp import xp_do_monstro, xp_por_nivel


class MonsterXpTest(unittest.TestCase):
    def test_curva_aprovada(self):
        esperado = {5: 33, 10: 83, 20: 202, 30: 329, 40: 458, 60: 721, 80: 985, 99: 1237}
        for nivel, xp in esperado.items():
            self.assertEqual(xp_por_nivel(nivel), xp, nivel)

    def test_nunca_menos_que_o_valor_antigo(self):
        self.assertEqual(xp_do_monstro(12, 1), 12)
        self.assertEqual(xp_do_monstro(10, 1, 1.0), 10)
        self.assertEqual(xp_do_monstro(500, 5), 500)
        self.assertEqual(xp_do_monstro(20, 5, 3.0), 60)

    def test_monstro_sem_xp_continua_sem_xp(self):
        self.assertEqual(xp_do_monstro(0, 50), 0)
        self.assertEqual(xp_do_monstro(None, 50), 0)

    def test_nivel_invalido_usa_nivel_1(self):
        self.assertEqual(xp_por_nivel(None), xp_por_nivel(1))
        self.assertEqual(xp_por_nivel("abc"), xp_por_nivel(1))

    def test_usa_nivel_sorteado(self):
        self.assertEqual(xp_do_monstro(18, 25), 265)
        self.assertEqual(xp_do_monstro(18, 30, 2.0), 329)


if __name__ == "__main__":
    unittest.main()
