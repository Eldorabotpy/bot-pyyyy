// ============================================================
// 🌀 PORTAL MANAGER - MUNDO DE ELDORA
// ============================================================
// Responsável pelos portais colocados no Tiled.
// Neste primeiro estágio:
// - encontra a camada "Portais"
// - lê posição e tamanho
// - cria o sprite HD
// - executa a animação
// ============================================================

class PortalManager {

    constructor(scene, map) {

        this.scene = scene;
        this.map = map;

        this.portais = [];

        // Portal que o jogador clicou de longe.
        // Quando chegar perto, a interação continua automaticamente.
        this.portalPendente = null;


        // ============================================================
        // 🌍 REGIÕES DO SISTEMA DE PORTAIS
        // ============================================================

        this.regioesPortal = {

            capital_eldora: {
                nome: 'Capital de Eldora',
                icone: '🏰',
                descricao: 'Coração do Reino',
                imagem: 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/portal/capital_eldora.jpg'
            },

            pradaria_inicial: {
                nome: 'Pradaria Inicial',
                icone: '🌿',
                descricao: 'Campos verdes de Eldora',
                niveis: [1, 5],
                imagem: 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/portal/pradaria_inicial.jpg'
            },

            floresta_sombria: {
                nome: 'Floresta Sombria',
                icone: '🌲',
                descricao: 'Terras tomadas pelas sombras',
                niveis: [5, 10],
                imagem: 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/portal/floresta_sombria.jpg'
            },

            pedreira_granito: {
                nome: 'Pedreira de Granito',
                icone: '⛏️',
                descricao: 'Minas e rochas ancestrais',
                niveis: [15, 25],
                imagem: 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/portal/pedreira_granito.jpg'
            },

            campos_linho: {
                nome: 'Campos de Linho',
                icone: '🌾',
                descricao: 'Campos de linho e trilhas rurais',
                niveis: [25, 35],
                imagem: 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/portal/campos_linho.jpg'
            },

            pico_grifo: {
                nome: 'Pico do Grifo',
                icone: '🦅',
                descricao: 'Picos altos dos grifos',
                niveis: [35, 45],
                imagem: 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/portal/pico_grifo.jpg'
            },

            // Chega sempre ao andar 1 (acampamento dos mineiros).
            mina_ferro: {
                nome: 'Mina de Ferro',
                icone: '⛏️',
                descricao: 'Túneis de ferro abandonados',
                niveis: [45, 55],
                imagem: 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/portal/mina_ferro.jpg'
            }

        };


        // Menu aberto atualmente
        this.menuPortal = null;


        // ============================================================
        // 🎟️ PASSE DE VIAGEM
        // ============================================================
        // false = liberado durante nossos testes
        // true  = futuramente exige o Passe
        // ============================================================

        this.EXIGIR_PASSE_PORTAL = false;


        this.criarAnimacao();
        this.carregarPortaisDoTiled();

        // ==========================================
        // 🎭 PROFUNDIDADE DINÂMICA DOS PORTAIS
        // ==========================================
        this.scene.events.on(
            'update',
            this.atualizarProfundidade,
            this
        );

        // Evita duplicar o evento quando troca de mapa
        this.scene.events.once('shutdown', () => {

            this.scene.events.off(
                'update',
                this.atualizarProfundidade,
                this
            );

        });

    }
    // ============================================================
    // 🎭 PROFUNDIDADE DINÂMICA
    // ============================================================

    atualizarProfundidade() {

        const player = this.scene.player;

        if (!player) {
            return;
        }

        this.portais.forEach(item => {
 
            const portal = item.sprite;

            if (!portal) {
                return;
            }


            // Linha imaginária próxima à parte superior
            // da base de pedra do portal.
            // Linha localizada aproximadamente no começo
            // da plataforma de pedra.
            //
            // Jogador acima desta linha:
            // fica ATRÁS do portal.
            //
            // Jogador abaixo desta linha:
            // fica NA FRENTE do portal.
            const linhaProfundidade =
                portal.y -
                (portal.displayHeight * 0.32);

            // ==========================================
            // 👤 JOGADOR ESTÁ ATRÁS DO PORTAL
            // ==========================================

           if (player.y < linhaProfundidade) {

            portal.setDepth(16);

            }

            // ==========================================
            // 👤 JOGADOR ESTÁ NA FRENTE DO PORTAL
            // ==========================================

            else {

                portal.setDepth(10);

            }

        });

        // ============================================================
        // 🚶 JOGADOR ESTÁ INDO ATÉ UM PORTAL
        // ============================================================

        if (this.portalPendente) {

            const item =
                this.portalPendente;

            const portal =
                item.sprite;


            const portalX =
                portal.x +
                (portal.displayWidth / 2);

            const portalY =
                portal.y - 20;


            const distancia =
                Phaser.Math.Distance.Between(
                    player.x,
                    player.y,
                    portalX,
                    portalY
                );


            // Chegou suficientemente perto.
            if (distancia <= 75) {

                // Limpa primeiro para não executar várias vezes.
                this.portalPendente = null;


                if (
                    typeof this.scene.pararPersonagem
                    === 'function'
                ) {

                    this.scene.pararPersonagem();

                } else {

                    player.body.stop();

                    this.scene.isMoving = false;

                }


                // Continua a interação do portal.
                this.usarPortal(item);

            }

        }
    }

    
    // ============================================================
    // 🌀 CRIA A ANIMAÇÃO GLOBAL DO PORTAL
    // ============================================================

