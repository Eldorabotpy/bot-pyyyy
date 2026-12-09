# modules/missoes.py
from bson import ObjectId
from modules.player.core import users_collection

# ==========================================
# 📜 CATÁLOGO DE MISSÕES DO REINO DE ELDORA
# ==========================================
# modules/missoes.py

QUESTS_DATA = {
    # Jornada inicial de Varek: as escolhas registram sinais de comportamento,
    # sem bloquear nenhuma classe nem alterar o combate atual.
    "q1_varek_recruta": {
        "titulo": "O Primeiro Dever",
        "npc": "varek",
        "level_req": 1,
        "conclusao_nivel": 2,
        "pre_req": None,
        "objetivo": "Slimes estão invadindo as hortas perto da Capital. Derrote 5 Slimes Verdes na Pradaria, alcance o Nível 2 e volte ao Capitão Varek.",
        "regiao_objetivo": "pradaria_inicial",
        "regiao_nome": "Pradaria Inicial",
        "req_itens": {},
        "req_abates": {"slime_verde": 5},
        "nomes_abates": {"slime_verde": "Slime Verde"},
        "recompensas": {"gold": 100},
        "escolhas": [
            {"id": "proteger", "titulo": "Proteger os moradores", "descricao": "Priorizar quem está perto do perigo. Prêmio extra: 3 Poções de Cura Leve.", "sinais": {"protecao": 1, "compaixao": 1}, "recompensas": {"itens": {"pocao_cura_leve": 3}}},
            {"id": "investigar", "titulo": "Observar as criaturas", "descricao": "Entender a ameaça antes de agir. Prêmio extra: 60 de XP.", "sinais": {"curiosidade": 1, "prudencia": 1}, "recompensas": {"xp": 60}},
            {"id": "avancar", "titulo": "Ir direto ao combate", "descricao": "Enfrentar o risco sem hesitar. Prêmio extra: 60 de ouro.", "sinais": {"coragem": 1, "determinacao": 1}, "recompensas": {"gold": 60}},
        ],
        "fala_aceite": "Varek anotou sua decisão. Entre o ruído da pradaria e o som distante das criaturas, você ouve um sussurro: ‘Ainda há alguém…’. Quando olha ao redor, não há ninguém ali.",
        "fala_conclusao": "Você voltou mais experiente. Ao entregar o relatório, o sussurro retorna: ‘A estrada guarda os que ficaram para trás’. Varek não ouviu nada. Ele paga sua recompensa."
    },
    "q2_varek_defesas": {
        "titulo": "As Defesas da Fronteira",
        "npc": "varek",
        "level_req": 2,
        "conclusao_nivel": 4,
        "pre_req": "q1_varek_recruta",
        "objetivo": "A estrada da caravana precisa estar livre. Derrote 4 Slimes Azuis e 4 Slimes Venenosos na Pradaria, alcance o Nível 4 e retorne ao Capitão Varek.",
        "regiao_objetivo": "pradaria_inicial",
        "regiao_nome": "Pradaria Inicial",
        "req_itens": {},
        "req_abates": {"slime_azul": 4, "slime_venenoso": 4},
        "nomes_abates": {"slime_azul": "Slime Azul", "slime_venenoso": "Slime Venenoso"},
        "recompensas": {"gold": 150},
        "escolhas": [
            {"id": "barricada", "titulo": "Reforçar as barricadas", "descricao": "Manter a rota segura para os moradores. Prêmio extra: 4 Poções de Cura Leve.", "sinais": {"protecao": 1, "dever": 1}, "recompensas": {"itens": {"pocao_cura_leve": 4}}},
            {"id": "rastrear", "titulo": "Rastrear a ameaça", "descricao": "Procurar de onde vêm as feras. Prêmio extra: 120 de XP.", "sinais": {"curiosidade": 1, "prudencia": 1}, "recompensas": {"xp": 120}},
            {"id": "patrulhar", "titulo": "Patrulhar a linha de frente", "descricao": "Conter o perigo onde ele aparecer. Prêmio extra: 100 de ouro.", "sinais": {"coragem": 1, "dever": 1}, "recompensas": {"gold": 100}},
        ],
        "fala_aceite": "Varek registrou sua prioridade. Naquela noite, uma voz desconhecida murmura: ‘A caravana… não deixem a estrada em silêncio’. O som desaparece antes que encontre sua origem.",
        "fala_conclusao": "A fronteira resistiu enquanto você amadurecia. No silêncio que sucede a conversa, a voz retorna: ‘A caravana guarda uma alma’. Varek não percebe o sussurro; ele reconhece sua disciplina e paga a recompensa."
    },
    "q3_varek_provacao": {
        "titulo": "O Sinal da Caravana",
        "npc": "varek",
        "level_req": 4,
        "conclusao_nivel": 5,
        "pre_req": "q2_varek_defesas",
        "objetivo": "Proteja o viajante na Pradaria: derrote os 3 Goblins Batedores antes que a caravana seja destruída. Alcance o Nível 5 e volte ao Capitão Varek.",
        "req_itens": {},
        "req_abates_evento": 3,
        "nome_abates_evento": "Goblin Batedor",
        "recompensas": {"gold": 250},
        "escolhas": [
            {"id": "resgatar", "titulo": "Priorizar os viajantes", "descricao": "A vida de quem está na caravana vem primeiro. Prêmio extra: 5 Poções de Cura Leve.", "sinais": {"compaixao": 1, "protecao": 1}, "recompensas": {"itens": {"pocao_cura_leve": 5}}},
            {"id": "conter", "titulo": "Conter a ameaça", "descricao": "Impedir que a emboscada alcance a estrada e a cidade. Prêmio extra: 150 de ouro.", "sinais": {"coragem": 1, "dever": 1}, "recompensas": {"gold": 150}},
            {"id": "planejar", "titulo": "Avaliar o terreno", "descricao": "Procurar uma forma segura de ajudar os sobreviventes. Prêmio extra: 200 de XP.", "sinais": {"prudencia": 1, "curiosidade": 1}, "recompensas": {"xp": 200}},
        ],
        "decisoes_finais": {
            "alma_guardiao": {
                "pergunta": "Quando os últimos goblins caem, uma presença pálida surge junto à estrada. A voz parece vir de alguém que protegeu a caravana: ‘Não consigo encontrar o caminho’. O que você faz?",
                "escolhas": [
                    {"id": "libertar", "titulo": "Ajudar a alma a partir", "descricao": "Agradecer sua proteção e deixá-la seguir em paz.", "sinais": {"compaixao": 1, "dever": 1}},
                    {"id": "ignorar", "titulo": "Voltar aos sobreviventes", "descricao": "A prioridade agora é garantir que os vivos estejam seguros.", "sinais": {"protecao": 1}},
                    {"id": "escutar", "titulo": "Escutar o que ela tenta dizer", "descricao": "Permanecer diante da presença e ouvir seu aviso.", "sinais": {"vinculo_espiritual": 1, "curiosidade": 1}}
                ]
            },
            "foco_espiritual": {
                "pergunta": "A presença aponta para um foco espiritual preso sob os destroços. Sua energia perturba os sobreviventes, mas também mantém a alma ligada à estrada. Qual será seu destino?",
                "escolhas": [
                    {"id": "selar", "titulo": "Selar o foco", "descricao": "Conter a energia para proteger os vivos e deixar a alma descansar.", "sinais": {"protecao": 1, "dever": 1}},
                    {"id": "destruir", "titulo": "Destruir o foco", "descricao": "Encerrar o perigo de forma definitiva.", "sinais": {"coragem": 1, "determinacao": 1}},
                    {"id": "acolher", "titulo": "Acolher as vozes", "descricao": "Aceitar ouvir os mortos e assumir a responsabilidade por esse vínculo.", "sinais": {"vinculo_espiritual": 1, "compaixao": 1}}
                ]
            }
        },
        "fala_aceite": "Varek anotou sua decisão. Ao se afastar, um sussurro atravessa o vento: ‘A estrada… ajude-nos’. A caravana aguarda na Pradaria.",
        "fala_conclusao": "Varek registra o que você fez na estrada. Por um instante, a sombra de uma figura acompanha você — e então desaparece. Agora, apresente-se à Arquimaga Selene."
    },
    # 1. O Despertar (Nível 5)
    "q4_selene_classe": {
        "titulo": "O Despertar da Centelha",
        "npc": "selene_arquimaga",
        "level_req": 5,
        "pre_req": "q3_varek_provacao",
        "objetivo": "Fale com Selene. As escolhas feitas na Pradaria podem revelar uma ressonância que ela nunca viu antes.",
        "req_itens": {},
        "recompensas": {"gold": 200, "itens": {"pocao_cura_leve": 5, "pocao_mana_leve": 3}}
    },

    ## 2. A Forja do Destino (Nível 7)
    "q5_thorek_profissao": {
        "titulo": "A Voz do Aço e da Terra",
        "npc": "thorek_mestre",
        "level_req": 7,
        "pre_req": "q4_selene_classe",
        "objetivo": "Escolha um ofício com Thorek, receba sua ferramenta inicial e depois volte para prestar contas.",
        "req_itens": {},
        "exige_profissao": True,
        "recompensas": {"xp": 300, "gold": 200}
    },

    # 3. O SELO DO GRIMÓRIO (Nível 17 - A LONGA JORNADA)
    "q6_selene_grimorio": {
        "titulo": "A Provação do Conhecimento Proibido",
        "npc": "selene_arquimaga",
        "level_req": 17,
        "pre_req": "q5_thorek_profissao",
        "requires_profession": True,
        "objetivo": "Sobreviva à Floresta Sombria. Traga 10 Ectoplasmas e 10 Couros de Lobo Alfa para Selene.",
        "req_itens": {"ectoplasma": 10, "couro_de_lobo_alfa": 10},
        "recompensas": {"xp": 1000, "gold": 500} # A Skill será injetada via npc.py
    },
    
    # 4. O RECONHECIMENTO DA CAPITAL (Nível 20)
    "q7_selene_guildas": {
        "titulo": "O Reconhecimento da Capital",
        "npc": "selene_arquimaga",
        "level_req": 20,
        "pre_req": "q6_selene_grimorio",

        "objetivo": (
            "Possuir um Grimório não faz de você um aventureiro reconhecido. "
            "Viaje até a Pedreira de Granito e prove que sabe controlar "
            "o poder que despertou. Derrote 3 Kobolds Escavadores, "
            "2 Golens de Pedra Pequenos e 1 Gárgula de Vigia."
        ),

        "regiao_objetivo": "pedreira_granito",
        "regiao_nome": "Pedreira de Granito",

        "req_itens": {},

        "req_abates": {
            "kobold_escavador": 3,
            "golem_de_pedra_pequeno": 2,
            "gargula_de_vigia": 1,
        },

        "nomes_abates": {
            "kobold_escavador": "Kobold Escavador",
            "golem_de_pedra_pequeno": "Golem de Pedra Pequeno",
            "gargula_de_vigia": "Gárgula de Vigia",
        },

        "recompensas": {
            "xp": 2000,
            "gold": 1500,
            "itens": {
                "carta_recomendacao": 1
            }
        }
    },

    # Rota universal: quem não revelou a Centelha na caravana pode encontrar
    # o caminho do Necromante depois de concluir a jornada da Capital.
    "q8_selene_eco_das_catacumbas": {
        "titulo": "O Eco das Catacumbas",
        "opcional": True,
        "npc": "selene_arquimaga",
        "level_req": 25,
        "pre_req": "q7_selene_guildas",
        "objetivo": (
            "Volte às Catacumbas do Rei Caído. Derrote o Rei Caído e traga "
            "10 Ectoplasmas para que Selene possa conduzir o ritual de despertar."
        ),
        "regiao_objetivo": "dungeon_01",
        "regiao_nome": "Catacumbas do Rei Caído",
        "req_itens": {"ectoplasma": 10},
        "req_abates_evento": 1,
        "nome_abates_evento": "Rei Caído",
        "recompensas": {"xp": 2500, "gold": 1800},
        "fala_aceite": "Selene reconhece o eco que você trouxe das Catacumbas. ‘O Rei Caído guarda uma alma que não se rendeu à morte. Enfrente-o e traga o Ectoplasma; então veremos se sua Centelha pode suportar esse vínculo.’",
        "fala_conclusao": "Quando o Rei Caído enfim repousa, os ecos se unem ao redor de Selene. ‘Você não forçou as almas a obedecer; ofereceu a elas um propósito.’ O ritual abre o caminho do Necromante. A decisão de atravessá-lo agora pertence a você."
    },

    # ==========================================================
    # ATO I (complemento): os ecos começam a se mover (nv 11)
    # Missão de Varek que preenche o intervalo entre o ofício
    # (nv 7) e o Grimório (nv 17). Não bloqueia a linha de Selene.
    # ==========================================================
    "q5b_varek_ecos_floresta": {
        "secundaria": True,
        "titulo": "Ecos sob as Árvores",
        "npc": "varek",
        "level_req": 11,
        "pre_req": "q5_thorek_profissao",
        "objetivo": (
            "Batedores relatam espectros caminhando para o norte, na direção da Capital, "
            "e xamãs goblins tentando prendê-los em totens. Vá à Floresta Sombria, "
            "derrote 8 Espectros do Bosque e 4 Xamãs Goblins e volte ao Capitão Varek."
        ),
        "regiao_objetivo": "floresta_sombria",
        "regiao_nome": "Floresta Sombria",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"espectro_do_bosque": 8, "xama_goblin": 4},
        "nomes_abates": {"espectro_do_bosque": "Espectro do Bosque", "xama_goblin": "Xamã Goblin"},
        "recompensas": {"xp": 1200, "gold": 400},
        "escolhas": [
            {"id": "proteger_trilha", "titulo": "Proteger a trilha dos lenhadores", "descricao": "Os vivos que trabalham na floresta vêm primeiro.", "sinais": {"protecao": 1, "dever": 1}},
            {"id": "seguir_espectros", "titulo": "Seguir o rastro dos espectros", "descricao": "Descobrir para onde eles estão indo.", "sinais": {"curiosidade": 1, "vinculo_espiritual": 1}},
            {"id": "quebrar_totens", "titulo": "Quebrar os totens dos xamãs", "descricao": "Ninguém deveria aprisionar os mortos.", "sinais": {"coragem": 1, "compaixao": 1}},
        ],
        "fala_aceite": "Varek abre um mapa manchado de cera. ‘Todos os espectros andam na mesma direção: a Capital. Fantasmas não fazem isso, recruta. Algo os está chamando.’",
        "fala_conclusao": "Quando o último totem cai, um espectro para diante de você e aponta para o norte, onde brilha o Cristal de Mana da Capital. Ele some antes de dizer qualquer coisa. Varek anota tudo e paga sua recompensa, sem saber explicar o que você viu."
    },

    # ==========================================================
    # ATO I (roteiro v2): missões que fecham os buracos de nível
    # ==========================================================
    "q5a_varek_coroa_das_gosmas": {
        "secundaria": True,
        "titulo": "A Coroa das Gosmas",
        "npc": "varek",
        "level_req": 8,
        "pre_req": "q5_thorek_profissao",
        "objetivo": (
            "Um mercador da caravana perdeu um fragmento de cristal na Pradaria, e o Rei Slime "
            "o engoliu. Desde então ele cresce e os slimes ao redor ficam agitados. "
            "Derrote o Rei Slime e recupere o fragmento para o Capitão Varek."
        ),
        "regiao_objetivo": "pradaria_inicial",
        "regiao_nome": "Pradaria Inicial",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"rei_slime": 1, "slime_escuridao": 3},
        "nomes_abates": {"rei_slime": "Rei Slime", "slime_escuridao": "Slime da Escuridão"},
        "recompensas": {"xp": 600, "gold": 300, "itens": {"pocao_cura_leve": 3}},
        "fala_aceite": "Varek bate na mesa. ‘Um slime com coroa engolindo cristais. Eu queria estar brincando, recruta. Traga esse fragmento antes que a Pradaria inteira vire gosma.’",
        "fala_conclusao": "O fragmento ainda está quente quando você o tira da gosma. Ao segurá-lo, você ouve dezenas de vozes ao mesmo tempo, todas pedindo para voltar para casa. Varek embrulha o fragmento num pano. ‘A Arquimaga precisa ver isso.’"
    },
    "q5c_selene_tumulos_sem_nome": {
        "secundaria": True,
        "titulo": "Túmulos sem Nome",
        "npc": "selene_arquimaga",
        "level_req": 14,
        "pre_req": "q5_thorek_profissao",
        "objetivo": (
            "Selene estudou o fragmento e ele aponta para o coração da Floresta Sombria. "
            "Lá, Ents Jovens guardam túmulos sem nome, e Lobos Alfa rondam as pedras. "
            "Derrote 5 Ents Jovens e 3 Lobos Alfa para chegar aos túmulos."
        ),
        "regiao_objetivo": "floresta_sombria",
        "regiao_nome": "Floresta Sombria",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"ent_jovem": 5, "lobo_alfa": 3},
        "nomes_abates": {"ent_jovem": "Ent Jovem", "lobo_alfa": "Lobo Alfa"},
        "recompensas": {"xp": 1800, "gold": 600},
        "fala_aceite": "Selene gira o fragmento entre os dedos e fica pálida por um instante. ‘Ele reage como uma bússola. Vá até onde ele aponta e me diga o que encontrar. Só isso.’",
        "fala_conclusao": "Os túmulos são centenas, todos sem nome, cobertos por raízes. Os Ents não atacavam viajantes: protegiam os mortos de quem quisesse apagá-los. Quando você conta a Selene, ela guarda o fragmento numa caixa de chumbo e muda de assunto."
    },
    "q7b_varek_muralhas_de_lapides": {
        "titulo": "Muralhas de Lápides",
        "npc": "varek",
        "level_req": 22,
        "pre_req": "q7_selene_guildas",
        "objetivo": (
            "Os kobolds cavaram fundo demais na Pedreira e expuseram blocos gravados com nomes. "
            "São lápides, iguais às pedras das muralhas da Capital. Derrote 3 Basiliscos Jovens "
            "e 4 Gárgulas de Vigia que guardam a escavação e veja aonde o buraco leva."
        ),
        "regiao_objetivo": "pedreira_granito",
        "regiao_nome": "Pedreira de Granito",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"basilisco_jovem": 3, "gargula_de_vigia": 4},
        "nomes_abates": {"basilisco_jovem": "Basilisco Jovem", "gargula_de_vigia": "Gárgula de Vigia"},
        "recompensas": {"xp": 2600, "gold": 1200},
        "fala_aceite": "Varek passa a mão na muralha do quartel. ‘Trinta anos encostado nesta pedra e nunca reparei nas letras. Descubra de onde vieram, e por que alguém construiu uma cidade com túmulos.’",
        "fala_conclusao": "No fundo da escavação há uma porta com uma coroa partida ao meio. O túnel desce até as Catacumbas do Rei Caído. As muralhas de Eldora foram erguidas com as lápides do povo enterrado ali. Varek fica em silêncio. ‘Então vamos ouvir o que esse rei tem a dizer.’"
    },
    "q7c_varek_ultima_palavra": {
        "titulo": "A Última Palavra do Rei",
        "npc": "varek",
        "level_req": 24,
        "pre_req": "q7b_varek_muralhas_de_lapides",
        "objetivo": (
            "Desça às Catacumbas pela porta da Pedreira e enfrente o Rei Caído. "
            "Volte ao Capitão Varek com o que ele disser antes de cair."
        ),
        "regiao_objetivo": "dungeon_01",
        "regiao_nome": "Catacumbas do Rei Caído",
        "req_itens": {},
        "req_abates_evento": 1,
        "nome_abates_evento": "Rei Caído",
        "evento_rei_caido": True,
        "recompensas": {"xp": 3500, "gold": 2000},
        "fala_aceite": "Varek aperta seu ombro. ‘Reis mortos não costumam falar. Se este falar, quero cada palavra.’",
        "fala_conclusao": "Antes de desaparecer, o Rei Caído encara você: ‘Fui traído pela coroa que vocês servem’. Varek escuta o relato inteiro sem interromper. ‘Servi essa coroa a vida toda. Se isso for verdade, preciso saber.’ Ato I concluído."
    },

    # ==========================================================
    # ATO II: A COROA PARTIDA (nv 25 a 45)
    # Campos de Linho e Pico do Grifo. Começa depois do
    # Reconhecimento da Capital (q7), e não do ritual opcional
    # do Necromante (q8), para que todas as classes sigam a história.
    # ==========================================================
    "q9_varek_palavras_do_rei": {
        "titulo": "As Palavras de um Rei Morto",
        "npc": "varek",
        "level_req": 25,
        "pre_req": "q7c_varek_ultima_palavra",
        "objetivo": (
            "A última frase do Rei Caído não sai da sua cabeça: "
            "‘Fui traído pela coroa que vocês servem’. Nos Campos de Linho, as banshees "
            "dizem o mesmo. Derrote 6 Banshees dos Campos e 6 Espantalhos Vivos e descubra "
            "quem eles foram em vida."
        ),
        "regiao_objetivo": "campos_linho",
        "regiao_nome": "Campos de Linho",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"banshee_dos_campos": 6, "espantalho_vivo": 6},
        "nomes_abates": {"banshee_dos_campos": "Banshee dos Campos", "espantalho_vivo": "Espantalho Vivo"},
        "recompensas": {"xp": 4000, "gold": 2000},
        "escolhas": [
            {"id": "lealdade", "titulo": "Defender a coroa", "descricao": "Palavras de um morto não provam nada contra Eldora.", "sinais": {"dever": 1, "determinacao": 1}},
            {"id": "verdade", "titulo": "Buscar a verdade", "descricao": "Se houve traição, ela precisa ser conhecida.", "sinais": {"curiosidade": 1, "prudencia": 1}},
            {"id": "piedade", "titulo": "Ouvir os mortos", "descricao": "Quem sofre tanto merece ser escutado.", "sinais": {"compaixao": 1, "vinculo_espiritual": 1}},
        ],
        "fala_aceite": "Varek fala baixo, longe dos guardas. ‘Servi a coroa a vida inteira. Não acredito em fantasmas acusando reis. Mas quero ter certeza. Vá aos Campos e me traga a verdade, seja ela qual for.’",
        "fala_conclusao": "Entre os espantalhos você encontra pedaços de tecido com um brasão que não existe mais: uma coroa partida ao meio, o símbolo do Rei Eskel. Os mortos dos Campos eram camponeses do reino dele. Varek fica muito tempo olhando o brasão. ‘Esse reino foi apagado dos livros. Por quê?’"
    },
    "q10_selene_linho_e_cinzas": {
        "titulo": "Linho e Cinzas",
        "npc": "selene_arquimaga",
        "level_req": 28,
        "pre_req": "q9_varek_palavras_do_rei",
        "objetivo": (
            "Selene quer entender a maldição dos Campos. Os Lobisomens Camponeses foram "
            "pessoas comuns, e os Vermes de Seda se alimentam do linho amaldiçoado. "
            "Derrote 8 Lobisomens Camponeses e 6 Vermes de Seda nos Campos de Linho."
        ),
        "regiao_objetivo": "campos_linho",
        "regiao_nome": "Campos de Linho",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"lobisomem_campones": 8, "verme_de_seda": 6},
        "nomes_abates": {"lobisomem_campones": "Lobisomem Camponês", "verme_de_seda": "Verme de Seda"},
        "recompensas": {"xp": 5500, "gold": 2400},
        "fala_aceite": "Selene examina o brasão da coroa partida e o devolve rápido demais. ‘Maldições antigas se espalham pelo solo. Interrompa o ciclo dos lobisomens antes que ele chegue à Pradaria. Sobre esse brasão… não comente com ninguém por enquanto.’",
        "fala_conclusao": "Com a maldição enfraquecida, o linho volta a crescer claro. Selene agradece, mas evita seu olhar. Ao sair da torre, você percebe que o Cristal de Mana pulsa mais forte toda vez que um espírito dos Campos se dissolve."
    },
    "q11_varek_registro_apagado": {
        "titulo": "O Registro Apagado",
        "npc": "varek",
        "level_req": 31,
        "pre_req": "q10_selene_linho_e_cinzas",
        "objetivo": (
            "Um velho moleiro guardou o último registro do reino de Eskel no alto do moinho, "
            "mas os Pássaros Roc Gigantes fizeram ninho ali e os Gnomos de Jardim espalharam "
            "as páginas pelos Campos. Derrote 4 Pássaros Roc Gigantes e 6 Gnomos de Jardim Travessos."
        ),
        "regiao_objetivo": "campos_linho",
        "regiao_nome": "Campos de Linho",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"passaro_roc_gigante": 4, "gnomo_de_jardim_travesso": 6},
        "nomes_abates": {"passaro_roc_gigante": "Pássaro Roc Gigante", "gnomo_de_jardim_travesso": "Gnomo de Jardim Travesso"},
        "recompensas": {"xp": 7000, "gold": 2800},
        "escolhas": [
            {"id": "entregar_varek", "titulo": "Confiar o registro a Varek", "descricao": "Ele saberá o que fazer com a verdade.", "sinais": {"dever": 1, "protecao": 1}},
            {"id": "guardar", "titulo": "Guardar o registro consigo", "descricao": "Ninguém deve controlar essa história antes de você entendê-la.", "sinais": {"prudencia": 1, "determinacao": 1}},
            {"id": "ler_em_voz_alta", "titulo": "Ler os nomes dos mortos", "descricao": "Os esquecidos merecem ser lembrados.", "sinais": {"compaixao": 1, "vinculo_espiritual": 1}},
        ],
        "fala_aceite": "Varek entrega um mapa com o moinho marcado. ‘Se esse registro existe, é a única prova que vai sobrar. Traga as páginas antes que os bichos as destruam.’",
        "fala_conclusao": "As páginas contam que, há trezentos anos, os fundadores de Eldora abriram as portas de Valdhar, a capital de Eskel, durante a noite. O povo de Eskel não morreu em batalha: foi levado até um cristal e nunca mais saiu. Os últimos navios de Valdhar partiram para o oeste, além do Mar das Brumas, levando a rainha. A última linha diz: ‘O conselheiro Malvoren jurou que voltaria pelas fendas do mundo’."
    },
    "q12_thorek_estrada_antiga": {
        "titulo": "Asas sobre a Estrada Antiga",
        "npc": "thorek_mestre",
        "level_req": 35,
        "pre_req": "q11_varek_registro_apagado",
        "objetivo": (
            "A estrada esquecida para Valdhar sobe pelo Pico do Grifo. Thorek quer ver as "
            "marcas de ferro cravadas na rocha, mas as Harpias Saqueadoras e os Grifos Jovens "
            "atacam qualquer um que suba. Derrote 8 Harpias Saqueadoras e 4 Grifos Jovens."
        ),
        "regiao_objetivo": "pico_grifo",
        "regiao_nome": "Pico do Grifo",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"harpia_saqueadora": 8, "grifo_jovem": 4},
        "nomes_abates": {"harpia_saqueadora": "Harpia Saqueadora", "grifo_jovem": "Grifo Jovem"},
        "recompensas": {"xp": 8500, "gold": 3200},
        "fala_aceite": "Thorek cruza os braços. ‘Varek me mostrou o registro. Se houve correntes, houve ferreiros. E eu conheço cada marca de forja deste reino. Abra caminho no Pico e eu leio a pedra.’",
        "fala_conclusao": "Nas rochas do Pico, Thorek encontra anéis de ferro com a marca do seu próprio clã. Ele fica em silêncio por muito tempo. ‘Meus ancestrais forjaram as correntes que arrastaram aquele povo. Isso aconteceu perto da Forja Abandonada, além da Mina de Ferro.’"
    },
    "q13_varek_oferta_do_arauto": {
        "titulo": "A Oferta do Arauto",
        "npc": "varek",
        "level_req": 39,
        "pre_req": "q12_thorek_estrada_antiga",
        "objetivo": (
            "Uma fenda se abriu perto do ninho no alto do Pico, e os Corvos Carniceiros e "
            "Elementais do Ar se agitam ao redor dela. Derrote 6 Corvos Carniceiros Gigantes "
            "e 5 Elementais do Ar Menores para alcançar a fenda."
        ),
        "regiao_objetivo": "pico_grifo",
        "regiao_nome": "Pico do Grifo",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"corvo_carniceiro_gigante": 6, "elemental_do_ar_menor": 5},
        "nomes_abates": {"corvo_carniceiro_gigante": "Corvo Carniceiro Gigante", "elemental_do_ar_menor": "Elemental do Ar Menor"},
        "recompensas": {"xp": 11000, "gold": 3600},
        "escolhas": [
            {"id": "ouvir_malvoren", "titulo": "Ouvir o que ele tem a dizer", "descricao": "Entender o inimigo antes de julgá-lo.", "sinais": {"curiosidade": 1, "vinculo_espiritual": 1}},
            {"id": "recusar_malvoren", "titulo": "Recusar qualquer acordo", "descricao": "Quem abre fendas no mundo não é aliado.", "sinais": {"dever": 1, "protecao": 1}},
            {"id": "enfrentar_malvoren", "titulo": "Atacar antes que ele fale", "descricao": "Não dar tempo para uma armadilha.", "sinais": {"coragem": 1, "determinacao": 1}},
        ],
        "fala_aceite": "Varek aperta o cabo da espada. ‘Fendas, como no registro. Se o tal conselheiro voltou, quero saber o que ele quer. Vá, mas volte vivo.’",
        "fala_conclusao": "Na beira da fenda surge uma figura envolta em sombra: Malvoren, o Arauto. ‘Eldora vive da dor do meu povo. Cada luz da Capital queima com uma alma presa no Cristal. Me ajude a quebrá-lo e os mortos descansarão.’ Ele some antes da sua resposta. Varek ouve o relato pálido. ‘Precisamos falar com Selene. Agora.’"
    },
    "q14_selene_o_que_ela_guardava": {
        "titulo": "O Que a Arquimaga Guardava",
        "npc": "selene_arquimaga",
        "level_req": 43,
        "pre_req": "q13_varek_oferta_do_arauto",
        "conclusao_nivel": 45,
        "objetivo": (
            "Selene só aceita falar depois de proteger o ninho do Pico, onde a energia da fenda "
            "está deformando as criaturas. Derrote 3 Wyverns Filhotes e 1 Abelha Gigante Rainha, "
            "alcance o Nível 45 e volte à Arquimaga."
        ),
        "regiao_objetivo": "pico_grifo",
        "regiao_nome": "Pico do Grifo",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"wyvern_filhote": 3, "abelha_gigante_rainha": 1},
        "nomes_abates": {"wyvern_filhote": "Wyvern Filhote", "abelha_gigante_rainha": "Abelha Gigante Rainha"},
        "recompensas": {"xp": 14000, "gold": 4500},
        "fala_aceite": "Selene fecha a porta da torre. ‘Você merece a verdade, e vai ouvi-la. Mas primeiro feche o que a fenda está deformando no Pico. Se Malvoren usar aquele ninho, a Capital terá wyverns nos muros.’",
        "fala_conclusao": "Selene confessa: a ordem dela guarda o Cristal desde a fundação de Eldora, e ela sempre soube das almas presas. ‘Eu achava que era o preço da paz. Mas a ordem esconde mais alguma coisa, e nem eu sei o quê. As respostas estão onde o Cristal foi arrancado da terra: na Mina de Ferro.’ Ato II concluído."
    },
    # ==========================================================
    # ATO III: O CORAÇÃO DE FERRO (nv 45 a 65)
    # Mina de Ferro (3 andares, já com mapa) e Forja Abandonada
    # (ainda sem mapa: fica "em breve" até ganhar spawns).
    # ==========================================================
    "q15_thorek_veio_do_cristal": {
        "titulo": "O Veio do Cristal",
        "npc": "thorek_mestre",
        "level_req": 45,
        "pre_req": "q14_selene_o_que_ela_guardava",
        "objetivo": (
            "Selene disse que o Cristal foi tirado da Mina de Ferro. Thorek quer ver o veio "
            "com os próprios olhos, mas Kobolds Capatazes tomaram as galerias e os Morcegos das "
            "Minas atacam quem leva tochas. Derrote 4 Kobolds Capatazes e 6 Morcegos das Minas."
        ),
        "regiao_objetivo": "mina_ferro",
        "regiao_nome": "Mina de Ferro",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"kobold_capataz": 4, "morcego_das_minas": 6},
        "nomes_abates": {"kobold_capataz": "Kobold Capataz", "morcego_das_minas": "Morcego das Minas"},
        "recompensas": {"xp": 15000, "gold": 5000},
        "fala_aceite": "Thorek amarra o avental e pega a lanterna mais velha da forja. ‘Meu avô dizia que essa mina tinha um coração. Achei que era jeito de falar. Abra caminho e eu leio a rocha.’",
        "fala_conclusao": "No fim da galeria há uma cavidade perfeita, com o formato do Cristal. Thorek passa a mão na pedra e franze a testa. ‘Isso não foi escavado. A rocha cresceu em volta dele. O Cristal não nasceu aqui, recruta. Alguém o enterrou aqui, muito antes de existir Eldora.’"
    },
    "q16_selene_mineiros_sem_descanso": {
        "titulo": "Mineiros sem Descanso",
        "npc": "selene_arquimaga",
        "level_req": 48,
        "pre_req": "q15_thorek_veio_do_cristal",
        "objetivo": (
            "No Coração da Mina, o terceiro andar, os Fantasmas de Mineiro repetem o mesmo trabalho "
            "há trezentos anos. Nos andares de cima, os Slimes de Ferrugem corroem as escoras que "
            "seguram o caminho até eles. Derrote 5 Slimes de Ferrugem e 5 Fantasmas de Mineiro."
        ),
        "regiao_objetivo": "mina_ferro",
        "regiao_nome": "Mina de Ferro (andares 1 a 3)",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"fantasma_de_mineiro": 5, "slime_de_ferrugem": 5},
        "nomes_abates": {"fantasma_de_mineiro": "Fantasma de Mineiro", "slime_de_ferrugem": "Slime de Ferrugem"},
        "recompensas": {"xp": 17000, "gold": 5500},
        "escolhas": [
            {"id": "libertar_mineiros", "titulo": "Libertar os mineiros", "descricao": "Eles já trabalharam tempo demais.", "sinais": {"compaixao": 1, "vinculo_espiritual": 1}},
            {"id": "registrar_nomes", "titulo": "Registrar o nome de cada um", "descricao": "Ninguém mais será apagado da história.", "sinais": {"dever": 1, "curiosidade": 1}},
            {"id": "selar_galeria", "titulo": "Selar a galeria", "descricao": "Proteger o resto da mina antes de tudo.", "sinais": {"protecao": 1, "prudencia": 1}},
        ],
        "fala_aceite": "Selene fala sem levantar os olhos dos papéis. ‘Os mineiros que acharam o Cristal nunca saíram da mina. A ordem diz que foi um desabamento. Desça até o Coração da Mina e veja se foi mesmo.’",
        "fala_conclusao": "Quando os fantasmas se acalmam, um deles entrega a você um selo de cera com o símbolo da ordem de Selene: a ordem que trancou os mineiros lá dentro para guardar o segredo. Selene reconhece o selo e fica muito tempo calada. ‘Foi a assinatura da primeira Arquimaga. Minha mestra herdou essa culpa, e eu também.’"
    },
    "q17_varek_selo_mais_antigo": {
        "titulo": "O Selo Mais Antigo",
        "npc": "varek",
        "level_req": 52,
        "pre_req": "q16_selene_mineiros_sem_descanso",
        "conclusao_nivel": 55,
        "objetivo": (
            "Atrás da cavidade do Cristal existe uma parede gravada numa língua que ninguém em Eldora "
            "conhece. Caranguejos de Rocha fizeram ninho nas fendas e Trolls da Caverna guardam o "
            "Coração da Mina. Derrote 6 Caranguejos de Rocha e 2 Trolls da Caverna, alcance o "
            "Nível 55 e leve o que encontrar ao Capitão Varek."
        ),
        "regiao_objetivo": "mina_ferro",
        "regiao_nome": "Mina de Ferro: Galerias Fundas e Coração da Mina",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"caranguejo_de_rocha": 6, "troll_da_caverna": 2},
        "nomes_abates": {"caranguejo_de_rocha": "Caranguejo de Rocha", "troll_da_caverna": "Troll da Caverna"},
        "recompensas": {"xp": 20000, "gold": 6500},
        "fala_aceite": "Varek desenrola um pergaminho em branco e um pedaço de carvão. ‘Copie cada risco daquela parede. Se o Cristal é mais velho que a coroa, quero saber quem o trouxe.’",
        "fala_conclusao": "Os desenhos mostram navios chegando pelo mar, fugindo de uma escuridão que engole o horizonte. O povo dos navios enterrou o Cristal na montanha e escreveu: ‘Enquanto houver guardiões, a escuridão dormirá’. Abaixo, há uma porta de ferro com a marca do clã de Thorek, que leva à Forja Abandonada. Varek respira fundo. ‘O Cristal não é uma fonte de magia, é uma tranca. Então o que ele está trancando?’"
    },
    "q18_thorek_bigorna_das_correntes": {
        "titulo": "A Bigorna das Correntes",
        "npc": "thorek_mestre",
        "level_req": 55,
        "pre_req": "q17_varek_selo_mais_antigo",
        "objetivo": (
            "A porta de ferro da Mina leva à Forja Abandonada, onde os ancestrais de Thorek "
            "trabalharam. Golens de Ferro Incompletos e Autômatos com Defeito ainda cumprem ordens "
            "antigas. Derrote 6 Golens de Ferro Incompletos e 4 Autômatos com Defeito."
        ),
        "regiao_objetivo": "forja_abandonada",
        "regiao_nome": "Forja Abandonada",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"golem_de_ferro_incompleto": 6, "automato_com_defeito": 4},
        "nomes_abates": {"golem_de_ferro_incompleto": "Golem de Ferro Incompleto", "automato_com_defeito": "Autômato com Defeito"},
        "recompensas": {"xp": 24000, "gold": 7000},
        "fala_aceite": "Thorek fica parado diante da porta com a marca do clã. ‘Prometi a mim mesmo que nunca entraria aí. Vamos juntos.’",
        "fala_conclusao": "No centro da forja está a bigorna onde as correntes do Cristal foram batidas. Ainda há elos frios presos a ela, cada um gravado com um nome do povo de Valdhar. Thorek se ajoelha e lê os nomes em voz baixa, um por um."
    },
    "q19_thorek_ferreiros_fantasmas": {
        "titulo": "Ferreiros Fantasmas",
        "npc": "thorek_mestre",
        "level_req": 59,
        "pre_req": "q18_thorek_bigorna_das_correntes",
        "objetivo": (
            "Os Anões Ferreiros Fantasmas, ancestrais de Thorek, não deixam ninguém tocar na "
            "bigorna, e as Salamandras de Fogo alimentam as fornalhas que eles nunca apagaram. "
            "Derrote 5 Anões Ferreiros Fantasmas e 5 Salamandras de Fogo."
        ),
        "regiao_objetivo": "forja_abandonada",
        "regiao_nome": "Forja Abandonada",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"anao_ferreiro_fantasma": 5, "salamandra_de_fogo": 5},
        "nomes_abates": {"anao_ferreiro_fantasma": "Anão Ferreiro Fantasma", "salamandra_de_fogo": "Salamandra de Fogo"},
        "recompensas": {"xp": 28000, "gold": 7500},
        "escolhas": [
            {"id": "reforjar", "titulo": "Reforjar as correntes", "descricao": "Correntes mais fortes seguram o selo por mais tempo.", "sinais": {"dever": 1, "prudencia": 1}},
            {"id": "quebrar", "titulo": "Quebrar as correntes", "descricao": "Nenhum selo justifica prender inocentes.", "sinais": {"compaixao": 1, "coragem": 1}},
            {"id": "guardar_elos", "titulo": "Guardar os elos com os nomes", "descricao": "Decidir depois, sem apagar quem eles foram.", "sinais": {"vinculo_espiritual": 1, "determinacao": 1}},
        ],
        "fala_aceite": "Thorek aperta o martelo do avô. ‘Se meus ancestrais ainda estão lá, eles vão me ouvir. Ajude-me a chegar até eles.’",
        "fala_conclusao": "Quando o último fantasma para de martelar, ele olha para Thorek e pede perdão. Ele conta que forjaram também uma chave capaz de abrir Valdhar, e que ela está guardada no fundo da forja. Thorek jura que, daqui em diante, sua forja vai libertar em vez de prender."
    },
    "q20_selene_fogo_que_guarda": {
        "titulo": "O Fogo que Guarda",
        "npc": "selene_arquimaga",
        "level_req": 62,
        "pre_req": "q19_thorek_ferreiros_fantasmas",
        "conclusao_nivel": 65,
        "objetivo": (
            "Selene sentiu uma fenda se abrir na Forja Abandonada. Elementais de Fogo e Cães de Caça "
            "de Metal protegem quem a abriu. Derrote 6 Elementais de Fogo e 4 Cães de Caça de Metal, "
            "alcance o Nível 65 e volte à Arquimaga."
        ),
        "regiao_objetivo": "forja_abandonada",
        "regiao_nome": "Forja Abandonada",
        "requer_monstros_na_regiao": True,
        "req_itens": {},
        "req_abates": {"elemental_de_fogo": 6, "cao_de_caca_de_metal": 4},
        "nomes_abates": {"elemental_de_fogo": "Elemental de Fogo", "cao_de_caca_de_metal": "Cão de Caça de Metal"},
        "recompensas": {"xp": 32000, "gold": 8500},
        "fala_aceite": "Selene já está com o cajado na mão. ‘Malvoren está na forja. Se ele pegar a chave de Valdhar, chega antes de nós à cidade do Rei. Vá agora.’",
        "fala_conclusao": "Você chega tarde: Malvoren já levou a chave e deixou só uma frase marcada a fogo na bigorna, ‘Em Valdhar, o rei vai lembrar quem o traiu’. Selene recolhe as cinzas da fenda. ‘Valdhar fica no litoral, onde o mapa dos navios termina. É para lá que vamos.’ Ato III concluído."
    }
}

