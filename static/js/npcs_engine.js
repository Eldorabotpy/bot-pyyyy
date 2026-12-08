// ==========================================
// MOTOR DE NPCs E MISSÕES - MUNDO DE ELDORA (BLINDADO)
// ==========================================

// Variáveis para controlar a animação do texto
let typewriterInterval;
let dialogoCallback = null;

// Função blindada que garante que a caixa apareça na tela
window.mostrarDialogoRPG = function(nome, texto, callbackEspecial = null) {
    if (typeof playClick === 'function') playClick();

    let container = document.getElementById('rpg-dialogo-container');

    // Se o HTML apagou a caixa, nós recriamos ela com prioridade máxima!
    if (!container) {
        const htmlBlindado = `
        <div id="rpg-dialogo-container" onclick="window.fecharDialogoRPG()" style="display: none; position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); width: 90%; max-width: 600px; background: rgba(15, 23, 42, 0.95); border: 3px solid #d4af37; border-radius: 12px; padding: 20px; z-index: 9999999; box-shadow: 0 0 20px rgba(0,0,0,0.8); cursor: pointer; backdrop-filter: blur(4px);">
            <div id="rpg-dialogo-nome" style="color: #facc15; font-family: 'Cinzel', serif; font-size: 22px; font-weight: 900; margin-bottom: 10px; text-shadow: 2px 2px 4px #000; border-bottom: 1px solid #d4af37; padding-bottom: 5px;"></div>
            <div id="rpg-dialogo-texto" style="color: #e2e8f0; font-family: Arial, sans-serif; font-size: 16px; line-height: 1.5;"></div>
            <div id="rpg-dialogo-seta" style="position: absolute; bottom: 10px; right: 20px; color: #facc15; font-size: 20px; animation: bounce 1s infinite;">▼</div>
            <style>@keyframes bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(5px); } }</style>
        </div>`;
        document.body.insertAdjacentHTML('beforeend', htmlBlindado);
        container = document.getElementById('rpg-dialogo-container');
    }

    const elNome = document.getElementById('rpg-dialogo-nome');
    const elTexto = document.getElementById('rpg-dialogo-texto');

    elNome.innerText = nome;
    elTexto.innerHTML = "";
    container.style.display = 'block';
    dialogoCallback = callbackEspecial;

    clearInterval(window.typewriterInterval);
    let i = 0;
    
    window.typewriterInterval = setInterval(() => {
        elTexto.innerHTML += texto.charAt(i);
        i++;
        if (i >= texto.length) {
            clearInterval(window.typewriterInterval);
        }
    }, 25);
};

window.fecharDialogoRPG = function() {
    document.getElementById('rpg-dialogo-container').style.display = 'none';
    clearInterval(typewriterInterval); 
    
    if (dialogoCallback) {
        let tempCb = dialogoCallback;
        dialogoCallback = null;
        tempCb(); 
    }
};

class NPCsEngine {
    constructor(scene) {
        this.scene = scene;
        this.npcs = {};
        this.linkBaseNuvem = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/classes/";
        
        // Injeta o HTML das Missões e Diálogos
        this.injetarInterfaceMissao();
    }

    injetarInterfaceMissao() {
        if (document.getElementById('rpg-dialogo-container')) return;

        const divDialogo = `
            <div id="rpg-dialogo-container" onclick="window.fecharDialogoRPG()">
                <div id="rpg-dialogo-box">
                    <div id="rpg-dialogo-nome">Nome do NPC</div>
                    <div id="rpg-dialogo-texto"></div>
                    <div id="rpg-dialogo-seta">▼</div>
                </div>
            </div>`;

        const divDiario = `
            <style>
                #btn-quest-log { background: transparent !important; border: none !important; outline: none !important; box-shadow: none !important; -webkit-appearance: none !important; -webkit-tap-highlight-color: rgba(0,0,0,0) !important; padding: 0; margin: 0; }
                #img-pergaminho-quest { transition: transform 0.15s cubic-bezier(0.175, 0.885, 0.32, 1.275); }
                #btn-quest-log:hover #img-pergaminho-quest { transform: scale(1.15) !important; }
                #btn-quest-log:active #img-pergaminho-quest { transform: scale(1.3) !important; }
            </style>

            <button id="btn-quest-log" onclick="window.toggleDiarioQuests()" style="cursor: pointer;">
                <div style="position: relative; display: flex; justify-content: center; align-items: center;">
                    <img id="img-pergaminho-quest" src="https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/ui/icone_pergaminho.png" style="width: 40px; height: 40px; filter: drop-shadow(2px 3px 4px rgba(0,0,0,0.8)); display: block;">
                    <div id="quest-badge" style="display: none; position: absolute; top: -1px; right: -1px; width: 10px; height: 10px; background: #ef4444; border: 2px solid #fff; border-radius: 50%; box-shadow: 0 2px 4px rgba(0,0,0,0.6); z-index: 2;"></div>
                </div>
            </button>

            <div id="modal-diario-quests" style="z-index: 100000;">
                <div class="diario-container">
                    <button onclick="window.toggleDiarioQuests()" style="position: absolute; top: 10px; right: 15px; background: transparent; border: none; color: #ca8a04; font-size: 1.5em; cursor: pointer; outline: none;">×</button>
                    <h2 style="color: #facc15; font-family: 'Cinzel', serif; text-align: center; margin-top: 0;">Diário de Aventuras</h2>
                    <div id="lista-de-quests" style="max-height: 300px; overflow-y: auto; margin-top: 15px;"></div>
                </div>
            </div>`;

        // 🔥 A MÁGICA FINAL: Injetar DENTRO do Mapa (aba-reino) em vez do document.body 🔥
        const abaReino = document.getElementById('aba-reino');
        if (abaReino) {
            abaReino.insertAdjacentHTML('beforeend', divDialogo + divDiario);
        } else {
            document.body.insertAdjacentHTML('beforeend', divDialogo + divDiario);
        }
    }

    spawnNPCAndante(id, nome, skin, posX, posY, destinoX, destinoY) {
        try {
            if (this.scene.textures.exists(skin)) {
                this.criarSprite(id, nome, skin, posX, posY, destinoX, destinoY);
            } else {
                this.scene.load.spritesheet(skin, `${this.linkBaseNuvem}${skin}.png`, { frameWidth: 48, frameHeight: 48 });
                this.scene.load.once(`filecomplete-spritesheet-${skin}`, () => {
                    this.criarSprite(id, nome, skin, posX, posY, destinoX, destinoY);
                });
                this.scene.load.start();
            }
        } catch (e) {
            console.error("[NPCsEngine] Erro:", e);
        }
    }