    criarAnimacao() {

        if (
            this.scene.anims.exists(
                'portal_regiao_anim'
            )
        ) {
            return;
        }


        this.scene.anims.create({

            key: 'portal_regiao_anim',

            frames:
                this.scene.anims.generateFrameNumbers(
                    'portal_regiao',
                    {
                        start: 0,
                        end: 4
                    }
                ),

            frameRate: 8,

            repeat: -1

        });

    }


    // ============================================================
    // 🗺️ LÊ A CAMADA "Portais" DO TILED
    // ============================================================

    carregarPortaisDoTiled() {

        const camada =
            this.map.getObjectLayer(
                'Portais'
            );


        if (
            !camada ||
            !Array.isArray(camada.objects)
        ) {

            console.log(
                `🌀 Nenhuma camada Portais encontrada em ${this.scene.regiaoAtual}`
            );

            return;
        }


        console.log(
            `🌀 Portais encontrados em ${this.scene.regiaoAtual}:`,
            camada.objects.length
        );


        camada.objects.forEach(
            objetoTiled => {

                this.criarPortal(
                    objetoTiled
                );

            }
        );

    }


    // ============================================================
    // ✨ CRIA UM PORTAL
    // ============================================================

    criarPortal(objetoTiled) {

        // ------------------------------------------
        // PROPRIEDADES PERSONALIZADAS DO TILED
        // ------------------------------------------

        const propriedades = {};

        if (
            Array.isArray(
                objetoTiled.properties
            )
        ) {

            objetoTiled.properties.forEach(
                propriedade => {

                    propriedades[
                        propriedade.name
                    ] = propriedade.value;

                }
            );
        }


        // Futuramente poderemos ter outros objetos
        // dentro da mesma camada.
        if (
            propriedades.tipo &&
            propriedades.tipo !== 'portal_regiao'
        ) {
            return;
        }


        // ------------------------------------------
        // TAMANHO DEFINIDO DIRETAMENTE NO TILED
        // ------------------------------------------

        const largura =
            Number(objetoTiled.width) || 130;

        const altura =
            Number(objetoTiled.height) || 160;


        // ============================================================
        // 🌀 PORTAL ÚNICO
        // ============================================================

        const portal =
            this.scene.add.sprite(
                objetoTiled.x,
                objetoTiled.y,
                'portal_regiao'
            );

        portal
            .setOrigin(0, 1)
            .setDisplaySize(
                largura,
                altura
            )
            .setDepth(10);


        // ============================================================
        // 🆔 IDENTIFICAÇÃO
        // ============================================================

        portal.portalId =
            propriedades.portal_id ||
            objetoTiled.name ||
            null;

        portal.tipoPortal =
            propriedades.tipo ||
            'portal_regiao';


        // ============================================================
        // ✨ ANIMAÇÃO
        // ============================================================

        portal.play(
            'portal_regiao_anim'
        );


        // ============================================================
        // 📦 REGISTRA
        // ============================================================

        const registro = {

            portalId: portal.portalId,

            sprite: portal,

            objetoTiled: objetoTiled,

            propriedades: propriedades

        };

        this.portais.push(registro);


        // ============================================================
        // 👆 PORTAL INTERATIVO
        // ============================================================

        portal.setInteractive({
            useHandCursor: true
        });


        portal.on(
            'pointerdown',
            (
                pointer,
                localX,
                localY,
                event
            ) => {

                if (event) {
                    event.stopPropagation();
                }

                this.usarPortal(registro);

            }
        );


        console.log(
            '✅ Portal criado:',
            portal.portalId || '(sem ID)',
            `X=${objetoTiled.x}`,
            `Y=${objetoTiled.y}`,
            `${largura}x${altura}`
        );

    }

    // ============================================================
    // 🌀 USAR PORTAL
    // ============================================================

    usarPortal(item) {

        const player = this.scene.player;

        if (!player) {
            return;
        }


        // Enquanto acabou de entrar no mapa,
        // o portal fica temporariamente bloqueado.
        if (this.scene.travadoNoPortal) {
            return;
        }


        const portal = item.sprite;


        // Centro aproximado da plataforma.
        const portalX =
            portal.x +
            (portal.displayWidth / 2);

        const portalY =
            portal.y - 20;


        const distancia =
            Phaser.Math.Distance.Between(
                player.x,
                player.y,
                portalX,
                portalY
            );


        // ==========================================
        // 🚶 JOGADOR ESTÁ LONGE
        // ==========================================

        if (distancia > 120) {

            // Guarda qual portal o jogador quer usar.
            this.portalPendente = item;

            // Faz o personagem caminhar até o centro da plataforma.
            this.scene.target.set(
                portalX,
                portalY
            );

            this.scene.isMoving = true;

            this.scene.physics.moveToObject(
                this.scene.player,
                this.scene.target,
                150
            );

            this.mostrarAvisoPortal(
                "Indo ao portal..."
            );

            return;
        }


        // ==========================================
        // 🛑 CHEGOU AO PORTAL
        // ==========================================

        if (
            typeof this.scene.pararPersonagem
            === 'function'
        ) {

            this.scene.pararPersonagem();

        }


        // ==========================================
        // 🌀 ABRE O MENU DE DESTINOS
        // ==========================================

        this.abrirMenuPortal(item);

    }

    // ============================================================
    // 🌍 DESTINOS DISPONÍVEIS
    // ============================================================