def regiao_tem_monstros(regiao: str) -> bool:
    """Indica se a região já tem monstros posicionados no mapa.

    Missões marcadas com requer_monstros_na_regiao ficam como "em breve"
    até a região ganhar spawns em map_spawns.py. Assim a história das
    regiões futuras pode ser escrita antes de o mapa ficar pronto.
    """
    if not regiao:
        return True
    try:
        from modules.game_data.map_spawns import MAP_SPAWNS
    except Exception:
        return False
    return bool(MAP_SPAWNS.get(regiao))


def _missao_regiao_pronta(q_data: dict) -> bool:
    if not q_data.get("requer_monstros_na_regiao"):
        return True
    return regiao_tem_monstros(q_data.get("regiao_objetivo"))


def _recompensa_da_escolha(q_data: dict, estado_quest: dict) -> dict:
    """Prêmio extra da resposta dada ao aceitar a missão (se houver)."""
    escolha_id = (estado_quest or {}).get("escolha")
    if not escolha_id:
        return {}
    for escolha in q_data.get("escolhas", []) or []:
        if escolha.get("id") == escolha_id:
            return escolha.get("recompensas", {}) or {}
    return {}


def _somar_recompensas(base: dict, extra: dict) -> dict:
    total = {"itens": dict((base or {}).get("itens", {}) or {})}
    for chave in ("xp", "gold"):
        valor = _int_seguro((base or {}).get(chave, 0)) + _int_seguro((extra or {}).get(chave, 0))
        if valor:
            total[chave] = valor
    for item_id, qtd in ((extra or {}).get("itens", {}) or {}).items():
        total["itens"][item_id] = _int_seguro(total["itens"].get(item_id, 0)) + _int_seguro(qtd)
    if not total["itens"]:
        total.pop("itens")
    return total


