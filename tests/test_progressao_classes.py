import unittest

from modules.game_data.class_evolution import EVOLUTIONS
from modules.game_data.progressao_classes import ATRIBUTOS, PRINCIPAL, modificadores


class ProgressaoDasAscensoesTest(unittest.TestCase):
    def test_todas_as_classes_base_tem_cinco_ascensoes(self):
        self.assertEqual(len(EVOLUTIONS), 10)
        for base, ascensoes in EVOLUTIONS.items():
            self.assertEqual(len(ascensoes), 5, base)

    def test_nenhuma_ascensao_baixa_atributo(self):
        for base, ascensoes in EVOLUTIONS.items():
            anterior = base
            for opcao in ascensoes:
                nova = opcao["to"]
                antes, depois = modificadores(anterior), modificadores(nova)
                for chave in ATRIBUTOS:
                    self.assertIn(chave, depois, f"{nova} sem {chave}")
                    self.assertGreaterEqual(
                        depois[chave], antes[chave],
                        f"{anterior} -> {nova} baixa {chave}: {antes[chave]} -> {depois[chave]}",
                    )
                anterior = nova

    def test_atributo_principal_cresce_a_cada_ascensao(self):
        for base, ascensoes in EVOLUTIONS.items():
            principal = PRINCIPAL[base]
            anterior = base
            for opcao in ascensoes:
                nova = opcao["to"]
                self.assertGreaterEqual(
                    modificadores(nova)[principal],
                    round(modificadores(anterior)[principal] * 1.10, 3) - 1e-9,
                    f"{anterior} -> {nova} quase não cresce em {principal}",
                )
                anterior = nova

    def test_sem_inflacao_exagerada(self):
        # Na última ascensão nenhum atributo passa de 3x o da classe base.
        for base, ascensoes in EVOLUTIONS.items():
            inicio, fim = modificadores(base), modificadores(ascensoes[-1]["to"])
            for chave in ATRIBUTOS:
                self.assertLessEqual(fim[chave], inicio[chave] * 3, f"{base} {chave}")


if __name__ == "__main__":
    unittest.main()