    obterDestinosPortal() {

        const regiaoAtual =
            this.scene.regiaoAtual;


        // ========================================================
        // 🏰 CAPITAL
        // Pode mostrar todas as regiões
        // ========================================================

        if (
            regiaoAtual ===
            'capital_eldora'
        ) {

            return Object.entries(
                this.regioesPortal
            )
            .filter(
                ([id]) =>
                    id !== 'capital_eldora'
            )
            .map(
                ([id, dados]) => ({

                    regiao: id,

                    portalChegadaId: id,

                    nome: dados.nome,

                    icone: dados.icone,

                    niveis: dados.niveis || null,

                    imagem: dados.imagem || null,

                    descricao:
                        dados.descricao,

                    // Futuramente exige Passe
                    exigePasse: true

                })
            )
            .sort(
                (a, b) =>
                    (a.niveis ? a.niveis[0] : 0) -
                    (b.niveis ? b.niveis[0] : 0)
            );

        }


        // ========================================================
        // 🌍 OUTRAS REGIÕES
        // Retorno gratuito para a Capital
        // ========================================================

        const capital =
            this.regioesPortal.capital_eldora;


        return [

            {

                regiao:
                    'capital_eldora',

                portalChegadaId:
                    'capital_eldora',

                nome:
                    capital.nome,

                icone:
                    capital.icone,

                imagem:
                    capital.imagem,

                descricao:
                    'Retorno livre ao Reino',

                exigePasse:
                    false

            }

        ];

    }


    // ============================================================
    // 🌀 ABRIR MENU DO PORTAL - HTML
    // ============================================================