def inventario_com_itens(inventario: dict, itens: dict) -> dict:
    """Devolve uma cópia da mochila com os itens somados (mesmo formato de entregar_missao)."""
    novo = dict(inventario or {})
    for item_id, qtd in (itens or {}).items():
        qtd = _int_seguro(qtd)
        if qtd <= 0:
            continue
        atual = novo.get(item_id)
        if isinstance(atual, dict):
            atual = dict(atual)
            atual["quantity"] = _quantidade_item(novo, item_id) + qtd
            atual.setdefault("base_id", item_id)
            novo[item_id] = atual
        else:
            novo[item_id] = {"base_id": item_id, "quantity": _int_seguro(atual) + qtd}
    return novo


def _int_seguro(valor, padrao=0):
    try:
        return int(valor or padrao)
    except (TypeError, ValueError):
        return int(padrao)


def _quantidade_item(inventario: dict, item_id: str) -> int:
    """
    Suporta os dois formatos existentes da mochila:

    item_id: 5

    e

    item_id: {
        "base_id": item_id,
        "quantity": 5
    }
    """
    if not isinstance(inventario, dict):
        return 0

    item = inventario.get(item_id, 0)

    if isinstance(item, dict):
        return _int_seguro(
            item.get(
                "quantity",
                item.get("qtd", 0)
            )
        )

    return _int_seguro(item)


