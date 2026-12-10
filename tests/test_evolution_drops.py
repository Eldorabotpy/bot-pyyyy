"""Essências, materiais e tomos da classe de quem recebe (Catacumbas e Fenda)."""
import copy
import os
import random
import sys
import unittest
from unittest.mock import patch

from bson import ObjectId

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

# Nenhum teste aqui toca o banco: a conexão aponta para uma porta fechada.
_mongo_env = os.environ.get("MONGO_CONNECTION_STRING")
os.environ["MONGO_CONNECTION_STRING"] = "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=10"
try:
    from modules import evolution_drops as drops
    from modules.combat.loot_rolls import roll_loot
    from modules.events import dimensional_boss_engine as engine
    from modules.events import dimensional_boss_manager as dbm
    from modules.game_data.dungeon_mob_loot import catacumbas_loot
    from modules.game_data.items_evolution import EVOLUTION_ITEMS_DATA
finally:
    if _mongo_env is None:
        os.environ.pop("MONGO_CONNECTION_STRING", None)
    else:
        os.environ["MONGO_CONNECTION_STRING"] = _mongo_env

SKILL_ID = "guerreiro_corte_perfurante"


def heroi(classe="guerreiro", nivel_skill=2):
    skill = {"unlocked": True, "level": nivel_skill, "rarity": "comum"}
    return {
        "_id": ObjectId(),
        "class": classe,
        "gold": 0,
        "inventory": {},
        "skills": {SKILL_ID: copy.deepcopy(skill)} if classe == "guerreiro" else {},
        "skills_desbloqueadas": {SKILL_ID: copy.deepcopy(skill)} if classe == "guerreiro" else {},
    }


class RngFixo:
    def __init__(self, *valores):
        self.valores = list(valores)

    def random(self):
        return self.valores.pop(0) if self.valores else 0.0


class EssenciaDaClasseTests(unittest.TestCase):
    def test_guerreiro_recebe_essencia_da_propria_linha(self):
        for _ in range(50):
            item = drops.resolver_essencia_da_classe(heroi("guerreiro"))
            self.assertIn(item, {"essencia_guardia", "essencia_luz"})

    def test_classe_evoluida_conta_como_a_de_origem(self):
        p = heroi("necromante")
        p["class"] = "ceifador_de_almas"
        self.assertEqual(drops.classe_base(p), "necromante")
        self.assertEqual(drops.resolver_essencia_da_classe(p), "essencia_elemental")

    def test_todas_as_classes_recebem_algo_que_a_evolucao_pede(self):
        from modules.game_data.class_evolution import EVOLUTIONS
        for classe in EVOLUTIONS:
            precisa = drops.necessidades_da_classe(classe)
            for _ in range(20):
                item = drops.resolver_essencia_da_classe(heroi(classe))
                self.assertIn(item, precisa, classe)
                self.assertFalse(item.startswith("emblema_"), classe)

    def test_bardo_e_samurai_sem_essencia_recebem_o_material_que_mais_pedem(self):
        self.assertEqual(drops.resolver_essencia_da_classe(heroi("bardo")), "corda_encantada")
        self.assertEqual(drops.resolver_essencia_da_classe(heroi("samurai")), "tomo_bushido")

    def test_sem_classe_nao_entrega_nada(self):
        self.assertIsNone(drops.resolver_essencia_da_classe({"class": ""}))
        self.assertIsNone(drops.resolver_essencia_da_classe(None))

    def test_essencias_niveis_80_e_100_nao_caem(self):
        for _ in range(100):
            item = drops.resolver_essencia_da_classe(heroi("mago"))
            self.assertNotIn("pura", item)


class MaterialDaClasseTests(unittest.TestCase):
    def setUp(self):
        self.pool = next(e["pool"] for e in catacumbas_loot() if e["item_id"] == drops.CLASS_EVOLUTION_MATERIAL_MARKER)

    def test_sorteio_baixo_entrega_material_da_classe(self):
        item = drops.resolver_material_da_classe(heroi("mago"), self.pool, RngFixo(0.1, 0.0))
        self.assertIn(item, drops.necessidades_da_classe("mago"))

    def test_sorteio_alto_entrega_qualquer_material(self):
        item = drops.resolver_material_da_classe(heroi("mago"), self.pool, RngFixo(0.9, 0.0))
        self.assertEqual(item, sorted(self.pool)[0])

    def test_proporcao_aproximada_da_classe(self):
        random.seed(7)
        da_classe = drops.necessidades_da_classe("monge")
        n = sum(drops.resolver_material_da_classe(heroi("monge"), self.pool) in da_classe for _ in range(4000))
        self.assertGreater(n / 4000, 0.6)
        self.assertLess(n / 4000, 0.75)