    abrirMenuPortal(item) {

        if (this.menuPortal) {
            return;
        }


        const destinos =
            this.obterDestinosPortal();


        if (!destinos.length) {

            this.mostrarAvisoPortal(
                'Nenhum destino disponível.'
            );

            return;
        }


        // ==========================================
        // 🛑 PARA O PERSONAGEM
        // ==========================================

        if (
            typeof this.scene.pararPersonagem
            === 'function'
        ) {

            this.scene.pararPersonagem();

        }


        // ==========================================
        // 🔒 BLOQUEIA OUTRAS UIs
        // ==========================================

        if (
            typeof window.ocultarMenuGlobalEldora
            === 'function'
        ) {

            window.ocultarMenuGlobalEldora();

        } else {

            document.body.classList.add(
                'ui-modal-aberta'
            );

        }


        // ==========================================
        // 🎨 CSS - CRIA APENAS UMA VEZ
        // ==========================================

        if (
            !document.getElementById(
                'eldora-portal-menu-style'
            )
        ) {

            const style =
                document.createElement('style');

            style.id =
                'eldora-portal-menu-style';

            style.textContent = `

                /* =====================================================
                   🌀 FUNDO DO MENU
                   ===================================================== */

                #eldora-portal-overlay {

                    position: fixed;
                    inset: 0;

                    z-index: 2147483000;

                    display: flex;
                    align-items: center;
                    justify-content: center;

                    padding: 14px;

                    box-sizing: border-box;

                    background:
                        rgba(2, 6, 15, 0.78);

                    backdrop-filter:
                        blur(2px);

                    -webkit-backdrop-filter:
                        blur(2px);

                    touch-action: none;

                }


                /* =====================================================
                   🏛️ PAINEL PRINCIPAL
                   ===================================================== */

                #eldora-portal-panel {

                    position: relative;

                    width:
                        min(312px, calc(100vw - 28px));
            
                    max-height:
                        min(560px, calc(100vh - 36px));
            
                    overflow-y: auto;
                    overflow-x: hidden;
            
                    padding:
                        14px 10px 11px;
            
                    box-sizing: border-box;
            
            
                    background:
            
                        radial-gradient(
                            circle at 50% -15%,
                            rgba(35, 105, 210, 0.20),
                            transparent 145px
                        ),
            
                        linear-gradient(
                            180deg,
                            #111c2d 0%,
                            #09121f 100%
                        );
            
            
                    border:
                        1px solid
                        #d0a634;
            
                    border-radius:
                        11px;
            
            
                    box-shadow:
            
                        0 0 0 2px
                        rgba(13, 26, 44, 0.95),
            
                        0 0 0 3px
                        rgba(208, 166, 52, 0.16),
            
                        0 16px 42px
                        rgba(0, 0, 0, 0.68),
            
                        inset 0 1px 0
                        rgba(255, 255, 255, 0.035);
            
            
                    color: white;
            
                    font-family:
                        Arial,
                        sans-serif;
            
                    scrollbar-width: thin;
                    scrollbar-color:
                        #775f25
                        #0b1421;
            
                }
            
            
                /* =====================================================
                   CABEÇALHO
                   ===================================================== */
            
                .eldora-portal-header {
            
                    position: relative;
            
                    min-height: 34px;
            
                    display: flex;
            
                    align-items: center;
                    justify-content: center;
            
                    padding:
                        0 31px 9px;
            
                    border-bottom:
                        1px solid
                        rgba(208, 166, 52, 0.27);
            
                }
            
            
                .eldora-portal-titulo {
            
                    display: flex;
            
                    align-items: center;
                    justify-content: center;
            
                    gap: 6px;
            
            
                    color:
                        #f2d47b;
            
                    font-family:
                        Cinzel,
                        serif;
            
                    font-size:
                        14px;
            
                    font-weight:
                        900;
            
                    letter-spacing:
                        0.35px;
            
                    text-align:
                        center;
            
                    text-shadow:
                        0 2px 3px
                        rgba(0, 0, 0, 0.9);
            
                }
            
            
                /* =====================================================
                   ✨ SÍMBOLO MÁGICO DO PORTAL
                   ===================================================== */
            
                .eldora-portal-runa {
            
                    display: inline-flex;
            
                    align-items: center;
                    justify-content: center;
            
                    width: 19px;
                    height: 19px;
            
            
                    color:
                        #38a9ff;
            
                    font-size:
                        15px;
            
                    text-shadow:
            
                        0 0 5px
                        rgba(56, 169, 255, 0.95),
            
                        0 0 11px
                        rgba(56, 169, 255, 0.45);
            
            
                    animation:
                        eldoraPortalRuna 2s ease-in-out infinite;
            
                }
            
            
                @keyframes eldoraPortalRuna {
            
                    0%,
                    100% {
            
                        transform:
                            scale(1);
            
                        opacity:
                            0.8;
            
                    }
            
                    50% {
            
                        transform:
                            scale(1.14);
            
                        opacity:
                            1;
            
                    }
            
                }
            
            
                /* =====================================================
                   ❌ FECHAR
                   ===================================================== */
            
                .eldora-portal-fechar {
            
                    position: absolute;
            
                    right: 0;
                    top: -2px;
            
                    width: 28px;
                    height: 28px;
            
            
                    display: flex;
            
                    align-items: center;
                    justify-content: center;
            
            
                    padding: 0;
            
            
                    color:
                        #ff7373;
            
            
                    background:
                        rgba(77, 16, 21, 0.30);
            
            
                    border:
                        1px solid
                        rgba(248, 113, 113, 0.30);
            
            
                    border-radius:
                        7px;
            
            
                    font-size:
                        15px;
            
                    font-weight:
                        900;
            
            
                    cursor:
                        pointer;
            
            
                    transition:
                        background 0.14s ease,
                        transform 0.14s ease;
            
                }
            
            
                .eldora-portal-fechar:hover {
            
                    background:
                        rgba(127, 29, 29, 0.46);
            
                }
            
            
                .eldora-portal-fechar:active {
            
                    transform:
                        scale(0.90);
            
                }
            
            
                /* =====================================================
                   📍 REGIÃO ATUAL
                   ===================================================== */
            
                .eldora-portal-local {
            
                    width:
                        max-content;
            
                    max-width:
                        calc(100% - 24px);
            
            
                    margin:
                        8px auto 10px;
            
            
                    padding:
                        3px 9px;
            
            
                    box-sizing:
                        border-box;
            
            
                    color:
                        #a8b5c7;
            
            
                    background:
                        rgba(3, 9, 18, 0.42);
            
            
                    border:
                        1px solid
                        rgba(106, 126, 153, 0.18);
            
            
                    border-radius:
                        10px;
            
            
                    font-size:
                        8px;
            
                    font-weight:
                        700;
            
            
                    text-align:
                        center;
            
                }
            
            
                /* =====================================================
                   🌍 LISTA DE DESTINOS
                   ===================================================== */
            
                .eldora-portal-destinos {
            
                    display: flex;
            
                    flex-direction: column;
            
                    gap: 6px;
            
                }
            
            
                /* =====================================================
                   🗺️ CARD DE DESTINO
                   ===================================================== */
            
                .eldora-portal-destino {
            
                    position: relative;
            
                    width: 100%;
            
                    min-height: 52px;
            
            
                    display: grid;
            
                    grid-template-columns:
                        34px
                        minmax(0, 1fr)
                        27px;
            
            
                    align-items: center;
            
            
                    gap: 7px;
            
            
                    padding:
                        6px 8px;
            
            
                    box-sizing:
                        border-box;
            
            
                    color:
                        white;
            
            
                    background:
            
                        linear-gradient(
                            135deg,
                            rgba(31, 48, 71, 0.97),
                            rgba(19, 32, 50, 0.98)
                        );
            
            
                    border:
                        1px solid
                        rgba(202, 161, 55, 0.48);
            
            
                    border-radius:
                        7px;
            
            
                    box-shadow:
            
                        inset 0 1px 0
                        rgba(255, 255, 255, 0.025);
            
            
                    cursor:
                        pointer;
            
            
                    text-align:
                        left;
            
            
                    touch-action:
                        manipulation;
            
            
                    transition:
            
                        transform 0.13s ease,
                        
                        border-color 0.13s ease,
            
                        background 0.13s ease,
            
                        box-shadow 0.13s ease;
            
                }
            
            
                .eldora-portal-destino:hover {
            
                    border-color:
                        rgba(236, 195, 79, 0.92);
            
            
                    background:
            
                        linear-gradient(
                            135deg,
                            rgba(43, 63, 91, 1),
                            rgba(24, 40, 62, 1)
                        );
            
            
                    box-shadow:
            
                        0 0 10px
                        rgba(213, 174, 63, 0.08),
            
                        inset 3px 0 0
                        rgba(218, 178, 66, 0.68);
            
                }
            
            
                .eldora-portal-destino:active {
            
                    transform:
                        scale(0.983);
            
                }
            
            
                /* =====================================================
                   🌿 ÍCONE
                   ===================================================== */
            
                .eldora-portal-icone {
            
                    width: 30px;
                    height: 30px;
            
            
                    display: flex;
            
                    align-items: center;
                    justify-content: center;
            
            
                    background:
            
                        radial-gradient(
                            circle,
                            rgba(38, 80, 126, 0.26),
                            rgba(5, 15, 28, 0.38)
                        );
            
            
                    border:
                        1px solid
                        rgba(134, 160, 192, 0.14);
            
            
                    border-radius:
                        7px;
            
            
                    box-shadow:
            
                        inset 0 1px 0
                        rgba(255, 255, 255, 0.03);
            

                    font-size:
                        19px;
            
                }
            
            
                /* =====================================================
                   🏷️ NOME
                   ===================================================== */
            
                .eldora-portal-nome {
            
                    color:
                        #f1d997;
            
            
                    font-family:
                        Cinzel,
                        serif;
            
            
                    font-size:
                        10px;
            
            
                    font-weight:
                        900;
            
            
                    letter-spacing:
                        0.18px;
            
            
                    white-space:
                        nowrap;
            
                }
            
            
                /* =====================================================
                   📜 DESCRIÇÃO
                   ===================================================== */
            
                .eldora-portal-descricao {
            
                    margin-top:
                        3px;
            
            
                    color:
                        #8797ab;
            
            
                    font-size:
                        8px;
            
            
                    font-weight:
                        600;
            
                }
            
            
                /* =====================================================
                   ➜ STATUS / SETA
                   ===================================================== */
            
                .eldora-portal-status {
            
                    width: 24px;
                    height: 24px;
            
            
                    display: flex;
            
                    align-items: center;
                    justify-content: center;
            
            
                        color:
                        #f2c63f;
            
            
                    background:
                        rgba(203, 158, 38, 0.09);
            
            
                    border:
                        1px solid
                        rgba(216, 174, 56, 0.24);
            
            
                    border-radius:
                        50%;
            
            
                    font-size:
                        14px;
            
            
                    font-weight:
                        900;
            
            
                    text-align:
                        center;
            
            
                    transition:
                        transform 0.15s ease,
                        background 0.15s ease;

                }


                .eldora-portal-destino:hover
                .eldora-portal-status {

                    transform:
                        translateX(2px);


                    background:
                        rgba(203, 158, 38, 0.17);
            
                }
            
            
                /* =====================================================
                   🔒 DESTINO BLOQUEADO
                   ===================================================== */
            
                .eldora-portal-destino.bloqueado {
            
                    border-color:
                        rgba(239, 68, 68, 0.42);


                    opacity:
                        0.72;

                }


                .eldora-portal-destino.bloqueado
                .eldora-portal-status {

                    background:
                        rgba(127, 29, 29, 0.20);
            
            
                    border-color:
                        rgba(248, 113, 113, 0.25);
            
                }
            
            
                /* =====================================================
                   📜 RODAPÉ
                   ===================================================== */
            
                .eldora-portal-rodape {
            
                    margin-top:
                        9px;
            
            
                    padding-top:
                        8px;
            
            
                    border-top:
                        1px solid
                        rgba(148, 163, 184, 0.08);
            
            
                    color:
                        #596a80;
            
            
                    font-size:
                        7px;
            
            
                    font-weight:
                        600;
            
            
                    text-align:
                        center;
            
                }
            

                /* =====================================================
                   📱 TELAS MUITO PEQUENAS
                   ===================================================== */
            
                @media (max-width: 340px) {
            
                    #eldora-portal-panel {
            
                        width:
                            calc(100vw - 20px);
            
                    }
            
            
                    .eldora-portal-nome {
            
                        font-size:
                            9px;
            
                    }
            
                }

            

                /* =====================================================
                   ✨ MENU MELHORADO: MINIATURAS, NÍVEIS, ROLAGEM
                   ===================================================== */

                #eldora-portal-overlay {
                    animation: eldoraPortalFundo 0.18s ease-out;
                }

                #eldora-portal-panel {
                    width: min(340px, calc(100vw - 28px));
                    max-height: min(600px, calc(100vh - 36px));
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                    animation: eldoraPortalAbrir 0.24s cubic-bezier(.2, .9, .3, 1.15);
                }

                .eldora-portal-header,
                .eldora-portal-local,
                .eldora-portal-rodape {
                    flex: 0 0 auto;
                }

                .eldora-portal-destinos {
                    flex: 1 1 auto;
                    min-height: 0;
                    overflow-y: auto;
                    overflow-x: hidden;
                    overscroll-behavior: contain;
                    -webkit-overflow-scrolling: touch;
                    touch-action: pan-y;
                    padding: 1px 2px 3px;
                    scrollbar-width: thin;
                    scrollbar-color: #775f25 #0b1421;
                }

                .eldora-portal-destino {
                    min-height: 62px;
                    grid-template-columns: 48px minmax(0, 1fr) 24px;
                    gap: 9px;
                    padding: 6px 8px 6px 6px;
                    flex: 0 0 auto;
                    animation: eldoraPortalCard 0.28s ease-out both;
                }

                .eldora-portal-destino:nth-child(2) { animation-delay: 0.03s; }
                .eldora-portal-destino:nth-child(3) { animation-delay: 0.06s; }
                .eldora-portal-destino:nth-child(4) { animation-delay: 0.09s; }
                .eldora-portal-destino:nth-child(5) { animation-delay: 0.12s; }
                .eldora-portal-destino:nth-child(n+6) { animation-delay: 0.15s; }

                .eldora-portal-destino.recomendado {
                    border-color: rgba(242, 198, 63, 0.95);
                    box-shadow:
                        0 0 12px rgba(242, 198, 63, 0.16),
                        inset 3px 0 0 rgba(242, 198, 63, 0.85);
                }

                .eldora-portal-icone {
                    position: relative;
                    width: 48px;
                    height: 48px;
                    overflow: hidden;
                    border-radius: 8px;
                    border-color: rgba(208, 166, 52, 0.45);
                }

                .eldora-portal-icone.com-imagem img {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                }

                .eldora-portal-icone.com-imagem::after {
                    content: '';
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(180deg, transparent 45%, rgba(4, 10, 20, 0.75));
                }

                .eldora-portal-emoji {
                    position: absolute;
                    right: 2px;
                    bottom: 1px;
                    z-index: 1;
                    font-size: 13px;
                    filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.9));
                }

                .eldora-portal-nome {
                    font-size: 11px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .eldora-portal-meta {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 4px;
                    margin-top: 4px;
                }

                .eldora-portal-nivel,
                .eldora-portal-recomendado {
                    display: inline-flex;
                    align-items: center;
                    padding: 1px 6px;
                    border-radius: 8px;
                    font-size: 8px;
                    font-weight: 800;
                    line-height: 13px;
                    white-space: nowrap;
                    border: 1px solid transparent;
                }

                .eldora-portal-nivel.nivel-ok {
                    color: #86efac;
                    background: rgba(22, 101, 52, 0.30);
                    border-color: rgba(74, 222, 128, 0.40);
                }

                .eldora-portal-nivel.nivel-alto {
                    color: #fde68a;
                    background: rgba(133, 77, 14, 0.30);
                    border-color: rgba(250, 204, 21, 0.40);
                }

                .eldora-portal-nivel.nivel-perigo {
                    color: #fca5a5;
                    background: rgba(127, 29, 29, 0.34);
                    border-color: rgba(248, 113, 113, 0.42);
                }

                .eldora-portal-nivel.nivel-baixo,
                .eldora-portal-nivel.nivel-neutro {
                    color: #a8b5c7;
                    background: rgba(51, 65, 85, 0.30);
                    border-color: rgba(148, 163, 184, 0.25);
                }

                .eldora-portal-recomendado {
                    color: #1a1204;
                    background: linear-gradient(180deg, #f6d77a, #d0a634);
                    border-color: rgba(255, 233, 160, 0.7);
                }

                #eldora-portal-flash {
                    position: fixed;
                    inset: 0;
                    z-index: 2147483001;
                    pointer-events: none;
                    background:
                        radial-gradient(circle at 50% 50%,
                            rgba(235, 248, 255, 0.95) 0%,
                            rgba(90, 175, 255, 0.75) 28%,
                            rgba(30, 64, 175, 0.35) 60%,
                            transparent 85%);
                    opacity: 0;
                    animation: eldoraPortalFlash 0.5s ease-out forwards;
                }

                @keyframes eldoraPortalFundo {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }

                @keyframes eldoraPortalAbrir {
                    from { opacity: 0; transform: scale(0.92); }
                    to { opacity: 1; transform: scale(1); }
                }

                @keyframes eldoraPortalCard {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }

                @keyframes eldoraPortalFlash {
                    0% { opacity: 0; transform: scale(0.6); }
                    35% { opacity: 1; transform: scale(1); }
                    100% { opacity: 0; transform: scale(1.25); }
                }

                @media (prefers-reduced-motion: reduce) {
                    #eldora-portal-overlay,
                    #eldora-portal-panel,
                    .eldora-portal-destino,
                    .eldora-portal-runa,
                    #eldora-portal-flash {
                        animation: none !important;
                    }
                }

            `;


            document.head.appendChild(
                style
            );

        }


        // ==========================================
        // 🌑 OVERLAY
        // ==========================================

        const overlay =
            document.createElement('div');

        overlay.id =
            'eldora-portal-overlay';


        // ==========================================
        // 🪟 PAINEL
        // ==========================================

        const painel =
            document.createElement('div');

        painel.id =
            'eldora-portal-panel';


        // Impede que clique no painel feche o modal.
        painel.addEventListener(
            'pointerdown',
            event => {

                event.stopPropagation();

            }
        );


        // ==========================================
        // CABEÇALHO
        // ==========================================

        const header =
            document.createElement('div');

        header.className =
            'eldora-portal-header';


        const titulo =
            document.createElement('div');

        titulo.className =
            'eldora-portal-titulo';

        titulo.innerHTML =
            '<span class="eldora-portal-runa">◈</span> PORTAL DE ELDORA';


        const fechar =
            document.createElement('button');

        fechar.type =
            'button';

        fechar.className =
            'eldora-portal-fechar';

        fechar.textContent =
            '✕';


        fechar.addEventListener(
            'pointerdown',
            event => {

                event.preventDefault();
                event.stopPropagation();

                this.fecharMenuPortal();

            }
        );


        header.appendChild(
            titulo
        );

        header.appendChild(
            fechar
        );


        painel.appendChild(
            header
        );


        // ==========================================
        // REGIÃO ATUAL
        // ==========================================

        const atual =
            this.regioesPortal[
                this.scene.regiaoAtual
            ];


        const localAtual =
            document.createElement('div');

        localAtual.className =
            'eldora-portal-local';

        localAtual.textContent =
            `Local atual: ${
                atual?.nome ||
                this.scene.regiaoAtual
            }`;


        painel.appendChild(
            localAtual
        );


        // ==========================================
        // DESTINOS
        // ==========================================

        const lista =
            document.createElement('div');

        lista.className =
            'eldora-portal-destinos';


        const nivelJogador =
            this.obterNivelJogadorPortal();

        const regiaoRecomendada =
            this.escolherRecomendadoPortal(
                destinos,
                nivelJogador
            );

        destinos.forEach(
            destino => {

                const bloqueado =
                    destino.exigePasse &&
                    this.EXIGIR_PASSE_PORTAL &&
                    !this.jogadorTemPassePortal();


                const botao =
                    document.createElement('button');

                botao.type =
                    'button';

                botao.className =
                    'eldora-portal-destino';


                if (bloqueado) {

                    botao.classList.add(
                        'bloqueado'
                    );

                }


                const icone =
                    document.createElement('div');

                icone.className =
                    'eldora-portal-icone';

                if (destino.imagem) {

                    // Miniatura da região; se não carregar, volta ao emoji.
                    icone.classList.add('com-imagem');

                    const miniatura = document.createElement('img');
                    miniatura.alt = '';
                    miniatura.decoding = 'async';
                    miniatura.src = destino.imagem;
                    miniatura.addEventListener('error', () => {
                        miniatura.remove();
                        icone.classList.remove('com-imagem');
                    });

                    const emoji = document.createElement('span');
                    emoji.className = 'eldora-portal-emoji';
                    emoji.textContent = destino.icone;

                    icone.appendChild(miniatura);
                    icone.appendChild(emoji);

                } else {

                    icone.textContent =
                        destino.icone;
                }


                const textos =
                    document.createElement('div');


                const nome =
                    document.createElement('div');

                nome.className =
                    'eldora-portal-nome';

                nome.textContent =
                    destino.nome;


                const descricao =
                    document.createElement('div');

                descricao.className =
                    'eldora-portal-descricao';

                descricao.textContent =
                    destino.descricao;


                textos.appendChild(
                    nome
                );

                textos.appendChild(
                    descricao
                );

                if (destino.niveis) {

                    const meta = document.createElement('div');
                    meta.className = 'eldora-portal-meta';

                    const faixa = this.classificarNivelPortal(
                        destino.niveis,
                        nivelJogador
                    );

                    const nivel = document.createElement('span');
                    nivel.className = `eldora-portal-nivel ${faixa.classe}`;
                    nivel.textContent = `Nv ${destino.niveis[0]}–${destino.niveis[1]}`;
                    nivel.title = faixa.dica;
                    meta.appendChild(nivel);

                    if (destino.regiao === regiaoRecomendada) {
                        botao.classList.add('recomendado');
                        const tag = document.createElement('span');
                        tag.className = 'eldora-portal-recomendado';
                        tag.textContent = '★ Recomendado';
                        meta.appendChild(tag);
                    }

                    textos.appendChild(meta);
                }


                const status =
                    document.createElement('div');

                status.className =
                    'eldora-portal-status';

                status.textContent =
                    bloqueado
                        ? '🔒'
                        : '➜';


                botao.appendChild(
                    icone
                );

                botao.appendChild(
                    textos
                );

                botao.appendChild(
                    status
                );


                botao.addEventListener(
                    'click',
                    event => {

                        event.preventDefault();
                        event.stopPropagation();


                        this.selecionarDestinoPortal(
                            destino
                        );

                    }
                );


                lista.appendChild(
                    botao
                );

            }
        );


        painel.appendChild(
            lista
        );


        // ==========================================
        // RODAPÉ
        // ==========================================

        const rodape =
            document.createElement('div');

        rodape.className =
            'eldora-portal-rodape';


        if (
            this.scene.regiaoAtual ===
            'capital_eldora'
        ) {

            rodape.textContent =
                this.EXIGIR_PASSE_PORTAL
                    ? 'Destinos regionais requerem Passe de Viagem.'
                    : 'Viagens liberadas durante os testes.';

        } else {

            rodape.textContent =
                'Retorno à Capital disponível.';

        }


        painel.appendChild(
            rodape
        );


        overlay.appendChild(
            painel
        );


        // ==========================================
        // CLIQUE FORA = FECHA
        // ==========================================

        overlay.addEventListener(
            'pointerdown',
            event => {

                event.preventDefault();
                event.stopPropagation();


                if (
                    event.target === overlay
                ) {

                    this.fecharMenuPortal();

                }

            }
        );


        document.body.appendChild(
            overlay
        );

        // Deixa o destino recomendado à vista quando a lista rola.
        const cardRecomendado = lista.querySelector('.recomendado');
        if (cardRecomendado && lista.scrollHeight > lista.clientHeight) {
            lista.scrollTop = Math.max(
                0,
                cardRecomendado.offsetTop - lista.offsetTop - lista.clientHeight / 2 + cardRecomendado.offsetHeight / 2
            );
        }


        this.menuPortal =
            overlay;

    }