def _calcular_progresso_abates(
    player_data: dict,
    quest_id: str,
    quest_data: dict,
):
    requisitos = (
        quest_data.get("req_abates", {})
        or {}
    )

    if not requisitos:
        return {}, True

    bestiario = (
        player_data.get("bestiario", {})
        or {}
    )

    quests = (
        player_data.get("quests", {})
        or {}
    )

    estado_quest = (
        quests.get(quest_id, {})
        or {}
    )

    inicio = (
        estado_quest.get("abates_inicio", {})
        or {}
    )

    nomes = (
        quest_data.get("nomes_abates", {})
        or {}
    )

    progresso = {}
    completo = True

    for monstro_id, quantidade_necessaria in requisitos.items():

        quantidade_necessaria = max(
            1,
            _int_seguro(
                quantidade_necessaria,
                1
            )
        )

        total_atual = _int_seguro(
            bestiario.get(monstro_id, 0)
        )

        total_inicio = _int_seguro(
            inicio.get(monstro_id, 0)
        )

        feitos = max(
            0,
            total_atual - total_inicio
        )

        concluido = (
            feitos >= quantidade_necessaria
        )

        if not concluido:
            completo = False

        progresso[monstro_id] = {
            "nome": nomes.get(
                monstro_id,
                monstro_id.replace("_", " ").title()
            ),
            "atual": min(
                feitos,
                quantidade_necessaria
            ),
            "necessario": quantidade_necessaria,
            "concluido": concluido,
        }

    return progresso, completo