    criarSprite(id, nome, skinFinal, posX, posY, destinoX, destinoY) {
        try {
            if (!this.scene.textures.exists(skinFinal)) skinFinal = 'aventureiro_base'; 

            const npc = this.scene.physics.add.sprite(posX, posY, skinFinal).setDepth(14);
            npc.nome = nome;
            
            npc.setInteractive();
            npc.on('pointerdown', () => {
                const npcId = id.toLowerCase();
                const p = window.perfilDadosGlobais;

                if (!p) {
                    window.mostrarDialogoRPG("Sistema", "Aguarde, lendo pergaminhos...");
                    return;
                }
                if (!p.quests) p.quests = {};

                // Varek usa o motor de missões do servidor, igual aos demais
                // NPCs. Isso remove o fluxo antigo apenas local e duplica estado.
                if (npcId.includes('varek')) {
                    if (window.motorMissoesNPC?.interagir) {
                        window.motorMissoesNPC.interagir(
                            'varek',
                            'Capitão Varek',
                            'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/npcs/npc_varek_rosto.png'
                        );
                    } else {
                        window.mostrarDialogoRPG('Capitão Varek', 'O registro de missões ainda está sendo preparado. Tente novamente em instantes.');
                    }
                    return;
                }

                // ===============================================
                // Selene consulta o mesmo motor de missões usado por Varek.
                // O servidor decide a etapa elegível e valida nível, pré-requisitos,
                // abates e materiais antes de liberar qualquer avanço.
                if (npcId.includes('selene')) {
                    if (window.motorMissoesNPC?.interagir) {
                        window.motorMissoesNPC.interagir(
                            'selene_arquimaga',
                            'Arquimaga Selene',
                            'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/npcs/npc_selene_rosto.png'
                        );
                    } else {
                        window.mostrarDialogoRPG('Arquimaga Selene', 'Os registros da jornada ainda estão sendo preparados. Tente novamente em instantes.');
                    }
                    return;
                }
                // 🧠 LÓGICA INTELIGENTE DOS MESTRES DE GUILDA
                // ===============================================
                const interagirMestre = (idMestre, nomeMestre, falaAprender, falaSeuMestre, falaOutraGuilda) => {
                    const p = window.perfilDadosGlobais || {};
                    const profAtual = p.profession || null;
                    const inventario = p.inventario || p.inventory || [];

                    // 👇 ADICIONE ESTA LINHA AQUI!
                    let qtdSelo = 0;

                    if (Array.isArray(inventario)) {
                        // Se for uma Lista (Array), usamos o .find()
                        const itemSelo = inventario.find(i => i.base_id === 'selo_de_maestria' || i.id === 'selo_de_maestria');
                        if (itemSelo) qtdSelo = itemSelo.quantity || itemSelo.qtd || itemSelo.quantidade || 0;
                    } else {
                        // Se for um Objeto Dicionário, usamos a busca direta
                        const itemSelo = inventario['selo_de_maestria'];
                        if (itemSelo) qtdSelo = typeof itemSelo === 'object' ? (itemSelo.quantity || itemSelo.qtd || itemSelo.quantidade || 0) : itemSelo;
                    }
                    
                    const profsDoNpc = {
                        'sylas': ['lenhador'], 'borin': ['minerador'], 'grom': ['esfolador', 'curtidor'],
                        'elara': ['colhedor', 'alfaiate'], 'paracelso': ['alquimista', 'joalheiro'], 'thorek': ['ferreiro', 'armeiro']
                    };

                    if (!profAtual || !profAtual.key) {
                        // 1. Novato sem profissão
                        window.mostrarDialogoRPG(nomeMestre, falaAprender, () => { if (typeof window.abrirModalProfissoes === 'function') window.abrirModalProfissoes(idMestre); });
                    } else if (qtdSelo < 1) {
                        // 2. Tem profissão, mas não tem o Selo da Maestria
                        if (profsDoNpc[idMestre] && profsDoNpc[idMestre].includes(profAtual.key)) {
                            
                            // 🔥 AQUI ENTRA A FORMATURA: É o seu mestre e você atingiu Nível 50?
                            if (profAtual.level >= 50) {
                                window.mostrarDialogoRPG(nomeMestre, 
                                    `Pelos Deuses Antigos! Você atingiu o ápice das minhas artes. Como seu mentor, eu o declaro um verdadeiro Mestre-Artesão de Eldora. Tome este Selo de Maestria como prova do seu valor!`, 
                                    () => { window.tentarResgatarSelo(idMestre, nomeMestre); }
                                );
                            } else {
                                // Ainda não é mestre (Nível < 50), apenas fala o diálogo normal
                                window.mostrarDialogoRPG(nomeMestre, falaSeuMestre); 
                            }
                            
                        } else {
                            // É um Mestre de outra Guilda (Apenas fala, NÃO ABRE O MENU!)
                            window.mostrarDialogoRPG(nomeMestre, falaOutraGuilda); 
                        }
                    } else {
                        // 3. Tem o Selo! Pode aprender mais uma profissão
                        window.mostrarDialogoRPG(nomeMestre, "Vejo o Selo da Maestria no seu peito... Deseja assinar o Tratado e aprender os segredos da minha guilda também?", () => {
                            if (typeof window.abrirModalProfissoes === 'function') window.abrirModalProfissoes(idMestre);
                        });
                    }
                };

                // ===============================================
                // 🔨 MESTRE THOREK (Capital)
                // ===============================================
                if (npcId.includes('thorek')) {
                    if (!p.quests["q4_selene_classe"] || p.quests["q4_selene_classe"].status !== 'resgatada') {
                        window.mostrarDialogoRPG("Mestre-Artesão Thorek", "Humpf! Não perco meu tempo com novatos sem classe definida. Vá falar com a Arquimaga Selene primeiro.");
                        return;
                    }
                    if (!p.quests["q5_thorek_profissao"] || p.quests["q5_thorek_profissao"].status !== 'resgatada') {
                        if (window.motorMissoesNPC?.interagir) {
                            window.motorMissoesNPC.interagir(
                                'thorek_mestre',
                                'Mestre-Artesão Thorek',
                                'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/classes/npc_thorek.png'
                            );
                        } else {
                            window.mostrarDialogoRPG('Mestre-Artesão Thorek', 'Os registros da guilda ainda estão sendo preparados. Tente novamente em instantes.');
                        }
                        return;
                    } else {
                        // Depois do ofício, Thorek volta a ter etapas da história
                        // principal. O servidor decide se há alguma para ele.
                        const abrirMissoesThorek = async () => {
                            try {
                                const uid = localStorage.getItem('jogadorEldoraID');
                                if (!uid || !window.motorMissoesNPC?.interagir) return false;
                                const resp = await fetch(`/api/npc/thorek_mestre/status?user_id=${encodeURIComponent(uid)}`);
                                const dados = await resp.json();
                                const st = dados?.status || {};
                                const temMissao = ['disponiveis', 'em_andamento', 'prontas_para_entrega']
                                    .some(chave => Array.isArray(st[chave]) && st[chave].length > 0);
                                if (!temMissao) return false;
                                window.motorMissoesNPC.interagir(
                                    'thorek_mestre',
                                    'Mestre-Artesão Thorek',
                                    'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/classes/npc_thorek.png'
                                );
                                return true;
                            } catch (erro) {
                                console.warn('Não foi possível consultar as missões de Thorek:', erro);
                                return false;
                            }
                        };
                        abrirMissoesThorek().then(aberto => {
                            if (aberto) return;
                            interagirMestre('thorek', "Mestre-Artesão Thorek", 
                            "A forja aguarda. Quer aprender a moldar o metal?",
                            "Você já é da forja! A sua bancada de trabalho estará pronta em breve.",
                            "Você já serve a outra guilda. Concentre-se no seu ofício e volte quando tiver o Selo da Maestria."
                        );
                        });
                    }
                }
                // ===============================================
                // 🪓 SYLAS: Guarda-Bosque (Pradaria/Floresta)
                // ===============================================
                else if (npcId.includes('sylas')) {
                    if (!p.quests["q5_thorek_profissao"] || p.quests["q5_thorek_profissao"].status !== 'resgatada') window.mostrarDialogoRPG("Sylas, o Guarda-Bosque", "A floresta não tolera amadores. Consiga sua licença com o Thorek na Capital primeiro.");
                    else interagirMestre('sylas', "Sylas, o Guarda-Bosque", "Quer aprender a extrair a madeira sem irritar os Ents?", "Vá cortar lenha! Sua bancada de carpintaria logo estará disponível.", "Você tem cheiro de outra guilda. Siga seu caminho.");
                }
                // ===============================================
                // ⛏️ BÓRIN: O Quebra-Pedras (Minas)
                // ===============================================
                else if (npcId.includes('borin')) {
                    if (!p.quests["q5_thorek_profissao"] || p.quests["q5_thorek_profissao"].status !== 'resgatada') window.mostrarDialogoRPG("Bórin Quebra-Pedras", "Bah! Suas mãos são macias demais. Fale com o Thorek.");
                    else interagirMestre('borin', "Bórin Quebra-Pedras", "Pedra e minério... Veio aprender a quebrar rochas?", "As pedras não vão se quebrar sozinhas! A fundição logo chegará.", "A mina é só para quem tem vocação. Vá evoluir o ofício que escolheu.");
                }
                // ===============================================
                // 🐺 GROM: O Caçador (Pradaria)
                // ===============================================
                else if (npcId.includes('grom')) {
                    if (!p.quests["q5_thorek_profissao"] || p.quests["q5_thorek_profissao"].status !== 'resgatada') window.mostrarDialogoRPG("Grom, o Caçador", "Você tem cheiro de presa. Licença do Thorek, agora.");
                    else interagirMestre('grom', "Grom, o Caçador", "Sangue e couro... Veio aprender o ofício da sobrevivência?", "A pele não vai se curtir sozinha. Em breve teremos bancadas de couro.", "Caçadores trabalham sozinhos. Você já escolheu sua matilha.");
                }
                // ===============================================
                // 🧶 MADAME ELARA: Tecelã (Pradaria)
                // ===============================================
                else if (npcId.includes('elara')) {
                    if (!p.quests["q5_thorek_profissao"] || p.quests["q5_thorek_profissao"].status !== 'resgatada') window.mostrarDialogoRPG("Madame Elara", "Querido, a lei da guilda é clara. Fale com o Thorek antes.");
                    else interagirMestre('elara', "Madame Elara", "Um bom fio pode estrangular um orc ou aquecer um rei. Vamos costurar?", "As agulhas estão afiadas! Em breve faremos mantos mágicos.", "Suas mãos são desajeitadas para a agulha. Foque no que você já sabe fazer.");
                }
                // ===============================================
                // 🧪 PARACELSO: Alquimista (Capital)
                // ===============================================
                else if (npcId.includes('paracelso')) {
                    if (!p.quests["q5_thorek_profissao"] || p.quests["q5_thorek_profissao"].status !== 'resgatada') window.mostrarDialogoRPG("Alquimista Paracelso", "Saia do meu laboratório! Só atendo licenciados pelo Thorek.");
                    else interagirMestre('paracelso', "Alquimista Paracelso", "A condensação de ectoplasma requer precisão... quer aprender?", "Os caldeirões estão fervendo! Logo faremos poções poderosas.", "Você não tem a mente de um cientista. Vá trabalhar na sua guilda.");
                }
            });

            // Nome legível sobre qualquer chão: texto claro, contorno escuro e faixa azul-marinho.
            npc.label = this.scene.add.text(posX, posY - 30, nome, {
                fontSize: '11px',
                fontStyle: 'bold',
                color: '#f6ead0',
                fontFamily: 'Cinzel, Georgia, serif',
                stroke: '#0b1320',
                strokeThickness: 3,
                backgroundColor: 'rgba(9, 16, 28, 0.72)',
                padding: { x: 5, y: 2 }
            }).setOrigin(0.5).setDepth(30);

            this.npcs[id] = npc;

            if (typeof this.scene.gerarAnimacoes === 'function') {
                try { this.scene.gerarAnimacoes(skinFinal); } catch(e) {}
            }

            const dist = Phaser.Math.Distance.Between(posX, posY, destinoX, destinoY);
            if (dist > 5) {
                const duracao = (dist / 80) * 1000;
                let animDir = (Math.abs(destinoX - posX) > Math.abs(destinoY - posY)) ? 
                           (destinoX > posX ? 'right' : 'left') : (destinoY > posY ? 'down' : 'up');
                const nomeAnim = animDir + '_' + skinFinal;
                
                if (this.scene.anims.exists(nomeAnim)) {
                    npc.anims.play(nomeAnim, true);
                }

                this.scene.tweens.add({
                    targets: [npc, npc.label],
                    x: destinoX,
                    y: (target) => target === npc.label ? destinoY - 30 : destinoY,
                    duration: duracao,
                    onComplete: () => {
                        try {
                            if(npc && npc.anims) npc.anims.stop();
                            if(npc) npc.setFrame(1);
                        } catch(e){}
                    }
                });
            } else {
                npc.setFrame(1);
            }
        } catch (e) {
            console.error("Erro na criação do NPC:", e);
        }
    }
}