    // ============================================================
    // 🌍 DESTINO SELECIONADO
    // ============================================================

    // ============================================================
    // 📊 NÍVEL DO JOGADOR E RECOMENDAÇÃO (só exibição)
    // ============================================================

    obterNivelJogadorPortal() {

        const perfil = window.perfilDadosGlobais || {};
        const nivel = Number(perfil.level ?? perfil.nivel);

        return Number.isFinite(nivel) && nivel > 0 ? nivel : null;
    }


    classificarNivelPortal(niveis, nivelJogador) {

        if (!niveis || nivelJogador === null) {
            return { classe: 'nivel-neutro', dica: 'Faixa de nível dos monstros' };
        }

        const [minimo, maximo] = niveis;

        if (nivelJogador < minimo) {
            return minimo - nivelJogador <= 5
                ? { classe: 'nivel-alto', dica: 'Um pouco acima do seu nível' }
                : { classe: 'nivel-perigo', dica: 'Muito acima do seu nível' };
        }

        if (nivelJogador > maximo) {
            return { classe: 'nivel-baixo', dica: 'Abaixo do seu nível' };
        }

        return { classe: 'nivel-ok', dica: 'Ideal para o seu nível' };
    }


    escolherRecomendadoPortal(destinos, nivelJogador) {

        const comNivel = destinos.filter(destino => destino.niveis);

        if (!comNivel.length || nivelJogador === null) {
            return null;
        }

        // Prefere a região mais avançada que ainda cabe no nível do jogador.
        const naFaixa = comNivel.filter(destino =>
            nivelJogador >= destino.niveis[0] &&
            nivelJogador <= destino.niveis[1]
        );

        const candidatas = naFaixa.length
            ? naFaixa
            : comNivel.filter(destino => destino.niveis[0] <= nivelJogador);

        if (!candidatas.length) {
            return comNivel[0].regiao;
        }

        return candidatas.reduce((melhor, destino) =>
            destino.niveis[0] > melhor.niveis[0] ? destino : melhor
        ).regiao;
    }