# ==========================================
# ⚙️ MOTOR DE PROCESSAMENTO DE MISSÕES
# ==========================================

def obter_status_npc(player_data: dict, npc_id: str) -> dict:
    """
    Descobre quais missões o NPC pode oferecer,
    quais estão em andamento e quais já podem
    ser entregues.
    """

    my_level = _int_seguro(
        player_data.get("level", 1),
        1
    )

    my_quests = (
        player_data.get("quests")
        or {}
    )

    my_inv = (
        player_data.get("inventory")
        or {}
    )

    missoes_disponiveis = []
    missoes_em_andamento = []
    missoes_concluidas = []
    missoes_bloqueadas = []

    for q_id, q_data in QUESTS_DATA.items():

        if q_data["npc"] != npc_id:
            continue

        classe_atual = str(
            player_data.get("class_key") or player_data.get("class") or player_data.get("classe") or ""
        ).strip().lower()
        if q_id == "q8_selene_eco_das_catacumbas" and _linha_necromante(classe_atual):
            # A rota épica existe para revelar o Necromante a quem escolheu
            # outra classe no despertar inicial, sem repetir o ritual para ele.
            continue

        quest_salva = (
            my_quests.get(q_id, {})
            or {}
        )

        status_atual = (
            quest_salva.get("status")
        )

        # Já terminou essa etapa da história.
        if status_atual == "resgatada":
            continue

        # Missão anterior obrigatória.
        pre_req = q_data.get("pre_req")

        # Uma missão já aceita continua visível mesmo que a ordem da história
        # tenha mudado depois (por exemplo, uma etapa nova inserida antes dela).
        if (
            pre_req
            and status_atual not in ("ativa", "em_andamento")
            and
            my_quests.get(
                pre_req,
                {}
            ).get("status") != "resgatada"
        ):
            continue

        level_req = _int_seguro(q_data.get("level_req", 1), 1)
        if my_level < level_req:
            missoes_bloqueadas.append({
                "id": q_id,
                "data": q_data,
                "tipo": "nivel",
                "nivel_atual": my_level,
                "nivel_necessario": level_req,
            })
            continue

        if status_atual not in ("ativa", "em_andamento") and not _missao_regiao_pronta(q_data):
            missoes_bloqueadas.append({
                "id": q_id,
                "data": q_data,
                "tipo": "regiao",
                "regiao_nome": q_data.get("regiao_nome") or q_data.get("regiao_objetivo"),
            })
            continue

        if q_data.get("requires_profession"):
            profissao = player_data.get("profession") or {}
            if not isinstance(profissao, dict) or not (profissao.get("key") or profissao.get("type")):
                missoes_bloqueadas.append({
                    "id": q_id,
                    "data": q_data,
                    "tipo": "profissao",
                })
                continue

        # Aceita tanto o formato oficial deste motor
        # quanto o formato legado usado pelo NPCsEngine.
        if status_atual in (
            "ativa",
            "em_andamento",
        ):

            pode_entregar = True

            nivel_conclusao = _int_seguro(q_data.get("conclusao_nivel", 0))
            progresso_nivel = None
            if nivel_conclusao:
                progresso_nivel = {
                    "atual": min(my_level, nivel_conclusao),
                    "necessario": nivel_conclusao,
                    "concluido": my_level >= nivel_conclusao,
                }
                if my_level < nivel_conclusao:
                    pode_entregar = False

            progresso_itens = {}

            for item_req, qtd_req in (
                q_data.get(
                    "req_itens",
                    {}
                )
                or {}
            ).items():

                qtd_req = _int_seguro(
                    qtd_req
                )

                qtd_atual = _quantidade_item(
                    my_inv,
                    item_req
                )

                progresso_itens[item_req] = {
                    "atual": min(
                        qtd_atual,
                        qtd_req
                    ),
                    "necessario": qtd_req,
                    "concluido": (
                        qtd_atual >= qtd_req
                    ),
                }

                if qtd_atual < qtd_req:
                    pode_entregar = False

            (
                progresso_abates,
                abates_concluidos,
            ) = _calcular_progresso_abates(
                player_data,
                q_id,
                q_data,
            )

            if not abates_concluidos:
                pode_entregar = False

            dados_quest_visiveis = dict(q_data)
            pacote = {
                "id": q_id,
                "data": dados_quest_visiveis,
                "progresso_itens":
                    progresso_itens,
                "progresso_abates":
                    progresso_abates,
                "progresso_nivel":
                    progresso_nivel,
            }

            if q_data.get("exige_profissao"):
                profissao = player_data.get("profession") or {}
                tem_profissao = isinstance(profissao, dict) and bool(profissao.get("key") or profissao.get("type"))
                pacote["progresso_profissao"] = {
                    "concluido": tem_profissao,
                    "nome": profissao.get("display_name") or profissao.get("key") or "Nenhum ofício escolhido",
                }
                if not tem_profissao:
                    pode_entregar = False

            abates_evento_necessarios = _int_seguro(
                q_data.get("req_abates_evento", 0)
            )
            if abates_evento_necessarios:
                abates_evento_feitos = min(
                    _int_seguro(quest_salva.get("abates_evento", 0)),
                    abates_evento_necessarios,
                )
                pacote["progresso_evento"] = {
                    "nome": q_data.get("nome_abates_evento", "Alvos do evento"),
                    "atual": abates_evento_feitos,
                    "necessario": abates_evento_necessarios,
                    "concluido": abates_evento_feitos >= abates_evento_necessarios,
                }
                if abates_evento_feitos < abates_evento_necessarios:
                    pode_entregar = False

                if q_id == "q3_varek_provacao" and abates_evento_feitos >= abates_evento_necessarios:
                    alma = quest_salva.get("decisao_alma")
                    foco = quest_salva.get("decisao_foco")
                    etapa = "alma_guardiao" if not alma else ("foco_espiritual" if not foco else None)
                    if etapa:
                        dados_quest_visiveis["decisao_ativa"] = {
                            "etapa": etapa,
                            **q_data["decisoes_finais"][etapa],
                        }
                        pode_entregar = False

            if pode_entregar:
                missoes_concluidas.append(
                    pacote
                )
            else:
                missoes_em_andamento.append(
                    pacote
                )

        else:

            missoes_disponiveis.append({
                "id": q_id,
                "data": q_data,
            })

    # A história principal aparece antes das rotas opcionais (como o ritual
    # do Necromante), porque a janela do NPC mostra a primeira de cada lista.
    def _ordem(pacote):
        dados = pacote.get("data") or {}
        # Linha principal primeiro, depois as missões secundárias da história
        # (que não travam ninguém que já passou delas), por último as opcionais.
        grupo = 2 if dados.get("opcional") else (1 if dados.get("secundaria") else 0)
        return (grupo, _int_seguro(dados.get("level_req", 1), 1))

    for lista in (missoes_disponiveis, missoes_em_andamento, missoes_concluidas, missoes_bloqueadas):
        lista.sort(key=_ordem)

    quest_caravana = my_quests.get("q3_varek_provacao", {}) or {}
    necromante_revelado = (
        quest_caravana.get("status") == "resgatada"
        and quest_caravana.get("decisao_alma") == "escutar"
        and quest_caravana.get("decisao_foco") == "acolher"
    )
    classe_player = str(
        player_data.get("class_key") or player_data.get("class") or player_data.get("classe") or "aventureiro"
    ).strip().lower()
    necromante_inicial = classe_player in ("", "aventureiro", "aprendiz")
    ritual_necromante_concluido = (
        (my_quests.get("q8_selene_eco_das_catacumbas", {}) or {}).get("status") == "resgatada"
    )

    return {
        "disponiveis":
            missoes_disponiveis,

        "em_andamento":
            missoes_em_andamento,

        "prontas_para_entrega":
            missoes_concluidas,

        "bloqueadas":
            missoes_bloqueadas,
        "jornada": {
            "necromante_revelado": necromante_revelado,
            "necromante_desbloqueado": (necromante_revelado and necromante_inicial) or ritual_necromante_concluido,
            "caravana_concluida": quest_caravana.get("status") == "resgatada",
            "classe_desperta": (my_quests.get("q4_selene_classe", {}) or {}).get("status") == "resgatada",
            "profissao_concluida": (my_quests.get("q5_thorek_profissao", {}) or {}).get("status") == "resgatada"
        },
    }