// ==========================================
// LÓGICA DE MISSÕES COM O NOVO DIÁLOGO
// ==========================================
window.interagirComNPC = async function(idMissao, nomeNPC, falaInicial, falaIncompleta, falaConcluida, reqLevel, acaoEspecial) {
    try {
        const charId = localStorage.getItem("jogadorEldoraID");
        const p = window.perfilDadosGlobais; 
        
        if (!p) {
            window.mostrarDialogoRPG("Sistema", "Aguarde, lendo pergaminhos...");
            return;
        }

        if (!p.quests) p.quests = {};
        const questAtual = p.quests[idMissao];

        const executarAcaoEspecial = () => {
            if (acaoEspecial === 'abrir_menu_classes' || acaoEspecial === 'abrir_menu_classes_necromante') {
                if (typeof window.abrirModalClasses === 'function') {
                    window.abrirModalClasses(acaoEspecial === 'abrir_menu_classes_necromante');
                }
            } 
            // 🔨 CORREÇÃO DO THOREK (Profissões)
            else if (acaoEspecial === 'abrir_menu_profissoes') {
                // Tenta chamar a função do modal de profissão, ou abre a aba direto
                if (typeof window.abrirModalProfissoes === 'function') {
                    window.abrirModalProfissoes();
                } else if (typeof window.abrirAba === 'function') {
                    window.abrirAba('profissoes'); // Substitua 'profissoes' pelo ID da sua aba se for diferente
                } else {
                    window.avisoEldora("Acesso Liberado! O menu de Profissões do Thorek precisa ser criado/conectado.");
                }
            } 
           // 🔮 CORREÇÃO DA SELENE (Grimório do Nível 17)
            else if (acaoEspecial === 'abrir_menu_magias') {
                if (typeof window.alertaEldora === 'function') {
                    window.alertaEldora("Grimório Desperto!", "Acesse a sua Mochila e clique na aba de Magias para equipar seu novo poder.", "sucesso");
                } else {
                    window.mostrarDialogoRPG("Sistema", "Magia liberada! Abra seu Perfil e acesse a aba Magias para equipar.");
                }
            }
        };

        if (!questAtual) {
            window.mostrarDialogoRPG(nomeNPC, falaInicial);
            p.quests[idMissao] = { 
                titulo: `Missão: ${nomeNPC}`, 
                objetivo: `Alcance o Nível ${reqLevel} e fale com ${nomeNPC}.`, 
                status: "em_andamento" 
            };

            fetch('/api/quest/iniciar', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ user_id: charId, quest_id: idMissao, quest_data: p.quests[idMissao] })
            }).catch(()=>{});
            return;
        }

        if (questAtual.status === 'em_andamento') {
            if (p.level >= reqLevel) {
                try {
                    let resposta, dados;

                    // 👇 INTERCEPTA A MISSÃO 6 PARA COBRAR OS ITENS 👇
                    if (idMissao === "q6_selene_grimorio") {
                        resposta = await fetch('/api/npc/missao/grimorio', {
                            method: 'POST',
                            headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({ user_id: charId })
                        });
                        dados = await resposta.json();
                    } else {
                        // Rota normal para missões que só pedem nível
                        resposta = await fetch('/api/quest/completar', {
                            method: 'POST',
                            headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({ user_id: charId, quest_id: idMissao })
                        });
                        dados = await resposta.json();
                    }

                    if (dados.sucesso) {
                        window.mostrarDialogoRPG(nomeNPC, falaConcluida, executarAcaoEspecial);
                        p.quests[idMissao].status = 'resgatada';
                        
                        // Opcional: Um alerta bonitão na tela avisando que a skill chegou!
                        if (idMissao === "q6_selene_grimorio" && typeof window.alertaEldora === 'function') {
                            window.alertaEldora("Grimório Desperto", "Você aprendeu sua primeira habilidade de classe!", "sucesso");
                        }

                        if (typeof carregarMeuPerfil === 'function') carregarMeuPerfil(); 
                    } else {
                        // O servidor vai devolver exatamente o que faltou (ex: faltam 2 ectoplasmas)
                        window.mostrarDialogoRPG("Selene Irritada", dados.erro);
                    }
                } catch (e) {
                    console.error("Erro ao completar missão:", e);
                }
            } else {
                window.mostrarDialogoRPG(nomeNPC, falaIncompleta);
            }
            return;
        }

        if (questAtual.status === 'resgatada') {
            // 🔍 BUSCA PELA PRÓXIMA MISSÃO NA LORE
            const todasQuests = [
                {id: "q4_selene_classe", lvl: 5, nome: "Despertar"},
                {id: "q5_thorek_profissao", lvl: 7, nome: "Profissão"},
                {id: "q6_selene_grimorio", lvl: 17, nome: "Grimório"},
                {id: "q7_selene_guildas", lvl: 20, nome: "Reconhecimento"}
            ];

            // Encontra qual seria a próxima missão deste NPC específico
            const proxima = todasQuests.find(q => {
                const dadosQ = p.quests[q.id];
                return (!dadosQ || dadosQ.status !== 'resgatada');
            });

            if (proxima && p.level < proxima.lvl) {
                window.mostrarDialogoRPG(nomeNPC, `Você concluiu sua tarefa anterior, mas sua alma ainda não é forte o suficiente para o próximo passo. Retorne quando alcançar o Nível ${proxima.lvl}.`);
            } else {
                window.mostrarDialogoRPG(nomeNPC, "Você já cumpriu seu dever aqui por enquanto. Siga sua jornada, herói.");
            }
            
            if (executarAcaoEspecial) executarAcaoEspecial();
            return;
        }

    } catch (err) {}
};

