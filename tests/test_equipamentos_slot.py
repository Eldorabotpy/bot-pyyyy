import unittest

from modules.game_data.items import ITEMS_DATA

SLOTS = {"arma", "elmo", "armadura", "calca", "botas", "luvas", "anel", "colar", "brinco"}
TIPOS_DE_EQUIPAMENTO = SLOTS | {"equipamento", "equipment_base"}


class EquipamentosTemSlotTest(unittest.TestCase):
    def test_todo_equipamento_de_classe_tem_slot(self):
        sem_slot = []
        for item_id, info in ITEMS_DATA.items():
            tipo = str(info.get("type") or "").lower()
            if tipo not in TIPOS_DE_EQUIPAMENTO or not info.get("class_req"):
                continue
            if str(info.get("slot") or "").lower() not in SLOTS:
                sem_slot.append(item_id)
        self.assertEqual(sem_slot, [], "Equipamentos que não podem ser vestidos (sem slot)")


if __name__ == "__main__":
    unittest.main()