def marcadores_npc(player_data: dict) -> dict:
    """Só leitura, para o mapa: "?" se o NPC tem missão pronta para entregar,
    "!" se tem missão nova disponível. Não altera nada no jogador."""
    marcadores = {}
    for npc_id in sorted({q.get("npc") for q in QUESTS_DATA.values() if q.get("npc")}):
        try:
            status = obter_status_npc(player_data, npc_id)
        except Exception:
            continue
        if status.get("prontas_para_entrega"):
            marcadores[npc_id] = "?"
        elif status.get("disponiveis"):
            marcadores[npc_id] = "!"
    return marcadores


# ==========================================
# 📖 DIÁRIO DE AVENTURAS (só leitura)
# ==========================================

NOMES_NPC_DIARIO = {
    "varek": "Capitão Varek",
    "selene_arquimaga": "Arquimaga Selene",
    "thorek_mestre": "Mestre Thorek",
}


def _nome_item_diario(item_id: str) -> str:
    try:
        from modules.game_data.items import get_display_name
        return get_display_name(item_id)
    except Exception:
        return str(item_id).replace("_", " ").title()


def _objetivos_diario(pacote: dict) -> list:
    objetivos = []
    nivel = pacote.get("progresso_nivel")
    if nivel:
        objetivos.append({
            "tipo": "nivel",
            "nome": f"Alcançar o nível {nivel['necessario']}",
            "atual": nivel["atual"], "necessario": nivel["necessario"], "concluido": nivel["concluido"],
        })
    for alvo in (pacote.get("progresso_abates") or {}).values():
        objetivos.append({
            "tipo": "abate", "nome": f"Derrotar {alvo['nome']}",
            "atual": alvo["atual"], "necessario": alvo["necessario"], "concluido": alvo["concluido"],
        })
    evento = pacote.get("progresso_evento")
    if evento:
        objetivos.append({
            "tipo": "abate", "nome": f"Derrotar {evento['nome']}",
            "atual": evento["atual"], "necessario": evento["necessario"], "concluido": evento["concluido"],
        })
    for item_id, item in (pacote.get("progresso_itens") or {}).items():
        objetivos.append({
            "tipo": "item", "nome": f"Trazer {_nome_item_diario(item_id)}",
            "atual": item["atual"], "necessario": item["necessario"], "concluido": item["concluido"],
        })
    oficio = pacote.get("progresso_profissao")
    if oficio:
        feito = bool(oficio.get("concluido"))
        objetivos.append({
            "tipo": "oficio", "nome": "Escolher um ofício com Thorek",
            "atual": 1 if feito else 0, "necessario": 1, "concluido": feito,
        })
    if (pacote.get("data") or {}).get("decisao_ativa"):
        objetivos.append({
            "tipo": "decisao", "nome": "Tomar uma decisão com o Capitão Varek",
            "atual": 0, "necessario": 1, "concluido": False,
        })
    return objetivos