// ==========================================
// SISTEMA DE ESCOLHA DE CLASSES (ARQUIMAGA SELENE)
// ==========================================

window.abrirModalClasses = function(necromanteRevelado = false) {
    // Se já existe, apenas mostra e garante que volta para a tela inicial de grade
    const modalExistente = document.getElementById('modal-escolha-classe');
    if (modalExistente && !necromanteRevelado) {
        modalExistente.style.display = 'flex';
        if (typeof window.voltarGradeClasses === 'function') window.voltarGradeClasses();
        return;
    }
    if (modalExistente) {
        modalExistente.remove();
        document.getElementById('estilo-modal-escolha-classe')?.remove();
    }

    const rotaNecromanteEpica = window.perfilDadosGlobais?.quests?.q8_selene_eco_das_catacumbas?.status === 'resgatada';

    const estiloRPG = `
        <style id="estilo-modal-escolha-classe">
            #modal-escolha-classe * { box-sizing: border-box; }
            .classe-modal-overlay {
                position: fixed; inset: 0; z-index: 100005; display: flex; justify-content: center; align-items: center;
                width: 100%; height: 100vh; height: 100dvh; padding: 12px; overflow: hidden;
                background: rgba(3, 10, 16, 0.82); backdrop-filter: blur(8px);
            }
            .classe-modal-painel {
                width: min(100%, 500px); max-height: calc(100vh - 24px); max-height: calc(100dvh - 24px);
                min-height: 0; padding: clamp(16px, 4vw, 24px); display: flex; flex-direction: column; overflow: hidden;
                background: linear-gradient(150deg, #10202a 0%, #14243b 58%, #0b1b20 100%);
                border: 1px solid rgba(201, 164, 92, 0.82); border-radius: 18px;
                box-shadow: 0 18px 54px rgba(0, 0, 0, 0.62), inset 0 1px rgba(244, 234, 210, 0.06);
            }
            .classe-grade-tela { display: flex; flex: 1 1 auto; flex-direction: column; width: 100%; min-height: 0; overflow: hidden; }
            #tela-detalhes-classe { min-height: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; }
            .classe-btn {
                background: linear-gradient(180deg, rgba(30,41,59,0.9) 0%, rgba(15,23,42,0.9) 100%);
                min-width: 0; border: 1px solid #49606d; border-radius: 12px; padding: 10px 4px; cursor: pointer;
                display: flex; flex-direction: column; align-items: center; justify-content: center;
                transition: all 0.2s; color: #cbd5e1; box-shadow: 0 4px 6px rgba(0,0,0,0.4);
            }
            .classe-btn:hover {
                transform: translateY(-2px); border-color: var(--cor-classe, #facc15);
                box-shadow: 0 0 15px var(--cor-classe, #facc15); color: #fff;
            }
            .classe-btn-necromante { border-color: rgba(192,132,252,0.75); background: linear-gradient(180deg, rgba(53,35,79,0.96), rgba(15,23,42,0.96)); }
            .classe-selo-necromante { color: #e9d5ff; font: 700 0.58em Arial,sans-serif; margin-top: 5px; text-align: center; }
            .classe-nome { 
                max-width: 100%; font-size: clamp(0.62rem, 2.8vw, 0.8rem); line-height: 1.2; font-weight: 900; font-family: 'Cinzel', serif;
                letter-spacing: 0.25px; text-transform: uppercase; margin-top: 7px; text-align: center; overflow-wrap: anywhere;
            }
            .btn-voltar {
                position: static; align-self: flex-start; display: inline-flex; align-items: center; gap: 7px;
                margin: 0 0 4px; padding: 9px 13px; cursor: pointer; transition: 0.2s;
                background: rgba(18, 37, 43, 0.88); border: 1px solid rgba(211, 190, 132, 0.3); border-radius: 10px;
                color: #d8e0df; font-family: 'Segoe UI', Arial, sans-serif; font-size: 0.84rem; font-weight: 700;
            }
            .btn-voltar:hover { background: #183139; color: #f4ead2; border-color: #c9a45c; }
            .classe-detalhe-tela {
                display: flex; flex: 1 1 auto; flex-direction: column; gap: 10px; width: 100%; min-height: 0;
                max-height: calc(100vh - 72px); max-height: calc(100dvh - 72px);
                overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain;
            }
            .classe-detalhe-conteudo {
                display: flex; flex-direction: column; align-items: stretch; gap: 12px; text-align: center;
                width: 100%; min-width: 0; padding: 0 1px 4px;
            }
            .classe-detalhe-arte {
                position: relative; width: 100%; height: clamp(144px, 27dvh, 188px); flex: 0 0 auto;
                display: flex; justify-content: center; align-items: flex-end; overflow: hidden;
                background: radial-gradient(ellipse at 50% 72%, rgba(122, 67, 184, 0.25), rgba(20, 36, 59, 0.24) 48%, rgba(11, 27, 32, 0.4) 78%);
                border: 1px solid rgba(169, 129, 220, 0.26); border-radius: 16px;
                box-shadow: inset 0 1px rgba(244, 234, 210, 0.04), 0 10px 24px rgba(0, 0, 0, 0.2);
            }
            .classe-detalhe-arte img {
                position: relative; z-index: 1; max-width: 100%; max-height: 100%; object-fit: contain; object-position: bottom;
                animation: floatImgGigante 4s ease-in-out infinite;
            }
            .classe-detalhe-identidade { display: flex; flex-direction: column; align-items: center; gap: 4px; }
            .classe-detalhe-selo {
                color: #b8c4c2; font: 700 0.66rem/1.2 'Segoe UI', Arial, sans-serif;
                letter-spacing: 0.16em; text-transform: uppercase;
            }
            .classe-detalhe-titulo {
                margin: 0; font-family: 'Cinzel', serif; font-size: clamp(1.4rem, 5.8vw, 1.72rem);
                line-height: 1.12; letter-spacing: 0.04em; text-transform: uppercase; text-shadow: 0 2px 8px rgba(0,0,0,0.58);
            }
            .classe-detalhe-descricao {
                width: 100%; padding: 12px 14px; margin: 0; text-align: left;
                color: #d5dedf; font: 400 0.91rem/1.48 'Segoe UI', Arial, sans-serif;
                background: linear-gradient(130deg, rgba(18, 37, 43, 0.92), rgba(11, 27, 32, 0.96));
                border: 1px solid rgba(201, 164, 92, 0.3); border-left: 3px solid #c9a45c; border-radius: 10px;
            }
            .classe-detalhe-descricao strong {
                display: block; margin-bottom: 5px; color: #c9a45c; font: 700 0.64rem/1.2 'Segoe UI', Arial, sans-serif;
                letter-spacing: 0.12em; text-transform: uppercase;
            }
            #btn-confirmar-classe {
                flex: 0 0 auto; min-height: 50px; margin-top: 0; border-radius: 12px;
                font-size: clamp(0.9rem, 3.8vw, 1.02rem); letter-spacing: 0.035em;
            }
            @keyframes floatImgGigante {
                0%, 100% { transform: translateY(0); }
                50% { transform: translateY(-6px); }
            }
            @media (max-height: 560px) {
                .classe-detalhe-tela { max-height: calc(100vh - 48px); max-height: calc(100dvh - 48px); }
                .classe-detalhe-arte { height: clamp(112px, 25dvh, 148px); }
                .classe-detalhe-conteudo { gap: 8px; }
            }
            @media (prefers-reduced-motion: reduce) {
                .classe-detalhe-arte img { animation: none; }
            }
            .btn-confirmar {
                background: linear-gradient(to bottom, #ca8a04, #a16207); border: 2px solid #fef08a; border-radius: 8px;
                color: #fff; font-family: 'Cinzel', serif; font-size: 1.2em; font-weight: bold; padding: 12px 20px;
                cursor: pointer; text-shadow: 1px 1px 2px #000; box-shadow: 0 4px 6px rgba(0,0,0,0.5);
                transition: transform 0.1s, filter 0.2s; margin-top: 20px; width: 100%;
            }
            .btn-confirmar:hover { filter: brightness(1.2); transform: scale(1.02); }
            .btn-confirmar:active { transform: scale(0.95); }
            
            #grid-classes::-webkit-scrollbar { width: 6px; }
            #grid-classes::-webkit-scrollbar-track { background: rgba(0,0,0,0.3); border-radius: 4px; }
            #grid-classes::-webkit-scrollbar-thumb { background: #ca8a04; border-radius: 4px; }
            #grid-classes::-webkit-scrollbar:horizontal { display: none; height: 0; }
            #grid-classes { scrollbar-width: thin; scrollbar-color: #8b6f3c rgba(0,0,0,0.18); }
            @media (max-height: 560px) {
                .classe-modal-overlay { align-items: flex-start; overflow-y: auto; }
                .classe-modal-painel { max-height: none; }
                #grid-classes { max-height: 42vh; max-height: 42dvh; }
            }
            
            .fade-in { animation: fadeInUI 0.3s forwards; }
            @keyframes fadeInUI { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        </style>
    `;

    const classes = [
        { id: 'guerreiro', nome: 'Guerreiro', cor: '#ef4444', desc: 'Mestres do combate corpo-a-corpo. Possuem alta vitalidade e defesa impenetrável.' },
        { id: 'mago', nome: 'Mago', cor: '#3b82f6', desc: 'Canalizam os elementos para causar dano massivo em área, exigindo distância segura.' },
        { id: 'assassino', nome: 'Assassino', cor: '#8b5cf6', desc: 'Furtivos e letais. Especialistas em dano crítico rápido e evasão das sombras.' },
        { id: 'cacador', nome: 'Caçador', cor: '#22c55e', desc: 'Atacam à distância com precisão letal. Sobreviventes natos das florestas.' },
        { id: 'curandeiro', nome: 'Curandeiro', cor: '#facc15', desc: 'A luz do reino. Mantêm aliados vivos e curam ferimentos profundos no calor da batalha.' },
        { id: 'berserker', nome: 'Berserker', cor: '#dc2626', desc: 'Movidos pela fúria crua. Trocam sua defesa por um poder de ataque devastador.' },
        { id: 'samurai', nome: 'Samurai', cor: '#64748b', desc: 'Disciplinados e imponentes. Desferem cortes precisos com velocidade inigualável.' },
        { id: 'monge', nome: 'Monge', cor: '#f97316', desc: 'Lutadores espirituais que combinam artes marciais fluídas com energia vital interior.' },
        { id: 'bardo', nome: 'Bardo', cor: '#ec4899', desc: 'Inspiram aliados com melodias mágicas, concedendo vantagens e fortalecendo o grupo.' }
    ];
    if (rotaNecromanteEpica) {
        classes.length = 0;
        classes.push({
            id: 'necromante', nome: 'Necromante', cor: '#c084fc',
            desc: 'O ritual das Catacumbas permite trocar sua classe atual pelo caminho do Necromante.'
        });
    } else if (necromanteRevelado) {
        classes.push({
            id: 'necromante', nome: 'Necromante', cor: '#c084fc',
            desc: 'Canaliza energia arcana e estabelece vínculos com as almas que ainda não encontraram descanso.'
        });
    }

    window.dadosClassesEldora = classes;
    window.classeSelecionadaEldora = null;

    let generoSalvo = localStorage.getItem("generoEscolhido") || "masculino";
    let sufixo = (generoSalvo === "feminino") ? "_f" : "_m";
    const LINK_GITHUB_ROSTOS = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/avatares/class_selec/";

    let botoesHtml = classes.map(c => {
        let urlIconeRosto = `${LINK_GITHUB_ROSTOS}${c.id}${sufixo}.png`;
        return `
        <button class="classe-btn${c.id === 'necromante' ? ' classe-btn-necromante' : ''}" style="--cor-classe: ${c.cor};" onclick="window.selecionarClasseNaUI('${c.id}')">
            <img src="${urlIconeRosto}" alt="${c.nome}" 
                 style="width: min(60px, 16vw); height: min(60px, 16vw); object-fit: contain; object-position: center; display: block; filter: drop-shadow(0 3px 3px rgba(0,0,0,0.8));"
                 onerror="this.src='https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/avatares/avatar_padrao_m.png'">
            <span class="classe-nome" style="color: ${c.cor}">${c.nome}</span>
                    ${c.id === 'necromante' ? `<span class="classe-selo-necromante">${rotaNecromanteEpica ? 'RITUAL CONCLUÍDO' : 'CAMINHO REVELADO'}</span>` : ''}
        </button>
        `;
    }).join('');

    const htmlModal = `
        ${estiloRPG}
        <div id="modal-escolha-classe" class="classe-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="titulo-escolha-classe">
            <div class="classe-modal-painel" style="position: relative;">
                
                <!-- ============================== -->
                <!-- TELA 1: A GRADE DE ROSTOS -->
                <!-- ============================== -->
                <div id="tela-grade-classes" class="classe-grade-tela fade-in">
                    <h2 id="titulo-escolha-classe" style="color: #facc15; font-family: 'Cinzel', serif; margin: 0 0 5px 0; text-align: center; font-size: clamp(1.45rem, 6vw, 1.8rem); line-height: 1.2; text-shadow: 1px 1px 1px #000;">O Despertar da Alma</h2>
                    <p style="color: #b8c4c2; font-size: 0.9em; text-align: center; margin: 8px 0 14px; line-height: 1.45;">${rotaNecromanteEpica ? 'O ritual das Catacumbas revelou um novo caminho. Você pode abraçar a Centelha do Necromante.' : necromanteRevelado ? 'A jornada revelou um caminho raro. Qual destino você escolhe?' : 'Qual caminho guiará seu destino?'}</p>
                    
                    <div id="grid-classes" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(8px, 2vw, 12px); flex: 1 1 auto; min-height: 0; max-height: 100%; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; align-content: start; width: 100%; min-width: 0; padding: 4px;">
                        ${botoesHtml}
                    </div>
                    
                    <button onclick="document.getElementById('modal-escolha-classe').style.display='none'" style="margin-top: 12px; flex: 0 0 auto; align-self: center; min-height: 42px; padding: 8px 25px; background: rgba(11,27,32,0.72); border: 1px solid #e66b62; color: #f4ead2; border-radius: 8px; cursor: pointer; font-weight: bold; font-family: 'Cinzel', serif;">Pensar Mais</button>
                </div>

                <!-- ============================== -->
                <!-- TELA 2: OS DETALHES DA CLASSE -->
                <!-- ============================== -->
                <div id="tela-detalhes-classe" class="classe-detalhe-tela" style="display: none; position: relative;">
                    <!-- Botão Pequeno de Voltar -->
                    <button class="btn-voltar" onclick="window.voltarGradeClasses()">⬅ Voltar</button>
                    
                    <!-- Espaço que será preenchido pelo JS -->
                    <div class="classe-detalhe-identidade">
                        <span class="classe-detalhe-selo">Caminho selecionado</span>
                        <h3 id="titulo-detalhe-classe" class="classe-detalhe-titulo"></h3>
                    </div>
                    <div id="conteudo-detalhes" class="classe-detalhe-conteudo">
                    </div>
                    
                    <button id="btn-confirmar-classe" class="btn-confirmar" onclick="window.dispararConfirmacao()">Abraçar Destino</button>
                </div>

            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', htmlModal);
};

// 4. Lógica de UI: Mostra a descrição ao clicar, mas não confirma a compra ainda
window.selecionarClasseNaUI = function(classeId) {
    const classe = window.dadosClassesEldora.find(c => c.id === classeId);
    if (!classe) return;
    window.classeSelecionadaEldora = classe;

    let generoSalvo = localStorage.getItem("generoEscolhido") || "masculino";
    let sufixo = (generoSalvo === "feminino") ? "_f" : "_m";

    // 👉 O CAMINHO EXATO: Com "refs/heads/main" e o "_full.png" no final da string!
    const LINK_GITHUB_CORPO = "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/corpo_completo/";
    const urlImagemPersonagem = `${LINK_GITHUB_CORPO}${classe.id}${sufixo}_full.png`;

    // Troca as telas
    document.getElementById('tela-grade-classes').style.display = 'none';
    const telaDetalhes = document.getElementById('tela-detalhes-classe');
    telaDetalhes.style.display = 'flex';
    telaDetalhes.classList.remove('fade-in');
    void telaDetalhes.offsetWidth; // Força reinício da animação
    telaDetalhes.classList.add('fade-in');

    const conteudo = document.getElementById('conteudo-detalhes');
    
    conteudo.innerHTML = `
        <div class="classe-detalhe-arte">
            <img src="${urlImagemPersonagem}" 
                 alt="${classe.nome}" 
                 onerror="this.src='https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/avatares/avatar_padrao_m.png'" 
                 style="filter: drop-shadow(0 10px 20px ${classe.cor});">
        </div>

        <div class="classe-detalhe-descricao">
            <strong>Sobre este caminho</strong>
            <span>${classe.desc}</span>
        </div>
    `;
    const tituloDetalhe = document.getElementById('titulo-detalhe-classe');
    if (tituloDetalhe) {
        tituloDetalhe.textContent = classe.nome;
        tituloDetalhe.style.color = classe.cor;
    }
};

// Não esqueça de manter a função de disparo abaixo delas:
window.dispararConfirmacao = function() {
    const classe = window.classeSelecionadaEldora;
    if (!classe) return;
    const ritualNecromanteEpico = window.perfilDadosGlobais?.quests?.q8_selene_eco_das_catacumbas?.status === 'resgatada'
        && classe.id === 'necromante';

    // Cria um modal de confirmação estilo RPG (sem usar o alert do navegador!)
    let modalConfirm = document.getElementById('modal-confirm-rpg');
    if (!modalConfirm) {
        modalConfirm = document.createElement('div');
        modalConfirm.id = 'modal-confirm-rpg';
        modalConfirm.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.9); z-index: 100010; display: flex; justify-content: center; align-items: center; backdrop-filter: blur(4px);';
        document.body.appendChild(modalConfirm);
    }

    modalConfirm.innerHTML = `
        <div style="background: linear-gradient(145deg, #0f172a, #1e293b); border: 2px solid #ca8a04; border-radius: 12px; padding: 30px; text-align: center; max-width: 400px; box-shadow: 0 0 30px rgba(202, 138, 4, 0.4);">
            <h3 style="color: ${ritualNecromanteEpico ? '#c084fc' : '#ef4444'}; font-family: 'Cinzel', serif; font-size: 1.5em; margin-top: 0; text-shadow: 2px 2px 4px #000;">${ritualNecromanteEpico ? 'Ritual das Almas' : 'Caminho Sem Volta'}</h3>
            <p style="color: #cbd5e1; font-size: 1.1em; margin-bottom: 25px; line-height: 1.5;">${ritualNecromanteEpico ? 'O ritual permitirá trocar sua classe atual pelo caminho do ' : 'Tem certeza que deseja abraçar o caminho do '}<strong style="color: ${classe.cor}; text-transform: uppercase;">${classe.nome}</strong>?<br><br>${ritualNecromanteEpico ? 'Seus atributos e aparência serão recalculados para a nova classe.' : 'Esta escolha moldará seus atributos para sempre!'}</p>
            ${ritualNecromanteEpico ? '<div id="ritual-perdas" style="text-align:left;color:#e2e8f0;font-size:.92em;line-height:1.45;margin:-10px 0 20px;max-height:38vh;overflow-y:auto;">Consultando o que o ritual leva embora…</div>' : ''}
            <div style="display: flex; gap: 15px; justify-content: center;">
                <button onclick="document.getElementById('modal-confirm-rpg').style.display='none'" style="padding: 10px 20px; background: #334155; border: 1px solid #64748b; color: #f8fafc; border-radius: 6px; cursor: pointer; font-weight: bold; flex: 1; font-family: 'Cinzel', serif;">Repensar</button>
                <button onclick="window.executarEscolhaClasse('${classe.id}', '${classe.nome}')" style="padding: 10px 20px; background: linear-gradient(180deg, #10b981, #059669); border: 1px solid #047857; color: white; border-radius: 6px; cursor: pointer; font-weight: bold; flex: 1; box-shadow: 0 4px 6px rgba(0,0,0,0.5); font-family: 'Cinzel', serif;">Aceitar Destino</button>
            </div>
        </div>
    `;
    modalConfirm.style.display = 'flex';
    if (ritualNecromanteEpico) window.mostrarPerdasRitualNecromante();
};

// Ritual tardio: lista o que a classe atual perde antes da confirmação.
window.mostrarPerdasRitualNecromante = async function() {
    const caixa = document.getElementById('ritual-perdas');
    if (!caixa) return;
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    try {
        const id = localStorage.getItem("jogadorEldoraID");
        const res = await fetch(`/api/player/previa_ritual_necromante?user_id=${encodeURIComponent(id || '')}`);
        const d = await res.json();
        if (!d.sucesso) throw new Error(d.erro || 'falha');
        if (['', 'aventureiro', 'aprendiz'].includes(String(d.classe_atual || ''))) { caixa.remove(); return; }
        const itens = [];
        if (d.evolucao) itens.push(`<li>A evolução <strong>${esc(d.evolucao.nome)}</strong>.</li>`);
        if (d.habilidades?.length) itens.push(`<li>${d.habilidades.length} habilidade(s): ${d.habilidades.map(h => `<strong>${esc(h.nome)}</strong>`).join(', ')}.</li>`);
        if (d.equipamentos?.length) itens.push(`<li>${d.equipamentos.length} equipamento(s) exclusivo(s) saem do corpo e voltam para a mochila: ${d.equipamentos.map(e => esc(e.nome)).join(', ')}.</li>`);
        caixa.innerHTML = `
            <div style="border:1px solid rgba(239,68,68,.55);background:rgba(127,29,29,.25);border-radius:8px;padding:10px 12px;">
                <strong style="color:#fca5a5;">Ao deixar o caminho de ${esc(d.nome_classe)}, você perde:</strong>
                ${itens.length ? `<ul style="margin:6px 0 0 18px;padding:0;">${itens.join('')}</ul>` : '<div style="margin-top:6px;">Nada além da classe atual.</div>'}
                <div style="margin-top:8px;color:#e9d5ff;">Você recebe <strong>Levantar Esqueletos</strong>, já equipada.</div>
            </div>`;
    } catch (e) {
        caixa.innerHTML = '<div style="color:#fca5a5;">Não foi possível consultar o que muda. Feche e tente de novo antes de aceitar.</div>';
    }
};

window.executarEscolhaClasse = async function(classeId, nomeDaClasse) {

    document.getElementById('modal-confirm-rpg').style.display = 'none';

    const charId =
        localStorage.getItem("jogadorEldoraID");

    const meuNome =
        localStorage.getItem("jogadorEldoraNome")
        || "Um herói";

    try {

        // =====================================================
        // ⚔️ ROTA OFICIAL DE ESCOLHA DE CLASSE
        //
        // Esta rota:
        // - troca a classe
        // - equipa a skin
        // - equipa o avatar
        // - desbloqueia skin/avatar
        // - enche HP/MP
        // - conclui q4_selene_classe
        // =====================================================

        const res = await fetch(
            '/api/player/escolher_classe',
            {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify({
                    user_id: charId,
                    nova_classe: classeId
                })
            }
        );

        const dados = await res.json();


        // IMPORTANTE:
        // essa rota retorna "sucesso"
        if (dados.sucesso) {

            // =================================================
            // 🎭 ATUALIZA A SKIN LOCAL
            //
            // mapa.js dá prioridade para:
            // localStorage.getItem("skinEquipada")
            //
            // então precisamos substituir a skin antiga ANTES
            // do reload.
            // =================================================

            let generoSalvo =
                localStorage.getItem("generoEscolhido")
                || "masculino";

            let generoCurto =
                generoSalvo === "feminino"
                    ? "f"
                    : "m";

            const novaSkinId =
                `${classeId}_${generoCurto}`;

            localStorage.setItem(
                "skinEquipada",
                novaSkinId
            );

            window.minhaSkinAtual =
                novaSkinId;


            // =================================================
            // 🔄 ATUALIZA MEMÓRIA DO PERFIL
            // =================================================

            if (window.perfilDadosGlobais) {

                window.perfilDadosGlobais.class =
                    classeId;

                window.perfilDadosGlobais.class_key =
                    classeId;

                window.perfilDadosGlobais.equipped_skin =
                    novaSkinId;

                window.perfilDadosGlobais.avatar_customizado =
                    novaSkinId;
            }


            document.getElementById(
                'modal-escolha-classe'
            ).style.display = 'none';


            // =================================================
            // 🌍 EVENTO GLOBAL
            // =================================================

            if (window.eldoraSocket) {

                window.eldoraSocket.emit(
                    'dispararEventoGlobal',
                    {
                        efeito: 'despertar_classe',
                        jogador_id: charId,
                        jogador_nome: meuNome,
                        classe: nomeDaClasse
                    }
                );

                window.eldoraSocket.emit(
                    'enviarMensagemChat',
                    {
                        texto:
                            `O céu sobre a capital escureceu... ` +
                            `${meuNome} despertou como um poderoso ` +
                            `${nomeDaClasse}!`
                    }
                );
            }


            // =================================================
            // ✨ ANIMAÇÃO E RELOAD
            // =================================================

            if (
                typeof window.animarDespertarClasse
                === 'function'
            ) {

                window.animarDespertarClasse(
                    nomeDaClasse,
                    async () => {
                        // Mostra o prêmio do despertar antes de recarregar.
                        if (dados.mensagem_premio && typeof window.alertaEldora === 'function') {
                            await window.alertaEldora('Arquimaga Selene', dados.mensagem_premio, 'sucesso');
                        }
                        window.location.reload();
                    }
                );

            } else {

                if (dados.mensagem_premio && typeof window.alertaEldora === 'function') {
                    await window.alertaEldora('Arquimaga Selene', dados.mensagem_premio, 'sucesso');
                }
                window.location.reload();
            }

        } else {

            window.avisoEldora(
                "A Arquimaga Selene encontrou uma distorção: "
                + (dados.erro || "Erro desconhecido.")
            );
        }

    } catch (e) {

        console.error(
            "Erro ao escolher classe:",
            e
        );

        window.avisoEldora(
            "Erro de conexão ao canalizar a magia."
        );
    }
};

window.voltarGradeClasses = function() {
    // Esconde a Tela de Detalhes
    document.getElementById('tela-detalhes-classe').style.display = 'none';
    
    // Mostra a Tela de Grade novamente com animação
    const telaGrade = document.getElementById('tela-grade-classes');
    telaGrade.style.display = 'flex';
    telaGrade.classList.remove('fade-in');
    void telaGrade.offsetWidth; // Força reinício da animação
    telaGrade.classList.add('fade-in');
};

// ==========================================
// 🔔 SISTEMA DE NOTIFICAÇÕES GLOBAIS
// ==========================================
window.ativarNotificacaoPergaminho = function() {
    const badge = document.getElementById('quest-badge');
    if (badge) {
        badge.style.display = 'block';
    }
    if (typeof window.AudioManager !== 'undefined') {
        window.AudioManager.tocarSFX('som_notificacao'); // Toca um barulhinho se tiver
    }
};

// ==========================================
// 🎓 CERIMÔNIA DE MAESTRIA (RESGATE DE SELO)
// ==========================================
window.tentarResgatarSelo = async function(npcId, nomeNPC) {
    const charId = localStorage.getItem("jogadorEldoraID");
    
    try {
        const res = await fetch('/api/npc/resgatar_maestria', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: charId, npc_id: npcId })
        });
        
        const data = await res.json();

        if (data.success) {
            window.fecharDialogoRPG(); // Fecha a caixinha de diálogo
            
            // Um alerta épico de sucesso!
            if (window.alertaEldora) {
                window.alertaEldora("MAESTRIA ALCANÇADA", "Você recebeu o Selo de Maestria! A marca dourada agora repousa na sua mochila.", "sucesso");
            }
            
            // Acende a notificação do Pergaminho
            if (typeof window.ativarNotificacaoPergaminho === 'function') {
                window.ativarNotificacaoPergaminho();
            }
            
            // Atualiza os dados na tela (Inventário)
            if (typeof window.carregarMeuPerfil === 'function') window.carregarMeuPerfil();
            
        } else {
            window.mostrarDialogoRPG(nomeNPC, data.error);
        }
    } catch (e) {
        console.error("Erro ao resgatar o selo:", e);
        window.mostrarDialogoRPG(nomeNPC, "A magia falhou. Tente novamente mais tarde.");
    }
};