    // ============================================================
    // ✨ CLARÃO DO PORTAL AO VIAJAR
    // ============================================================

    mostrarFlashPortal(aoTerminar) {

        const reduzirMovimento =
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (reduzirMovimento) {
            aoTerminar();
            return;
        }

        const flash = document.createElement('div');
        flash.id = 'eldora-portal-flash';
        document.body.appendChild(flash);

        setTimeout(aoTerminar, 200);
        setTimeout(() => flash.remove(), 520);
    }


    selecionarDestinoPortal(
        destino
    ) {

        if (
            destino.exigePasse &&
            this.EXIGIR_PASSE_PORTAL &&
            !this.jogadorTemPassePortal()
        ) {

            this.fecharMenuPortal();

            this.mostrarAvisoPortal(
                'Você precisa do Passe de Viagem.'
            );

            return;
        }


        if (this.viajandoPeloPortal) {
            return;
        }

        this.viajandoPeloPortal = true;

        this.fecharMenuPortal();

        this.mostrarFlashPortal(() => {
            this.viajandoPeloPortal = false;
            this.viajarPortal(
                destino
            );
        });

    }


    // ============================================================
    // 🎟️ VERIFICAÇÃO DO PASSE
    // ============================================================

    jogadorTemPassePortal() {

        const perfil =
            window.perfilDadosGlobais ||
            {};


        // Estes nomes são provisórios.
        // Quando criarmos o Passe,
        // ligaremos ao campo real do backend.
        return Boolean(

            perfil.passe_viagem ||
            perfil.passe_portal ||
            perfil.travel_pass

        );

    }