class TomoProprioTests(unittest.TestCase):
    def test_tomo_de_habilidade_aprendida(self):
        self.assertEqual(drops.resolver_tomo_proprio(heroi("guerreiro")), f"tomo_{SKILL_ID}")

    def test_habilidade_no_maximo_nao_gera_tomo(self):
        self.assertIsNone(drops.resolver_tomo_proprio(heroi("guerreiro", nivel_skill=10)))

    def test_sem_habilidade_aprimoravel_nao_gera_tomo(self):
        self.assertIsNone(drops.resolver_tomo_proprio(heroi("mago")))


class CatacumbasTests(unittest.TestCase):
    def test_tabela_tem_os_marcadores_com_as_chances(self):
        comum = {e["item_id"]: e["drop_chance"] for e in catacumbas_loot()}
        elite = {e["item_id"]: e["drop_chance"] for e in catacumbas_loot(elite=True)}
        self.assertEqual(comum[drops.CLASS_EVOLUTION_ESSENCE_MARKER], 10)
        self.assertEqual(comum[drops.CLASS_EVOLUTION_MATERIAL_MARKER], 12)
        self.assertEqual(elite[drops.CLASS_EVOLUTION_ESSENCE_MARKER], 20)
        self.assertEqual(elite[drops.CLASS_EVOLUTION_MATERIAL_MARKER], 20)
        self.assertNotIn(drops.OWN_SKILL_TOME_MARKER, comum)

    def test_chefe_da_duas_essencias_e_um_material(self):
        p = heroi("guerreiro", nivel_skill=10)
        for _ in range(30):
            itens = roll_loot(catacumbas_loot(boss=True), player_data=p)
            essencias = [i for i in itens if (EVOLUTION_ITEMS_DATA.get(i) or {}).get("type") == "essencia"]
            self.assertEqual(len(essencias), 2)
            self.assertTrue(all(i in {"essencia_guardia", "essencia_luz"} for i in essencias))
            self.assertNotIn(drops.CLASS_EVOLUTION_ESSENCE_MARKER, itens)
            self.assertNotIn(drops.CLASS_EVOLUTION_MATERIAL_MARKER, itens)
            self.assertNotIn(drops.OWN_SKILL_TOME_MARKER, itens)

    def test_chefe_pode_dar_tomo_proprio(self):
        p = heroi("guerreiro")
        random.seed(3)
        tomos = sum(f"tomo_{SKILL_ID}" in roll_loot(catacumbas_loot(boss=True), player_data=p) for _ in range(800))
        self.assertGreater(tomos, 140)
        self.assertLess(tomos, 260)

    def test_monstro_comum_taxa_de_essencia(self):
        p = heroi("guerreiro")
        random.seed(11)
        n = sum(any(i in {"essencia_guardia", "essencia_luz"} for i in roll_loot(catacumbas_loot(), player_data=p))
                for _ in range(5000))
        self.assertGreater(n / 5000, 0.08)
        self.assertLess(n / 5000, 0.12)

    def test_marcador_nunca_vai_para_a_mochila_sem_classe(self):
        for _ in range(30):
            itens = roll_loot(catacumbas_loot(boss=True), player_data={})
            self.assertNotIn(drops.CLASS_EVOLUTION_ESSENCE_MARKER, itens)
            self.assertNotIn(drops.OWN_SKILL_TOME_MARKER, itens)


def _jogador(uid, nome):
    return {
        "user_id": uid, "id": uid, "char_id": uid, "_id": uid, "nome": nome,
        "classe": "guerreiro", "level": 30, "hp": 500, "hp_max": 500, "mp": 100, "mp_max": 100,
        "attack": 80, "defense": 40, "initiative": 10, "luck": 5, "magic_attack": 0,
        "vivo": True, "acao_enviada": False,
    }