def diario_jornada(player_data: dict) -> dict:
    """Missões da história com o progresso de cada objetivo, para o Diário.
    Só lê o jogador: não altera nada."""
    missoes = []
    proximas = []
    situacoes = (
        ("prontas_para_entrega", "pronta"),
        ("em_andamento", "andamento"),
        ("disponiveis", "disponivel"),
    )
    for npc_id in sorted({q.get("npc") for q in QUESTS_DATA.values() if q.get("npc")}):
        try:
            status = obter_status_npc(player_data, npc_id)
        except Exception:
            continue
        npc_nome = NOMES_NPC_DIARIO.get(npc_id, npc_id.replace("_", " ").title())
        for chave, situacao in situacoes:
            for pacote in status.get(chave) or []:
                dados = pacote.get("data") or {}
                objetivos = _objetivos_diario(pacote) if situacao != "disponivel" else []
                if objetivos:
                    percentual = round(100 * sum(
                        min(1.0, o["atual"] / max(1, o["necessario"])) for o in objetivos
                    ) / len(objetivos))
                else:
                    percentual = 100 if situacao == "pronta" else 0
                if situacao == "pronta":
                    percentual = 100
                missoes.append({
                    "id": pacote.get("id"),
                    "titulo": dados.get("titulo") or "Missão",
                    "objetivo": dados.get("objetivo") or "",
                    "npc": npc_id,
                    "npc_nome": npc_nome,
                    "regiao_nome": dados.get("regiao_nome") or "",
                    "nivel": _int_seguro(dados.get("level_req", 1), 1),
                    "tipo": "opcional" if dados.get("opcional") else ("secundaria" if dados.get("secundaria") else "principal"),
                    "situacao": situacao,
                    "objetivos": objetivos,
                    "percentual": percentual,
                })
        for pacote in status.get("bloqueadas") or []:
            if pacote.get("tipo") != "nivel":
                continue
            dados = pacote.get("data") or {}
            proximas.append({
                "titulo": dados.get("titulo") or "Missão",
                "npc_nome": npc_nome,
                "nivel": pacote.get("nivel_necessario"),
            })

    ordem = {"pronta": 0, "andamento": 1, "disponivel": 2}
    grupo = {"principal": 0, "secundaria": 1, "opcional": 2}
    missoes.sort(key=lambda m: (ordem[m["situacao"]], grupo[m["tipo"]], m["nivel"]))
    proximas.sort(key=lambda p: _int_seguro(p.get("nivel"), 999))

    quests = player_data.get("quests") or {}
    principais = [
        q_id for q_id, q in QUESTS_DATA.items()
        if not q.get("secundaria") and not q.get("opcional")
    ]
    concluidas = sum(
        1 for q_id in principais
        if (quests.get(q_id) or {}).get("status") == "resgatada"
    )
    return {
        "missoes": missoes,
        "proxima": proximas[0] if proximas else None,
        "historia": {"concluidas": concluidas, "total": len(principais)},
    }


def registrar_decisao_jornada(user_id: str, etapa: str, escolha_id: str) -> dict:
    """Registra as duas decisões narrativas finais da provação da caravana."""
    quest_id = "q3_varek_provacao"
    etapas = QUESTS_DATA[quest_id].get("decisoes_finais", {})
    etapa_anterior = {"alma_guardiao": None, "foco_espiritual": "alma_guardiao"}
    campo = {"alma_guardiao": "decisao_alma", "foco_espiritual": "decisao_foco"}
    if etapa not in etapas:
        return {"success": False, "error": "Essa decisão não pertence à jornada."}
    escolha = next((item for item in etapas[etapa]["escolhas"] if item["id"] == escolha_id), None)
    if not escolha:
        return {"success": False, "error": "Escolha narrativa inválida."}
    try:
        oid = ObjectId(user_id)
    except Exception:
        return {"success": False, "error": "Identidade do herói inválida."}
    player = users_collection.find_one({"_id": oid})
    if not player:
        return {"success": False, "error": "Herói não encontrado."}
    quest = (player.get("quests", {}) or {}).get(quest_id, {}) or {}
    necessario = _int_seguro(QUESTS_DATA[quest_id].get("req_abates_evento", 0))
    if quest.get("status") not in ("ativa", "em_andamento") or _int_seguro(quest.get("abates_evento", 0)) < necessario:
        return {"success": False, "error": "A presença só pode ser encontrada depois de proteger a caravana."}
    if etapa_anterior[etapa] and quest.get(campo[etapa_anterior[etapa]]) is None:
        return {"success": False, "error": "Primeiro responda à alma do guardião."}
    if quest.get(campo[etapa]) is not None:
        return {"success": False, "error": "Você já tomou essa decisão."}
    filtro = {
        "_id": oid,
        f"quests.{quest_id}.status": {"$in": ["ativa", "em_andamento"]},
        f"quests.{quest_id}.abates_evento": {"$gte": necessario},
        f"quests.{quest_id}.{campo[etapa]}": None,
    }
    if etapa_anterior[etapa]:
        filtro[f"quests.{quest_id}.{campo[etapa_anterior[etapa]]}"] = quest.get(campo[etapa_anterior[etapa]])
    atualizacao = {"$set": {f"quests.{quest_id}.{campo[etapa]}": escolha_id}}
    sinais = escolha.get("sinais", {})
    if sinais:
        atualizacao["$inc"] = {f"jornada.sinais.{sinal}": int(valor) for sinal, valor in sinais.items()}
    resultado = users_collection.update_one(filtro, atualizacao)
    if not resultado.modified_count:
        return {"success": False, "error": "Sua jornada mudou. Fale novamente com Varek para ver a decisão atual."}
    return {"success": True, "message": "Sua escolha foi guardada na memória da estrada."}

def aceitar_missao(
    user_id: str,
    quest_id: str,
    escolha_id: str = None,
) -> dict:

    q_data = QUESTS_DATA.get(
        quest_id
    )

    if not q_data:
        return {
            "success": False,
            "error":
                "Missão não encontrada nas lendas."
        }

    try:
        oid = ObjectId(user_id)
    except Exception:
        return {
            "success": False,
            "error":
                "Identidade do herói inválida."
        }

    player = users_collection.find_one({
        "_id": oid
    })

    if not player:
        return {
            "success": False,
            "error":
                "Herói não encontrado."
        }

    quests = (
        player.get("quests", {})
        or {}
    )

    estado_atual = (
        quests.get(quest_id, {})
        or {}
    )

    status_atual = (
        estado_atual.get("status")
    )

    if status_atual == "resgatada":
        return {
            "success": False,
            "error":
                "Esta missão já foi concluída."
        }

    if status_atual in (
        "ativa",
        "em_andamento",
    ):
        return {
            "success": False,
            "error":
                "Esta missão já está em andamento."
        }

    level_req = _int_seguro(
        q_data.get("level_req", 1),
        1
    )

    level_player = _int_seguro(
        player.get("level", 1),
        1
    )

    if level_player < level_req:
        return {
            "success": False,
            "error":
                f"Você precisa alcançar o nível {level_req}."
        }

    pre_req = q_data.get(
        "pre_req"
    )

    if (
        pre_req
        and
        quests.get(
            pre_req,
            {}
        ).get("status") != "resgatada"
    ):
        return {
            "success": False,
            "error":
                "A etapa anterior da sua jornada "
                "ainda não foi concluída."
        }

    if (
        quest_id == "q8_selene_eco_das_catacumbas"
        and _linha_necromante(player.get("class_key") or player.get("class") or player.get("classe"))
    ):
        return {
            "success": False,
            "error": "Você já despertou como Necromante; este ritual é destinado a quem escolheu outra classe."
        }

    if not _missao_regiao_pronta(q_data):
        return {
            "success": False,
            "error": f"{q_data.get('regiao_nome') or 'Essa região'} ainda está sendo preparada. Esta etapa da história será liberada em breve."
        }

    if q_data.get("requires_profession"):
        profissao = player.get("profession") or {}
        if not isinstance(profissao, dict) or not (profissao.get("key") or profissao.get("type")):
            return {
                "success": False,
                "error": "Escolha primeiro um ofício com Mestre Thorek para prosseguir no Grimório."
            }

    escolha = None
    escolhas_validas = q_data.get("escolhas", []) or []
    if escolhas_validas:
        escolha = next(
            (item for item in escolhas_validas if item.get("id") == escolha_id),
            None,
        )
        if not escolha:
            return {
                "success": False,
                "error": "Escolha uma resposta para registrar antes de aceitar a missão."
            }

    dados_missao = {
        "titulo":
            q_data["titulo"],

        "objetivo":
            q_data["objetivo"],

        "status":
            "ativa",
    }

    if escolha:
        dados_missao["escolha"] = escolha["id"]
        dados_missao["sinais_jornada"] = escolha.get("sinais", {})

    abates_evento_necessarios = _int_seguro(
        q_data.get("req_abates_evento", 0)
    )
    if abates_evento_necessarios:
        dados_missao["abates_evento"] = 0
        dados_missao["abates_evento_registrados"] = []
        dados_missao["tentativa_evento"] = 1
        dados_missao["caravana_integridade"] = 300
        dados_missao["caravana_vida_maxima"] = 300
        dados_missao["event_spawn_ids"] = [
            f"q3_caravana_{user_id}_1_{indice}"
            for indice in range(1, abates_evento_necessarios + 1)
        ]

    # =====================================================
    # ⚔️ MARCO INICIAL DOS ABATES
    # =====================================================

    req_abates = (
        q_data.get("req_abates", {})
        or {}
    )

    if req_abates:

        bestiario = (
            player.get("bestiario", {})
            or {}
        )

        dados_missao[
            "abates_inicio"
        ] = {
            monstro_id:
                _int_seguro(
                    bestiario.get(
                        monstro_id,
                        0
                    )
                )

            for monstro_id
            in req_abates.keys()
        }

    atualizacao = {
        "$set": {
            f"quests.{quest_id}": dados_missao
        }
    }
    if escolha:
        atualizacao["$inc"] = {
            f"jornada.sinais.{sinal}": int(valor)
            for sinal, valor in escolha.get("sinais", {}).items()
        }

    users_collection.update_one(
        {
            "_id": oid
        },
        atualizacao
    )

    return {
        "success": True,
        "message": q_data.get("fala_aceite") or f"Missão aceita: {q_data['titulo']}"
    }