    // ============================================================
    // ❌ FECHAR MENU
    // ============================================================

    fecharMenuPortal() {

        if (!this.menuPortal) {
            return;
        }


        if (
            this.menuPortal.parentNode
        ) {

            this.menuPortal.parentNode.removeChild(
                this.menuPortal
            );

        }


        this.menuPortal =
            null;


        if (
            typeof window.mostrarMenuGlobalEldora
            === 'function'
        ) {

            window.mostrarMenuGlobalEldora();

        } else {

            document.body.classList.remove(
                'ui-modal-aberta'
            );

        }

    }

    // ============================================================
    // 🚀 EXECUTA A VIAGEM
    // ============================================================

    viajarPortal(destino) {

        const scene = this.scene;


        scene.travadoNoPortal = true;

        scene.isMoving = false;


        if (
            scene.player &&
            scene.player.body
        ) {

            scene.player.body.stop();

        }


        // ==========================================
        // 📱 TELA DE CARREGAMENTO
        // ==========================================

        const tela =
            document.getElementById(
                'tela-carregamento'
            );


        if (tela) {

            tela.style.display = 'flex';

            tela.style.opacity = '1';

        }


        if (
            typeof window.atualizarCarregamento
            === 'function'
        ) {

            window.atualizarCarregamento(
                50,
                `Viajando para ${destino.nome}...`
            );

        }


        console.log(
            `🌀 Portal: ${scene.regiaoAtual} -> ${destino.regiao}`
        );


        // ==========================================
        // 🌍 TROCA O MAPA
        // ==========================================

        scene.scene.restart({

            regiao:
                destino.regiao,

            skin:
                scene.skinAtiva,

            portalChegadaId:
                destino.portalChegadaId,

            veioDePortal:
                true

        });

    }