class _Users:
    def __init__(self):
        self.salvos = []

    def update_one(self, query, update):
        self.salvos.append((query, copy.deepcopy(update)))


class PremioFendaTests(unittest.TestCase):
    def setUp(self):
        self.t = [2_000_000.0]
        self.users = _Users()
        self.players = {"a": heroi("guerreiro"), "b": heroi("mago"), "c": heroi("guerreiro")}
        agora = lambda: self.t[0]
        self.patches = [
            patch.object(dbm, "_agora", agora),
            patch.object(engine, "_agora", agora),
            patch.object(dbm, "_persistir_evento_dimensional", lambda evento: True),
            patch.object(dbm, "_remover_evento_dimensional_persistido", lambda evento_id=None: None),
            patch.object(dbm, "_aplicar_desgaste_evento_dimensional", lambda evento, player_ids=None: None),
            patch.object(dbm, "_colecao_estado_dimensional", lambda: None),
            patch.object(dbm, "_buscar_player", lambda uid: self.players.get(uid)),
            patch.object(dbm, "_socketio_atual", lambda: None),
            patch.object(dbm, "users_collection", self.users),
        ]
        for p in self.patches:
            p.start()
        dbm._evento_dimensional_ativo = None

    def tearDown(self):
        for p in self.patches:
            p.stop()
        dbm._evento_dimensional_ativo = None

    def _fenda(self, *ids):
        dbm.criar_evento_debug("capital_eldora")
        evento = dbm._evento_dimensional_ativo
        for uid in ids:
            evento["jogadores"][uid] = _jogador(uid, uid.upper())
        engine.iniciar_batalha_evento(evento)
        return evento

    def test_vitoria_da_tomo_e_tres_essencias_so_para_quem_agiu(self):
        evento = self._fenda("a", "b", "c")
        evento["agiram"] = ["a", "b"]
        evento["status"] = "vitoria"
        dbm.obter_evento_ativo()
        inv_a = self.players["a"]["inventory"]
        self.assertIn(f"tomo_{SKILL_ID}", inv_a)
        essencias_a = sum(
            int((v or {}).get("quantity", v) if isinstance(v, dict) else v)
            for k, v in inv_a.items() if k in {"essencia_guardia", "essencia_luz"}
        )
        self.assertEqual(essencias_a, 3)
        # O mago agiu, mas não tem habilidade aprimorável: só as essências.
        self.assertEqual(len(evento["premios"]["b"]), 3)
        self.assertTrue(all(p["item_id"] == "essencia_elemental" for p in evento["premios"]["b"]))
        # Quem não agiu não recebe.
        self.assertEqual(self.players["c"]["inventory"], {})
        self.assertNotIn("c", evento["premios"])
        self.assertTrue(all(p.get("nome") for p in evento["premios"]["a"]))

    def test_derrota_da_uma_essencia(self):
        evento = self._fenda("a")
        evento["agiram"] = ["a"]
        evento["status"] = "derrota"
        dbm.obter_evento_ativo()
        self.assertEqual(len(evento["premios"]["a"]), 1)
        self.assertNotIn(f"tomo_{SKILL_ID}", self.players["a"]["inventory"])

    def test_premio_entregue_uma_vez_so(self):
        evento = self._fenda("a")
        evento["agiram"] = ["a"]
        evento["status"] = "vitoria"
        dbm.obter_evento_ativo()
        salvos = len(self.users.salvos)
        dbm._entregar_premios_fenda(evento)
        dbm.obter_evento_ativo()
        self.assertEqual(len(self.users.salvos), salvos)

    def test_acao_registra_quem_agiu(self):
        evento = self._fenda("a", "b")
        r = dbm.executar_acao("a", "lacaio_guardiao_fenda", "ataque_basico")
        self.assertTrue(r.get("success"), r)
        self.assertEqual(evento.get("agiram"), ["a"])

    def test_falha_de_um_jogador_nao_impede_os_outros(self):
        evento = self._fenda("a", "b")
        evento["agiram"] = ["a", "b"]
        evento["status"] = "vitoria"
        original = self.players["a"]
        self.players["a"] = {"_id": "x", "class": "guerreiro", "inventory": "quebrado"}
        dbm.obter_evento_ativo()
        self.assertIn("b", evento["premios"])
        self.players["a"] = original


if __name__ == "__main__":
    unittest.main()
