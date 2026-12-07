# modules/game_data/map_spawns.py

# modules/game_data/map_spawns.py

def gerar_spawns(prefixo_regiao, lista_mobs, respawn_padrao=30):
    """
    Função mágica que gera os dicionários de monstros rapidamente!
    Ele já multiplica o X e Y por 32 automaticamente e gera um ID único.
    """
    spawns = []
    for index, (monster_id, x, y) in enumerate(lista_mobs):
        spawns.append({
            "spawn_id": f"{prefixo_regiao}_{monster_id}_{index + 1:02d}", # Ex: capital_slime_verde_01
            "monster_id": monster_id,
            "x": x * 32, # Já multiplica direto aqui!
            "y": y * 32,
            "respawn_segundos": respawn_padrao
        })
    return spawns


TEMPO_RESPAWN_REGIOES_SEGUNDOS = 5 * 60

# ==========================================
# LISTA DE MONSTROS NO MAPA
# Formato: ("id_do_monstro", posicao_x, posicao_y)
# ==========================================

MAP_SPAWNS = {
    
    "capital_eldora": gerar_spawns("capital", [
        ("pequeno_slime", 3, 83),
        ("pequeno_slime", 6, 88),
        ("slime_verde", 10, 93),
        ("slime_verde", 15, 91),
        ("slime_escuridao", 20, 82),
        ("slime_terra", 26, 89),
        ("pequeno_slime", 31, 91),
        ("pequeno_slime", 40, 84),
        ("slime_terra", 63, 84),
        ("pequeno_slime", 68, 92),
        ("goblin_batedor", 80, 92),
        ("pequeno_slime", 79, 83),
        ("slime_terra", 84, 92),
        ("slime_escuridao", 90, 84),
        ("slime_terra", 93, 95),
        ("goblin_batedor", 96, 82),
        
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),
    
    "pradaria_inicial": gerar_spawns("pradaria", [
        
        # ==========================================
        # 🟢 ZONA NOROESTE (Top-Left) - Nível Baixo
        # ==========================================
        ("pequeno_slime", 8, 5), 
        ("pequeno_slime", 8, 8), 
        ("pequeno_slime", 12, 7),
        ("pequeno_slime", 14, 7),    
        ("pequeno_slime", 6, 6), 
        ("pequeno_slime", 11, 3),
        ("pequeno_slime", 15, 4), 
        ("pequeno_slime", 5, 9), 
        ("pequeno_slime", 16, 2), 
        ("pequeno_slime", 18, 6),
        
        # ==========================================
        # 🟩 ZONA CENTRO-OESTE (Mid-Left)
        # ==========================================
        ("slime_verde", 13, 15), 
        ("slime_verde", 9, 13), 
        ("slime_verde", 6, 13), 
        ("slime_verde", 10, 22), 
        ("slime_verde", 15, 25), 
        ("slime_verde", 20, 21),
        ("slime_verde", 5, 15),
        ("slime_verde", 8, 17), 
        ("slime_verde", 12, 19), 
        ("slime_verde", 16, 14), 
        ("slime_verde", 18, 18), 
        
        
        # ==========================================
        # 🔵 ZONA SUDOESTE (Bottom-Left)
        # ==========================================
        ("slime_azul", 8, 40), 
        ("slime_azul", 12, 48), 
        ("slime_azul", 18, 42),
        ("slime_azul", 5, 39), 
        ("slime_azul", 9, 42), 
        ("slime_azul", 14, 40), 
        ("slime_azul", 16, 46), 
        ("slime_azul", 19, 39), 
        ("slime_azul", 7, 47),
        ("slime_azul", 11, 44), 
        ("slime_azul", 22, 40),

        # ==========================================
        # ✨ ZONA NORDESTE (Top-Right)
        # ==========================================
        ("slime_brilhante", 36, 8), 
        ("slime_brilhante", 42, 8),
        ("slime_brilhante", 48, 11),
        ("slime_brilhante", 34, 5),
        ("slime_brilhante", 39, 10), 
        ("slime_brilhante", 44, 4), 
        ("slime_brilhante", 49, 8), 
        ("slime_brilhante", 53, 5), 
        ("slime_brilhante", 55, 10), 
        ("slime_brilhante", 41, 13), 
        ("slime_brilhante", 47, 15),
        
        # ==========================================
        # ☠️ ZONA CENTRO-LESTE (Mid-Right)
        # ==========================================
        ("slime_venenoso", 38, 28), 
        ("slime_venenoso", 42, 32), 
        ("slime_venenoso", 36, 35),
        ("slime_venenoso", 35, 22),
        ("slime_venenoso", 39, 24), 
        ("slime_venenoso", 43, 20), 
        ("slime_venenoso", 34, 29), 
        ("slime_venenoso", 39, 34), 
        ("slime_venenoso", 44, 31),
        ("slime_venenoso", 32, 25), 
        ("slime_venenoso", 31, 33),

        ("slime_eletrico", 48, 25), 
        ("slime_eletrico", 52, 30), 
        ("slime_eletrico", 50, 34),  
        ("slime_eletrico", 47, 21), 
        ("slime_eletrico", 52, 23), 
        ("slime_eletrico", 54, 28), 
        ("slime_eletrico", 47, 32),
        ("slime_eletrico", 53, 35), 
        ("slime_eletrico", 57, 22),
        ("slime_eletrico", 56, 31),

        # ==========================================
        # 🌑 ZONA SUDESTE (Bottom-Right) - Nível Alto
        # ==========================================
        ("slime_escuridao", 35, 45), 
        ("slime_escuridao", 38, 52), 
        ("slime_escuridao", 32, 48),
        ("slime_escuridao", 30, 44), 
        ("slime_escuridao", 33, 52), 
        ("slime_escuridao", 37, 43), 
        ("slime_escuridao", 40, 48), 
        ("slime_escuridao", 43, 44),
        ("slime_escuridao", 44, 54),
        ("slime_escuridao", 31, 56), 
        ("slime_escuridao", 41, 56),
        
        ("slime_magma", 48, 46), 
        ("slime_magma", 54, 50), 
        ("slime_magma", 50, 54),
        ("slime_magma", 47, 43), 
        ("slime_magma", 51, 48), 
        ("slime_magma", 55, 45), 
        ("slime_magma", 46, 52), 
        ("slime_magma", 53, 55), 
        ("slime_magma", 57, 42),
        ("slime_magma", 58, 49),

        # ==========================================
        # 👑 CHEFE DO MAPA
        # ==========================================
        ("rei_slime", 52, 40)
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),
    
    "floresta_sombria": gerar_spawns("floresta", [
        
        # ==========================================
        # 🗡️ ENTRADA SOMBRIA (Noroeste / Top-Left)
        # ==========================================
        ("goblin_batedor", 3, 7),
        ("goblin_batedor", 8, 8),
        ("goblin_batedor", 12, 4),
        ("goblin_batedor", 10, 10), 
        ("goblin_batedor", 15, 8), 
        ("goblin_batedor", 6, 12),
        ("goblin_batedor", 14, 14),
        ("goblin_batedor", 18, 6),
        
        ("espectro_do_bosque", 7, 18), 
        ("espectro_do_bosque", 11, 22), 
        ("espectro_do_bosque", 12, 17),
        ("espectro_do_bosque", 18, 20),

        # ==========================================
        # 🐺 BOSQUE DOS UIVOS (Nordeste / Top-Right)
        # ==========================================
        ("lobo_magro", 35, 7),
        ("lobo_magro", 40, 5), 
        ("lobo_magro", 45, 9),
        ("lobo_magro", 38, 12), 
        ("lobo_magro", 42, 15), 
        ("lobo_magro", 48, 10),
        ("lobo_magro", 52, 5),
        ("lobo_magro", 56, 10),
        ("lobo_magro", 50, 18),
        ("lobo_alfa", 43, 11),
        ("lobo_alfa", 49, 15), 
        ("lobo_alfa", 54, 9),

        # ==========================================
        # 🐗 CLAREIRA CENTRAL (Centro / Mid)
        # ==========================================
        ("javali_com_presas", 25, 25), 
        ("javali_com_presas", 28, 22), 
        ("javali_com_presas", 32, 28), 
        ("javali_com_presas", 35, 25), 
        ("javali_com_presas", 22, 30),
        ("javali_com_presas", 30, 32), 
        ("javali_com_presas", 38, 30), 
        ("javali_com_presas", 26, 35),

        # ==========================================
        # ⛺ ACAMPAMENTO GOBLIN (Centro-Oeste / Mid-Left)
        # ==========================================
        ("goblin_batedor", 5, 25), 
        ("goblin_batedor", 9, 28), 
        ("goblin_batedor", 14, 26),
        ("goblin_batedor", 6, 32),
        ("goblin_batedor", 12, 35),
        
        ("xama_goblin", 8, 30),
        ("xama_goblin", 15, 32),
        ("xama_goblin", 9, 36),
        ("xama_goblin", 5, 40),

        # ==========================================
        # 🍄 PÂNTANO FÚNGICO (Sudoeste / Bottom-Left)
        # ==========================================
        ("cogumelo_gigante", 6, 45),
        ("cogumelo_gigante", 11, 42),
        ("cogumelo_gigante", 14, 49),
        ("cogumelo_gigante", 8, 52), 
        ("cogumelo_gigante", 12, 56),
        ("cogumelo_gigante", 16, 50),
        ("cogumelo_gigante", 20, 45),
        ("cogumelo_gigante", 22, 52), 
        ("cogumelo_gigante", 25, 48),
        ("cogumelo_gigante", 18, 56),

        # ==========================================
        # 🌳 CORAÇÃO DA FLORESTA (Sudeste / Bottom-Right)
        # ==========================================
        ("ent_jovem", 35, 45), 
        ("ent_jovem", 40, 42),
        ("ent_jovem", 45, 48),
        ("ent_jovem", 38, 52),
        ("ent_jovem", 42, 55), 
        ("ent_jovem", 48, 50),
        ("ent_jovem", 52, 45),
        ("ent_jovem", 55, 52), 
        ("ent_jovem", 50, 56),
        
        ("espectro_do_bosque", 30, 48),
        ("espectro_do_bosque", 33, 54), 
        ("espectro_do_bosque", 45, 54),
        ("espectro_do_bosque", 56, 48)
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),
    
    # ==========================================
    # ⛰️ PEDREIRA DE GRANITO — encontros distribuídos pelas trilhas
    # ==========================================
    "pedreira_granito": gerar_spawns("pedreira", [
        # ⛏️ Kobolds Escavadores — entrada norte e trilhas do oeste
        ("kobold_escavador", 13, 8),
        ("kobold_escavador", 15, 14),
        ("kobold_escavador", 15, 20),
        ("kobold_escavador", 10, 19),
        ("kobold_escavador", 23, 16),
        ("kobold_escavador", 26, 9),
        ("kobold_escavador", 6, 26),
        ("kobold_escavador", 8, 30), 
        ("kobold_escavador", 12, 28),
        ("kobold_escavador", 27, 14),
        ("kobold_escavador", 30, 12),
        ("kobold_escavador", 27, 20),
        ("kobold_escavador", 21, 23),
        ("kobold_escavador", 18, 25),
        ("kobold_escavador", 16, 28),

        # 🪨 Tatus de Rocha — travessias centrais e do lado leste
        ("tatu_de_rocha", 30, 35),
        ("tatu_de_rocha", 31, 26),
        ("tatu_de_rocha", 23, 32),
        ("tatu_de_rocha", 34, 28),
        ("tatu_de_rocha", 36, 19),
        ("tatu_de_rocha", 39, 21),
        ("tatu_de_rocha", 37, 30),
        ("tatu_de_rocha", 45, 25),
        ("tatu_de_rocha", 49, 18),
        ("tatu_de_rocha", 49, 31),
        ("tatu_de_rocha", 54, 29),
        ("tatu_de_rocha", 47, 37),
        ("tatu_de_rocha", 31, 30),
        ("tatu_de_rocha", 28, 28),
        ("tatu_de_rocha", 49, 27),

        # 🗿 Golens de Pedra Pequenos — clareiras do centro-sul
        ("golem_de_pedra_pequeno", 35, 35), 
        ("golem_de_pedra_pequeno", 38, 38), 
        ("golem_de_pedra_pequeno", 40, 34),
        ("golem_de_pedra_pequeno", 50, 39),
        ("golem_de_pedra_pequeno", 48, 44),
        ("golem_de_pedra_pequeno", 55, 34),
        ("golem_de_pedra_pequeno", 30, 40), 
        ("golem_de_pedra_pequeno", 32, 45), 
        ("golem_de_pedra_pequeno", 25, 37),
        ("golem_de_pedra_pequeno", 26, 41),
        ("golem_de_pedra_pequeno", 42, 38), 
        ("golem_de_pedra_pequeno", 39, 42),

        # 🔥 Salamandras de Pedra — região profunda ao sul
        ("salamandra_de_pedra", 14, 48),
        ("salamandra_de_pedra", 18, 48), 
        ("salamandra_de_pedra", 20, 52),
        ("salamandra_de_pedra", 24, 50),
        ("salamandra_de_pedra", 30, 55), 
        ("salamandra_de_pedra", 35, 51),
        ("salamandra_de_pedra", 40, 51),
        ("salamandra_de_pedra", 45, 50), 
        ("salamandra_de_pedra", 40, 10),
        ("salamandra_de_pedra", 26, 45),
        ("salamandra_de_pedra", 36, 55),
        ("salamandra_de_pedra", 48, 52),

        # 🦇 Gárgulas de Vigia — bordas e cantos, longe do portal e das coletas
        ("gargula_de_vigia", 20, 8),
        ("gargula_de_vigia", 55, 16),
        ("gargula_de_vigia", 10, 36),
        ("gargula_de_vigia", 3, 32),
        ("gargula_de_vigia", 50, 15),
        ("gargula_de_vigia", 10, 50),
        ("gargula_de_vigia", 48, 48), 
        ("gargula_de_vigia", 12, 45), 
        ("gargula_de_vigia", 34, 13),

        # 🦎 Basiliscos Jovens — área central e trilhas mais profundas
        ("basilisco_jovem", 28, 32),
        ("basilisco_jovem", 43, 47),
        ("basilisco_jovem", 19, 34),
        ("basilisco_jovem", 32, 49),
        ("basilisco_jovem", 52, 42),
        ("basilisco_jovem", 18, 42),
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),

    # ==========================================
    # 🏰 DUNGEON 01 — CATACUMBAS DO REI CAÍDO
    # ==========================================
    # Campos de Linho (nv 25-35): posições conferidas sobre o mapa renderizado, fora das
    # colisões, portais e transições.
    "campos_linho": gerar_spawns("campos", [
        ("espantalho_vivo", 12, 9),
        ("espantalho_vivo", 18, 4),
        ("espantalho_vivo", 42, 8),
        ("espantalho_vivo", 52, 9),
        ("espantalho_vivo", 38, 44),
        ("espantalho_vivo", 50, 40),
        ("espantalho_vivo", 14, 50),

        ("lobisomem_campones", 13, 24),
        ("lobisomem_campones", 16, 16),
        ("lobisomem_campones", 38, 12),
        ("lobisomem_campones", 46, 26),
        ("lobisomem_campones", 24, 38),
        ("lobisomem_campones", 30, 44),

        ("banshee_dos_campos", 14, 36),
        ("banshee_dos_campos", 20, 44),
        ("banshee_dos_campos", 13, 54),
        ("banshee_dos_campos", 24, 52),
        ("banshee_dos_campos", 40, 52),
        ("banshee_dos_campos", 48, 50),

        ("verme_de_seda", 8, 18),
        ("verme_de_seda", 22, 12),
        ("verme_de_seda", 48, 20),
        ("verme_de_seda", 54, 36),
        ("verme_de_seda", 46, 46),
        ("verme_de_seda", 28, 48),

        ("gnomo_de_jardim_travesso", 40, 19),
        ("gnomo_de_jardim_travesso", 50, 24),
        ("gnomo_de_jardim_travesso", 26, 30),
        ("gnomo_de_jardim_travesso", 6, 24),
        ("gnomo_de_jardim_travesso", 54, 14),

        ("passaro_roc_gigante", 20, 18),
        ("passaro_roc_gigante", 53, 3),
        ("passaro_roc_gigante", 18, 30),
        ("passaro_roc_gigante", 54, 48),
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),

    # Pico do Grifo (nv 35-45): posições conferidas sobre o mapa renderizado, fora das
    # colisões, portais e transições.
    "pico_grifo": gerar_spawns("pico", [
        ("harpia_saqueadora", 12, 30),
        ("harpia_saqueadora", 17, 34),
        ("harpia_saqueadora", 8, 42),
        ("harpia_saqueadora", 20, 46),
        ("harpia_saqueadora", 14, 52),
        ("harpia_saqueadora", 24, 40),

        ("grifo_jovem", 40, 34),
        ("grifo_jovem", 46, 36),
        ("grifo_jovem", 50, 32),
        ("grifo_jovem", 38, 42),
        ("grifo_jovem", 54, 44),

        ("corvo_carniceiro_gigante", 27, 22),
        ("corvo_carniceiro_gigante", 36, 21),
        ("corvo_carniceiro_gigante", 43, 25),
        ("corvo_carniceiro_gigante", 31, 26),
        ("corvo_carniceiro_gigante", 23, 25),

        ("elemental_do_ar_menor", 27, 14),
        ("elemental_do_ar_menor", 35, 16),
        ("elemental_do_ar_menor", 22, 19),
        ("elemental_do_ar_menor", 30, 18),

        ("wyvern_filhote", 26, 7),
        ("wyvern_filhote", 31, 11),
        ("wyvern_filhote", 36, 7),

        ("abelha_gigante_rainha", 10, 56),
        ("abelha_gigante_rainha", 44, 52),
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),

    # Mina de Ferro, andar 1 (Entrada): posições conferidas na máscara de chão do mapa.
    "mina_ferro": gerar_spawns("mina", [
        ("morcego_das_minas", 31, 24),
        ("morcego_das_minas", 31, 28),
        ("morcego_das_minas", 48, 18),
        ("morcego_das_minas", 54, 19),
        ("morcego_das_minas", 50, 34),

        ("slime_de_ferrugem", 38, 41),
        ("slime_de_ferrugem", 42, 41),
        ("slime_de_ferrugem", 52, 17),
        ("slime_de_ferrugem", 54, 34),

        ("kobold_capataz", 50, 47),
        ("kobold_capataz", 36, 42),
        ("kobold_capataz", 40, 12),

        ("caranguejo_de_rocha", 2, 30),
        ("caranguejo_de_rocha", 7, 40),
        ("caranguejo_de_rocha", 13, 42),
        ("caranguejo_de_rocha", 18, 41),
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),

    # Mina de Ferro, andar 2 (Galerias Fundas): posições conferidas na máscara de chão do mapa.
    "mina_ferro_2": gerar_spawns("mina2", [
        ("kobold_capataz", 9, 36),
        ("kobold_capataz", 12, 40),
        ("kobold_capataz", 16, 45),
        ("kobold_capataz", 40, 10),
        ("kobold_capataz", 48, 12),
        ("kobold_capataz", 52, 13),

        ("slime_de_ferrugem", 49, 41),
        ("slime_de_ferrugem", 45, 43),
        ("slime_de_ferrugem", 42, 47),

        ("caranguejo_de_rocha", 27, 28),
        ("caranguejo_de_rocha", 34, 28),
        ("caranguejo_de_rocha", 26, 21),
        ("caranguejo_de_rocha", 33, 22),
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),

    # Mina de Ferro, andar 3 (Coração da Mina): posições conferidas na máscara de chão do mapa.
    "mina_ferro_3": gerar_spawns("mina3", [
        ("fantasma_de_mineiro", 7, 28),
        ("fantasma_de_mineiro", 14, 29),
        ("fantasma_de_mineiro", 4, 34),
        ("fantasma_de_mineiro", 13, 36),
        ("fantasma_de_mineiro", 9, 41),

        ("troll_da_caverna", 46, 32),
        ("troll_da_caverna", 50, 35),

        ("morcego_das_minas", 30, 33),
        ("morcego_das_minas", 30, 24),
    ], respawn_padrao=TEMPO_RESPAWN_REGIOES_SEGUNDOS),

    "dungeon_01": gerar_spawns("dungeon01", [

        # ======================================
        # 🟢 SLIMES DAS CATACUMBAS — 3
        # ======================================
        ("slime_catacumbas", 3, 24),
        ("slime_catacumbas", 8, 24),
        ("slime_catacumbas", 6, 28),
        ("slime_catacumbas", 5, 31),
        ("slime_catacumbas", 6, 41),

        # ======================================
        # 🍄 COGUMELOS ESPORÍFEROS — 2
        # ======================================
        ("cogumelo_esporifero", 16, 16),
        ("cogumelo_esporifero", 12, 19),
        ("cogumelo_esporifero", 16, 19),
        ("cogumelo_esporifero", 15, 27),
        ("cogumelo_esporifero", 17, 42),
        ("cogumelo_esporifero", 15, 32),
        ("cogumelo_esporifero", 15, 36),

        # ======================================
        # 🦇 MORCEGOS DE MANA — 2
        # ======================================
        ("morcego_mana", 3, 43),
        ("morcego_mana", 8, 43),
        ("morcego_mana", 10, 41),
        ("morcego_mana", 11, 46),
        ("morcego_mana", 6, 50),
        ("morcego_mana", 10, 55),

        # ======================================
        # 💀 ESQUELETOS DAS CATACUMBAS — 3
        # ======================================
        ("esqueleto_catacumbas", 17, 54),
        ("esqueleto_catacumbas", 24, 54),
        ("esqueleto_catacumbas", 18, 6),
        ("esqueleto_catacumbas", 19, 9),
        ("esqueleto_catacumbas", 23, 12),
        ("esqueleto_catacumbas", 26, 4),
        ("esqueleto_catacumbas", 30, 7),
        ("esqueleto_catacumbas", 22, 10),
        # ======================================
        # 🗿 GUARDIÕES DE PEDRA — 2
        # ======================================
        ("guardiao_pedra_corrompido", 24, 20),
        ("guardiao_pedra_corrompido", 32, 20),
        ("guardiao_pedra_corrompido", 22, 25),
        ("guardiao_pedra_corrompido", 23, 29),
        ("guardiao_pedra_corrompido", 26, 33),
        ("guardiao_pedra_corrompido", 32, 32),
        ("guardiao_pedra_corrompido", 28, 25),
        ("guardiao_pedra_corrompido", 51, 23),
        ("guardiao_pedra_corrompido", 55, 25),

        # ======================================
        # 🌿 CADÁVERES ENRAIZADOS — 2
        # ======================================
        ("cadaver_enraizado", 28, 43),
        ("cadaver_enraizado", 24, 41),
        ("cadaver_enraizado", 26, 43),
        ("cadaver_enraizado", 24, 45),
        ("cadaver_enraizado", 32, 41),
        ("cadaver_enraizado", 33, 43),
        ("cadaver_enraizado", 32, 46),
        ("cadaver_enraizado", 27, 54),
        ("cadaver_enraizado", 29, 55),
        ("cadaver_enraizado", 30, 53),
        ("cadaver_enraizado", 55, 6),
        ("cadaver_enraizado", 54, 11),
        ("cadaver_enraizado", 56, 14),
        ("cadaver_enraizado", 53, 17),

        # ======================================
        # 👻 ESPECTRO — 1
        # ======================================
        ("espectro_rei_caido", 35, 54),
        ("espectro_rei_caido", 41, 48),
        ("espectro_rei_caido", 46, 46),
        ("espectro_rei_caido", 43, 44),
        ("espectro_rei_caido", 43, 37),
        ("espectro_rei_caido", 45, 35),
        ("espectro_rei_caido", 42, 32),
        ("espectro_rei_caido", 47, 36),
        ("espectro_rei_caido", 46, 13),
        ("espectro_rei_caido", 38, 7),
        ("espectro_rei_caido", 41, 2),
        ("espectro_rei_caido", 45, 5),
        ("espectro_rei_caido", 51, 4),

        # ======================================
        # ⚔️ CAVALEIRO CAÍDO — ELITE — 1
        # ======================================
        ("cavaleiro_caido", 53, 48),
        ("cavaleiro_caido", 56, 45),
        ("cavaleiro_caido", 56, 37),
        ("cavaleiro_caido", 54, 31),
        ("cavaleiro_caido", 48, 33),
        ("cavaleiro_caido", 42, 32),
        ("cavaleiro_caido", 44, 35),
        ("cavaleiro_caido", 42, 24),
        ("cavaleiro_caido", 44, 47),
        ("cavaleiro_caido", 41, 14),
        ("cavaleiro_caido", 42, 9),


        # IMPORTANTE:
        #
        # mimico_dungeon_01 NÃO entra aqui.
        # Ele nasce pelos eventos dos baús.
        #
        # rei_caido_dungeon_01 também NÃO entra aqui.
        # Ele será criado somente quando todos
        # estes mobs forem derrotados.

    ]),
}