    // ============================================================
    // 📍 SPAWN NO PORTAL DE DESTINO
    // ============================================================

    posicionarJogadorNaChegada(portalId) {

        const player = this.scene.player;

        if (!player) {
            return false;
        }


        const item =
            this.portais.find(
                portal =>
                    portal.portalId === portalId
            );


        if (!item) {

            console.warn(
                `⚠️ Portal de chegada não encontrado: ${portalId}`
            );

            return false;
        }


        const obj =
            item.objetoTiled;


        // Propriedades que configuramos no Tiled.
        const offsetX =
            Number(
                item.propriedades.spawn_offset_x ?? 0
            );

        const offsetY =
            Number(
                item.propriedades.spawn_offset_y ?? -20
            );


        // Centro horizontal do portal.
        const x =
            Number(obj.x) +
            (Number(obj.width) / 2) +
            offsetX;


        // Posição vertical definida pelo Tiled.
        const y =
            Number(obj.y) +
            offsetY;


        player.setPosition(
            x,
            y
        );


        if (player.body) {
            player.body.stop();
        }


        console.log(
            `✅ Chegada pelo portal ${portalId}`,
            `X=${x}`,
            `Y=${y}`
        );


        return true;

    }


    // ============================================================
    // 💬 AVISO
    // ============================================================

    mostrarAvisoPortal(mensagem) {

        const player =
            this.scene.player;

        if (!player) {
            return;
        }


        const aviso =
            this.scene.add.text(
                player.x,
                player.y - 45,
                mensagem,
                {
                    fontFamily:
                        'Arial',

                    fontSize:
                        '12px',

                    color:
                        '#facc15',

                    stroke:
                        '#000000',

                    strokeThickness:
                        4,

                    fontStyle:
                        'bold'
                }
            )
            .setOrigin(0.5)
            .setDepth(500);


        this.scene.tweens.add({

            targets: aviso,

            y: aviso.y - 25,

            alpha: 0,

            duration: 1800,

            onComplete: () => {
                aviso.destroy();
            }

        });

    }    

}