def entregar_missao(
    user_id: str,
    player_data: dict,
    quest_id: str,
) -> dict:

    q_data = QUESTS_DATA.get(
        quest_id
    )

    if not q_data:
        return {
            "success": False,
            "error":
                "Missão não encontrada."
        }

    quests = (
        player_data.get(
            "quests",
            {}
        )
        or {}
    )

    estado_quest = (
        quests.get(
            quest_id,
            {}
        )
        or {}
    )

    status_atual = (
        estado_quest.get(
            "status"
        )
    )

    if status_atual == "resgatada":
        return {
            "success": False,
            "error":
                "Esta missão já foi concluída."
        }

    if status_atual not in (
        "ativa",
        "em_andamento",
    ):
        return {
            "success": False,
            "error":
                "Esta missão ainda não foi aceita."
        }

    if (
        quest_id == "q8_selene_eco_das_catacumbas"
        and _linha_necromante(player_data.get("class_key") or player_data.get("class") or player_data.get("classe"))
    ):
        return {
            "success": False,
            "error": "Você já despertou como Necromante; este ritual é destinado a quem escolheu outra classe."
        }

    caravana_integridade = _int_seguro(estado_quest.get("caravana_integridade", 300), 300)
    if q_data.get("req_abates_evento") and caravana_integridade <= 0:
        return {
            "success": False,
            "error": "A caravana foi destruída. Volte à Pradaria para tentar resgatar o viajante novamente."
        }

    nivel_conclusao = _int_seguro(q_data.get("conclusao_nivel", 0))
    nivel_atual = _int_seguro(player_data.get("level", 1), 1)
    if nivel_conclusao and nivel_atual < nivel_conclusao:
        return {
            "success": False,
            "error": f"Alcance o Nível {nivel_conclusao} antes de prestar contas desta missão."
        }

    if q_data.get("exige_profissao") or q_data.get("requires_profession"):
        profissao = player_data.get("profession") or {}
        if not isinstance(profissao, dict) or not (profissao.get("key") or profissao.get("type")):
            return {
                "success": False,
                "error": "Escolha primeiro um ofício com Mestre Thorek antes de prosseguir com o Grimório."
            }

    abates_evento_necessarios = _int_seguro(q_data.get("req_abates_evento", 0))
    abates_evento_feitos = _int_seguro(estado_quest.get("abates_evento", 0))
    if abates_evento_feitos < abates_evento_necessarios:
        return {
            "success": False,
            "error": (
                f"A caravana ainda está cercada. Derrote {q_data.get('nome_abates_evento', 'os inimigos')} "
                f"({abates_evento_feitos}/{abates_evento_necessarios})."
            )
        }

    inventario = (
        player_data.get(
            "inventory",
            {}
        )
        or {}
    )

    # =====================================================
    # 📦 VALIDA ITENS
    # =====================================================

    for item_req, qtd_req in (
        q_data.get(
            "req_itens",
            {}
        )
        or {}
    ).items():

        qtd_atual = _quantidade_item(
            inventario,
            item_req
        )

        if qtd_atual < _int_seguro(
            qtd_req
        ):
            return {
                "success": False,
                "error":
                    f"Falta material: {item_req}"
            }

    # =====================================================
    # ⚔️ VALIDA ABATES
    # =====================================================

    (
        progresso_abates,
        abates_concluidos,
    ) = _calcular_progresso_abates(
        player_data,
        quest_id,
        q_data,
    )

    if not abates_concluidos:

        faltando = []

        for dados in (
            progresso_abates.values()
        ):

            if not dados.get(
                "concluido"
            ):

                faltando.append(
                    (
                        f"{dados['nome']}: "
                        f"{dados['atual']}/"
                        f"{dados['necessario']}"
                    )
                )

        return {
            "success": False,
            "error":
                "Sua provação ainda não terminou. "
                + " | ".join(faltando)
        }

    # =====================================================
    # 📦 INVENTÁRIO
    # =====================================================

    inventario_novo = dict(
        inventario
    )

    # Consome requisitos.
    for item_req, qtd_req in (
        q_data.get(
            "req_itens",
            {}
        )
        or {}
    ).items():

        qtd_req = _int_seguro(
            qtd_req
        )

        item_atual = (
            inventario_novo.get(
                item_req
            )
        )

        if isinstance(
            item_atual,
            dict
        ):

            item_atual = dict(
                item_atual
            )

            nova_qtd = (
                _quantidade_item(
                    inventario_novo,
                    item_req
                )
                -
                qtd_req
            )

            if nova_qtd > 0:
                item_atual[
                    "quantity"
                ] = nova_qtd

                inventario_novo[
                    item_req
                ] = item_atual
            else:
                inventario_novo.pop(
                    item_req,
                    None
                )

        else:

            nova_qtd = (
                _int_seguro(
                    item_atual
                )
                -
                qtd_req
            )

            if nova_qtd > 0:
                inventario_novo[
                    item_req
                ] = nova_qtd
            else:
                inventario_novo.pop(
                    item_req,
                    None
                )

    recompensas = _somar_recompensas(
        q_data.get("recompensas", {}) or {},
        _recompensa_da_escolha(q_data, estado_quest),
    )

    # Adiciona itens de recompensa.
    for item_ganho, qtd_ganha in (
        recompensas.get(
            "itens",
            {}
        )
        or {}
    ).items():

        qtd_ganha = _int_seguro(
            qtd_ganha
        )

        atual = (
            inventario_novo.get(
                item_ganho
            )
        )

        if isinstance(
            atual,
            dict
        ):

            atual = dict(
                atual
            )

            atual["quantity"] = (
                _quantidade_item(
                    inventario_novo,
                    item_ganho
                )
                +
                qtd_ganha
            )

            atual.setdefault(
                "base_id",
                item_ganho
            )

            inventario_novo[
                item_ganho
            ] = atual

        else:

            inventario_novo[
                item_ganho
            ] = {
                "base_id":
                    item_ganho,

                "quantity":
                    _int_seguro(
                        atual
                    )
                    +
                    qtd_ganha,
            }

    update_set = {
        "inventory":
            inventario_novo,

        f"quests.{quest_id}.status":
            "resgatada",
    }

    # =====================================================
    # 🏰 q7 = RECONHECIMENTO OFICIAL
    # =====================================================

    if quest_id == "q7_selene_guildas":
        update_set[
            "guild_access_unlocked"
        ] = True

    update_inc = {}

    xp_reward = _int_seguro(
        recompensas.get(
            "xp",
            0
        )
    )

    gold_reward = _int_seguro(
        recompensas.get(
            "gold",
            0
        )
    )

    if xp_reward > 0:
        update_inc["xp"] = (
            xp_reward
        )

    if gold_reward > 0:
        update_inc["gold"] = (
            gold_reward
        )

    update_query = {
        "$set":
            update_set
    }

    if update_inc:
        update_query[
            "$inc"
        ] = update_inc

    users_collection.update_one(
        {
            "_id":
                ObjectId(user_id)
        },
        update_query
    )

    return {
        "success": True,

        "message": q_data.get("fala_conclusao") or (
            "Missão concluída! Você recebeu suas recompensas."
        ),

        "recompensas_entregues":
            recompensas,
    }

    


def _linha_necromante(classe) -> bool:
    """Necromante ou uma das suas evoluções."""
    from modules.combat.necromante_habilidades import eh_linha_necromante
    return eh_linha_necromante(classe)
