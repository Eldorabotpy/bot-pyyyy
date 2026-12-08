// /static/js/mapa.js - VERSÃO DEFINITIVA COM TRADUTOR DE SKIN E ALERTA 404
const socket = (typeof io !== 'undefined') ? io() : null;
window.eldoraSocket = socket;

const ANIMACOES_PARADAS_ESPECIAIS = {
    rinoceronte_m: {
        textureKey: 'rinoceronte_m_parado',
        assetPath: 'classes/animacoes_especiais/rinoceronte_parado.png'
    }
};
window.ANIMACOES_PARADAS_ESPECIAIS = ANIMACOES_PARADAS_ESPECIAIS;

const PERFIS_SPRITE_PERSONAGEM = {
    guerreiro_guardiao_eldora_m: {
        larguraQuadro: 256,
        alturaQuadro: 256,
        larguraVisual: 48,
        alturaVisual: 48,
        caminho: '/static/assets/personagens/guerreiro_guardiao_eldora_m/caminhada.png',
        texturaRepouso: 'repouso_guerreiro_guardiao_eldora_m',
        caminhoRepouso: '/static/assets/personagens/guerreiro_guardiao_eldora_m/parado.png',
        linhas: { up: 0, left: 1, down: 2, right: 3 },
        hitbox: { largura: 108, altura: 80, offsetX: 74, offsetY: 160 }
    }
};
window.PERFIS_SPRITE_PERSONAGEM = PERFIS_SPRITE_PERSONAGEM;

class MapaScene extends Phaser.Scene {
    constructor() {
        super('MapaScene');
        this.target = new Phaser.Math.Vector2();
        this.isMoving = false;
        this.objetosInterativos = [];
        this.skinBaseAtual = null;
        this.direcaoParadaEspecial = 'down';
        this.inicioParadoEspecial = null;
        this.indiceParadoEspecial = 0;
        this.animacaoParadaEspecialAtiva = false;
        this.timerPoseParadaEspecial = null;
        this.mercadoRealPendente = null;
        this.mercadoRealSelo = null;
        this.cacheProfundidadeAtores = new WeakMap();
        this.ultimaAtualizacaoProfundidade = 0;

        // ==========================================
        // 🏰 EVENTOS DE DUNGEON
        // ==========================================
        this.dungeonEventManager = null;
        this.portalSombrio = null;
        this.portalSombrioTimer = null;
    }

    async atualizarPortalSombrio() {
        if (this.regiaoAtual !== 'capital_eldora') {
            this.removerPortalSombrio();
            return;
        }
        try {
            const response = await fetch('/api/eventos', { credentials: 'same-origin' });
            if (!response.ok) return;
            const payload = await response.json();
            // A resposta pode chegar depois que o jogador trocou de região ou
            // a cena foi encerrada. Só desenhamos enquanto esta cena está ativa.
            if (this.regiaoAtual !== 'capital_eldora' || !this.scene.isActive()) return;
            const event = (payload.events || []).find(item =>
                item.state === 'active' && item.corruption?.enabled === true && item.corruption?.portal_enabled !== false
            );
            if (event) this.criarPortalSombrio(event);
            else this.removerPortalSombrio();
        } catch (error) {
            console.warn('[PORTAL SOMBRIO] Não foi possível atualizar o estado do evento.', error);
        }
    }

    criarPortalSombrio(event) {
        if (this.portalSombrio?.eventId === String(event.id)) return;
        this.removerPortalSombrio();

        // Posição marcada no Tiled para a Fenda Sombria (tile 47,34).
        const x = 1510;
        const y = 1093;
        const portal = this.add.container(x, y);
        portal.eventId = String(event.id);
        // Profundidade pela base do portal, na mesma escala dos personagens:
        // caixas de texto e balões (profundidade 50/100) ficam sempre por cima.
        const profundidadePortal = typeof this.calcularProfundidadeAtor === 'function'
            ? this.calcularProfundidadeAtor({ x, y: y + 40, originY: 1, displayHeight: 0 })
            : 14;
        portal.setDepth(profundidadePortal);
        const reduz = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        // Textura do redemoinho (desenhada uma vez por jogo).
        if (!this.textures.exists('fenda_sombria_vortice')) {
            const tam = 128;
            const tex = this.textures.createCanvas('fenda_sombria_vortice', tam, tam);
            const ctx = tex.getContext();
            const c = tam / 2;
            const fundo = ctx.createRadialGradient(c, c, 2, c, c, c);
            fundo.addColorStop(0, 'rgba(250,232,255,1)');
            fundo.addColorStop(0.18, 'rgba(216,180,254,.95)');
            fundo.addColorStop(0.45, 'rgba(126,34,206,.92)');
            fundo.addColorStop(0.8, 'rgba(46,16,101,.95)');
            fundo.addColorStop(1, 'rgba(20,6,40,0)');
            ctx.fillStyle = fundo;
            ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI * 2); ctx.fill();
            // Braços em espiral.
            ctx.lineCap = 'round';
            for (let braco = 0; braco < 4; braco++) {
                const inicio = braco * Math.PI / 2;
                ctx.beginPath();
                for (let t = 0; t <= 1; t += 0.02) {
                    const ang = inicio + t * Math.PI * 2.1;
                    const raio = 6 + t * (c - 10);
                    const px = c + Math.cos(ang) * raio;
                    const py = c + Math.sin(ang) * raio;
                    if (t === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.strokeStyle = braco % 2 ? 'rgba(240,171,252,.55)' : 'rgba(233,213,255,.75)';
                ctx.lineWidth = braco % 2 ? 3 : 4.5;
                ctx.stroke();
            }
            tex.refresh();
        }

        const sombraChao = this.add.ellipse(0, 44, 70, 14, 0x0b0612, 0.45);
        const glow = this.add.ellipse(0, 0, 96, 116, 0x7e22ce, 0.18);
        // O redemoinho gira dentro de um recipiente achatado: o oval fica de pé.
        const oval = this.add.container(0, 0).setScale(0.6, 1);
        const vortice = this.add.image(0, 0, 'fenda_sombria_vortice').setDisplaySize(86, 86);
        const vortice2 = this.add.image(0, 0, 'fenda_sombria_vortice').setDisplaySize(64, 64).setAlpha(0.5).setFlipX(true);
        oval.add([vortice, vortice2]);
        const moldura = this.add.graphics();
        moldura.lineStyle(7, 0x1e0b36, 1).strokeEllipse(0, 0, 58, 90);
        moldura.lineStyle(3, 0xa855f7, 0.95).strokeEllipse(0, 0, 54, 86);
        moldura.lineStyle(1.5, 0xf5d0fe, 0.7).strokeEllipse(0, 0, 48, 80);
        // Pedras escuras na base do portal.
        moldura.fillStyle(0x2a1a3d, 1);
        moldura.fillRoundedRect(-24, 36, 14, 9, 3);
        moldura.fillRoundedRect(-7, 39, 15, 8, 3);
        moldura.fillRoundedRect(10, 36, 14, 9, 3);
        moldura.fillStyle(0x7c3aed, 0.8);
        moldura.fillCircle(-17, 38, 1.6);
        moldura.fillCircle(17, 38, 1.6);
        // Nome acima do portal (embaixo ele encostava no nome do Alquimista Paracelso).
        const label = this.add.text(0, -60, 'FENDA SOMBRIA', {
            fontFamily: 'Cinzel, Georgia, serif', fontSize: '11px', fontStyle: 'bold',
            color: '#f3e8ff', stroke: '#160a2b', strokeThickness: 4,
            backgroundColor: 'rgba(22, 10, 43, 0.78)', padding: { x: 6, y: 2 },
        }).setOrigin(0.5).setResolution(2);
        portal.add([sombraChao, glow, oval, moldura, label]);
        portal.setSize(76, 100).setInteractive({ useHandCursor: true });
        portal.on('pointerdown', () => {
            if (typeof window.abrirEventosEldora === 'function') window.abrirEventosEldora();
        });
        portal.on('pointerover', () => this.game.canvas.style.cursor = 'pointer');
        portal.on('pointerout', () => this.game.canvas.style.cursor = 'default');

        this.tweens.add({ targets: glow, alpha: 0.4, scaleX: 1.16, scaleY: 1.1, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        if (!reduz) {
            this.tweens.add({ targets: vortice, angle: -360, duration: 5200, repeat: -1 });
            this.tweens.add({ targets: vortice2, angle: 360, duration: 3600, repeat: -1 });
            this.tweens.add({ targets: label, y: -63, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
        this.portalSombrio = portal;
        this.portalSombrioEvent = event;
        this.portalSombrioTimer = this.time.addEvent({
            delay: reduz ? 1200 : 380, loop: true,
            callback: () => {
                if (!this.portalSombrio?.active) return;
                // Faíscas puxadas para o centro do redemoinho.
                const ang = Math.random() * Math.PI * 2;
                const px = x + Math.cos(ang) * Phaser.Math.Between(34, 48);
                const py = y + Math.sin(ang) * Phaser.Math.Between(46, 60);
                const particle = this.add.circle(px, py, Phaser.Math.Between(1, 3), 0xe9d5ff, 0.95).setDepth(profundidadePortal + 0.01);
                this.tweens.add({
                    targets: particle, x, y, alpha: 0.1, scale: 0.3,
                    duration: Phaser.Math.Between(650, 1000), ease: 'Quad.easeIn', onComplete: () => particle.destroy(),
                });
            },
        });
    }

    removerPortalSombrio() {
        if (this.portalSombrioTimer) this.portalSombrioTimer.remove(false);
        this.portalSombrioTimer = null;
        if (this.portalSombrio?.active) this.portalSombrio.destroy(true);
        this.portalSombrio = null;
        this.portalSombrioEvent = null;
    }

    init(data) {
        // Reset imediato de travas de estado e movimento[cite: 4]
        this.isDead = false; 
        this.isMoving = false;
        this.travadoNoPortal = true; // O jogador nasce ignorando portais
        this.graficosProntos = false;
        this.carregamentoMapaFinalizado = false;
        this.mobsMapaInicialPronto = false;
        this.carregamentosMobsIniciais = [];
        this.skinBaseAtual = null;
        this.direcaoParadaEspecial = 'down';
        this.inicioParadoEspecial = null;
        this.indiceParadoEspecial = 0;
        this.animacaoParadaEspecialAtiva = false;
        this.timerPoseParadaEspecial = null;
        this.mercadoRealPendente = null;
        this.mercadoRealSelo = null;

        // Controle da confirmação de saída da dungeon.
        this.confirmacaoTransicaoAberta = false;
        this.transicaoRecusadaId = null;

        window.__eldoraDungeonExitAberto = false;

        // A nova instância não deve carregar referência
        // do manager da dungeon anterior.
        this.dungeonEventManager = null;
        this.portalSombrio = null;
        this.portalSombrioTimer = null;
        this.portalRefreshTimer = null;
        // Configurações de origem e região[cite: 4]
        this.veioDeRespawn = data && data.isRespawn ? true : false;
        this.regiaoAtual = data.regiao || 'capital_eldora';
        
        // Tratamento da skin e gênero[cite: 4]
        let skinCrua = localStorage.getItem("skinEquipada") || data.skin || window.minhaSkinAtual || 'aventureiro';
        this.skinAtiva = skinCrua.toLowerCase();
        
        // Definição do ponto de spawn[cite: 4]
        this.spawnX = data.spawnX || null;
        this.spawnY = data.spawnY || null;
        this.isRespawn = data.isRespawn || false;


        // ==========================================
        // 🌀 CHEGADA POR PORTAL
        // ==========================================

        this.portalChegadaId =
            data.portalChegadaId || null;

        this.veioDePortal =
            data.veioDePortal || false;

        // Limpeza de física e visibilidade caso a cena esteja sendo reiniciada[cite: 4]
        if (this.player) {
            if (this.player.body) {
                this.player.body.setEnable(true); // Reativa a física[cite: 4]
                this.player.body.stop(); // Para qualquer inércia anterior[cite: 4]
            }
            this.player.setVisible(true); // Garante que não apareça invisível[cite: 4]
            this.player.setAlpha(1); // Reseta transparência de morte[cite: 4]
        }
    }

    preload() {
        this.load.on('progress', (value) => {
            if (typeof window.atualizarCarregamento === 'function') {
                // A barra vai de 50% até 99% acompanhando o download real!
                let progresso = Math.floor(50 + (value * 49)); 
                window.atualizarCarregamento(progresso, `Desenhando o mundo... ${progresso}%`);
            }
        });
        if (!this.cache.tilemap.exists(this.regiaoAtual)) {

            // O TMJ original da Capital continua sendo a fonte editável do Tiled.
            // O jogo usa a versão compactada gerada pelo script de build.
            const arquivoMapa = this.regiaoAtual === 'capital_eldora'
                ? '/static/regions/generated/capital_eldora.runtime.tmj'
                : `/static/regions/${this.regiaoAtual}.tmj`;
            this.load.tilemapTiledJSON(
                this.regiaoAtual,
                `${arquivoMapa}?v=${Date.now()}`
            );

        }
        
        // Carrega apenas os tilesets compartilhados exigidos pela região atual.
        // Evita baixar casas, árvores e imagens de outros mapas sem necessidade.
        if (['floresta_sombria', 'pedreira_granito'].includes(this.regiaoAtual)) {
            this.load.image('tiles_grama', '/static/images/tilesets/grama reino.png');
        }
        if (this.regiaoAtual === 'floresta_sombria') {
            this.load.image('tiles_hpg', '/static/images/tilesets/HPGLobbyTileset.png');
        }
        if (['campos_linho', 'floresta_sombria', 'pedreira_granito', 'pico_grifo'].includes(this.regiaoAtual)) {
            this.load.image('tiles_arvores', '/static/images/tilesets/arvores.png?v=8c21cc3');
        }
        if (this.regiaoAtual === 'capital_eldora') {
            this.load.image(
                'tiles_capital_eldora',
                `/static/images/regions/capital_eldora/tilesets/generated/capital_eldora_compact.png?v=${Date.now()}`
            );
        }
        if (this.regiaoAtual === 'pradaria_inicial') {
            this.load.image('tiles_pradaria', '/static/images/regions/pradaria_inicial/tilesets/pradaria.png');
        }
        if (this.regiaoAtual === 'campos_linho') {
            const tilesetsCamposLinho = {
                tiles_campos_linho_linho: 'campos_linho_linho.png',
                tiles_campos_linho_agua: 'campos_linho_agua.png',
                tiles_campos_linho_construcao: 'campos_linho_construcao.png',
                tiles_campos_linho_grama_estradas: 'campos_linho_grama_estradas.png',
                tiles_campos_linho_bosque_lilas: 'campos_linho_bosque_lilas.png',
                tiles_campos_linho_vegetacao_rara: 'campos_linho_vegetacao_rara.png'
            };

            Object.entries(tilesetsCamposLinho).forEach(([chave, arquivo]) => {
                this.load.image(
                    chave,
                    `/static/images/tilesets/${arquivo}?v=9979`
                );
            });

            this.load.spritesheet(
                'moinho_helices_animacao_5quadros',
                '/static/images/tilesets/moinho_helices_animacao_5quadros.png?v=9979',
                { frameWidth: 192, frameHeight: 192 }
            );
        }
        if (this.regiaoAtual === 'pedreira_granito') {
            this.load.image('tiles_pedreira', '/static/images/tilesets/pedreira.png');
        }
        if (this.regiaoAtual === 'pico_grifo') {
            this.load.image('tiles_pico_grifo_base', '/static/images/tilesets/pico_do_grifo_base.png');
        }
        if (this.regiaoAtual === 'mina_ferro') {
            this.load.image('tiles_mina_ferro_base', '/static/images/tilesets/mina_ferro_base.png?v=1');
        }
        if (this.regiaoAtual === 'mina_ferro_2') {
            this.load.image('tiles_mina_ferro_2_base', '/static/images/tilesets/mina_ferro_2_base.png?v=1');
        }
        if (this.regiaoAtual === 'mina_ferro_3') {
            this.load.image('tiles_mina_ferro_3_base', '/static/images/tilesets/mina_ferro_3_base.png?v=1');
        }

        if (this.regiaoAtual === 'capital_eldora') {
            this.load.image(
                'icone_espadas_coliseu',
                'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/ui/Espadas_do_coliseu.png'
            );
            this.load.image(
                'icone_loja_skins_capital',
                'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/ui/icone_loja_skins_capital.png'
            );
            if (!this.textures.exists('estatua_pedroca_cristal')) {
                this.load.spritesheet(
                    'estatua_pedroca_cristal',
                    '/static/images/tilesets/estatua_criador_anim/cristal_mana_rotacao.png',
                    { frameWidth: 192, frameHeight: 256 }
                );
            }
            if (!this.textures.exists('estatua_pedroca_despertar')) {
                this.load.spritesheet(
                    'estatua_pedroca_despertar',
                    '/static/images/tilesets/estatua_criador_anim/estatua_ergue_teclado.png',
                    { frameWidth: 192, frameHeight: 256 }
                );
            }
        }

        // A arte da dungeon só é necessária dentro dela. Evita baixar cerca
        // de 14 MB de imagens durante o carregamento da Capital e das regiões.
        if (this.regiaoAtual === 'dungeon_01') {
            this.load.image(
                'tiles_dungeon_base',
                '/static/images/tilesets/dungeon1.png'
            );

            this.load.image(
                'tiles_dungeon_paredes',
                '/static/images/tilesets/dungeon_1_paredes.png'
            );

            this.load.image(
                'tiles_dungeon_chao',
                '/static/images/tilesets/dungeon_1_chao.png'
            );
        }

        // ==========================================
        // 💡 EVENTOS VISUAIS DA DUNGEON 01
        // ==========================================
        if (
            this.regiaoAtual === 'dungeon_01' &&
            typeof DungeonEventManager !== 'undefined'
        ) {
            DungeonEventManager.preload(this);
        }

        let genero = localStorage.getItem("generoEscolhido") || "masculino";
        if (genero !== "masculino" && genero !== "feminino") {
            genero = "masculino";
            localStorage.setItem("generoEscolhido", "masculino"); 
        }

        let nomeSkin = this.skinAtiva;

        nomeSkin = window.resolverArquivoSkinGenero(nomeSkin);

        if (nomeSkin === 'player' || nomeSkin === '') {
            nomeSkin = 'aventureiro';
        }

        if (!nomeSkin.endsWith('_m') && !nomeSkin.endsWith('_f') && !nomeSkin.includes('skin_')) {
            let generoCurto = (genero === 'feminino') ? 'f' : 'm';
            nomeSkin = `${nomeSkin}_${generoCurto}`;
        }
        
        this.skinAtiva = nomeSkin;
        this.skinResolvida = nomeSkin;
        // Carrega a imagem do Selo para a notificação de Nível 50
        this.load.image('icon_maestria', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/itens/materiais/selo_maestria.png');
        // Usamos 'main' direto que é mais rápido e estável que refs/heads/main
        const GITHUB_ASSETS = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/";
        
        // 👇 A MÁGICA CONTRA O CACHE DO GITHUB 👇
        const cacheBuster = `?v=${new Date().getTime()}`;
        
        const perfilSprite = PERFIS_SPRITE_PERSONAGEM[nomeSkin] || null;
        // Skins antigas continuam usando folhas 128×128 do catálogo remoto.
        let pathSkin = perfilSprite
            ? perfilSprite.caminho
            : `${GITHUB_ASSETS}classes/${nomeSkin}.png${cacheBuster}`;
        let fWidth = perfilSprite?.larguraQuadro || 128;
        let fHeight = perfilSprite?.alturaQuadro || 128;

        let generoCurtoFallback = (genero === 'feminino') ? 'f' : 'm';
        const pathFallback = `${GITHUB_ASSETS}classes/aventureiro_${generoCurtoFallback}.png${cacheBuster}`;
        
        this.load.once('loaderror', (fileObj) => {
            if (fileObj.key === this.skinAtiva) {
                if (perfilSprite) {
                    console.warn(`A skin ${nomeSkin} não carregou; o mapa usará o aventureiro como fallback.`);
                } else {
                    window.avisoEldora(`🚨 ALERTA DO MAPA 🚨\n\nA skin não carregou porque o arquivo não foi encontrado no GitHub!\n\nO mapa tentou baixar:\n${fileObj.url}\n\nVerifique se o nome do arquivo lá é exatamente esse.`);
                }
            }
        });

        if (perfilSprite) {
            this.skinPerfilFalhou = false;
            const chavesDoPerfil = new Set([nomeSkin, perfilSprite.texturaRepouso]);
            const registrarFalhaPerfil = (fileObj) => {
                if (chavesDoPerfil.has(fileObj.key)) this.skinPerfilFalhou = true;
            };
            this.load.on('loaderror', registrarFalhaPerfil);
            this.load.once('complete', () => this.load.off('loaderror', registrarFalhaPerfil));
        }

        this.load.spritesheet(this.skinAtiva, pathSkin, { frameWidth: fWidth, frameHeight: fHeight });

        if (perfilSprite) {
            this.load.spritesheet(perfilSprite.texturaRepouso, perfilSprite.caminhoRepouso, {
                frameWidth: perfilSprite.larguraQuadro,
                frameHeight: perfilSprite.alturaQuadro
            });
        }

        const animacaoParada = ANIMACOES_PARADAS_ESPECIAIS[nomeSkin];
        if (animacaoParada) {
            this.skinEspecialParadaId = nomeSkin;
            this.load.spritesheet(
                animacaoParada.textureKey,
                `${GITHUB_ASSETS}${animacaoParada.assetPath}${cacheBuster}`,
                { frameWidth: 128, frameHeight: 128 }
            );
        } else {
            this.skinEspecialParadaId = null;
        }

        this.load.spritesheet('aventureiro_base', pathFallback, { frameWidth: 48, frameHeight: 48 });
        
        this.load.spritesheet('explosao_sombria', '/static/assets/sprites/explosao_sombria.png', { frameWidth: 128, frameHeight: 128 });
        
        // ==========================================
        // 🌀 PORTAIS DE REGIÃO
        // ==========================================

        if (!this.textures.exists('portal_regiao')) {

            this.load.spritesheet(
                'portal_regiao',
                '/static/images/shared/portais/portal_anim.png',
                {
                    frameWidth: 416,
                    frameHeight: 512
                }
            );

        }
        this.load.spritesheet('circulo_cura', '/static/assets/sprites/efeitos/magic_circle_heal.png', { frameWidth: 64, frameHeight: 64 });
        const expressoesMapa = window.EXPRESSOES_EMOJI_MAPA || [
            { id: 'alegria', asset: 'emoji_alegria.png' }, { id: 'sorriso', asset: 'emoji_sorrisos.png' },
            { id: 'choro', asset: 'emoji_choro.png' }, { id: 'festa', asset: 'emoji_festa.png' },
            { id: 'amor', asset: 'emoji_apaixonado.png' }, { id: 'surpresa', asset: 'emoji_surpresa.png' },
            { id: 'risada', asset: 'emoji_risada.png' }, { id: 'sono', asset: 'emoji_sono.png' },
            { id: 'raiva', asset: 'emoji_raiva.png' }
        ];
        const baseUrlExpressoes = 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/emoji/';
        expressoesMapa.forEach(({ id, asset }) => {
            const arquivo = asset || `emoji_${id}.png`;
            this.load.spritesheet(`emoji_${id}`, `${baseUrlExpressoes}${arquivo}`, { frameWidth: 256, frameHeight: 256 });
        });
        
        this.load.image('npc_atendente', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/npcs/atendente.png'); 
        // Carregamento do sprite do Merlin
        this.load.spritesheet('npc_merlin', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/npcs/npc_merlin.png', { frameWidth: 48, frameHeight: 48 });
        this.load.image('moldura_skill', '/static/assets/sprites/slot_skill.png');
        this.load.spritesheet('circulo_magico', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/efeitos/magic_circle_heal.png', {
            frameWidth: 64,
            frameHeight: 64
        });

        this.load.image('img_lapide', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/efeitos/mort_player.png');
    
        if (!this.textures.exists('circulo_magico')) {
            this.load.spritesheet('circulo_magico', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/efeitos/magic_circle_heal.png', {
                frameWidth: 64,
                frameHeight: 64
            });
        } 
        
        this.load.spritesheet('efeito_despertar', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/efeitos/efeito_despertar.png', { 
            frameWidth: 96,   
            frameHeight: 256  
        });
        // 👇 ADICIONA ESTA LINHA PARA O VAREK APARECER 👇
        const URL_VAREK = "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/npcs/npc_varek.png";
        this.load.spritesheet('npc_varek', URL_VAREK, { frameWidth: 48, frameHeight: 48 });

        const URL_SELENE_REAL = "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/classes/npc_selene.png";
        this.load.spritesheet('npc_selene', URL_SELENE_REAL, { frameWidth: 48, frameHeight: 48 });
        
        const URL_THOREK = "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/classes/npc_thorek.png";
        this.load.spritesheet('npc_thorek', URL_THOREK, { frameWidth: 48, frameHeight: 48 });
        
        // 👇 1. ADICIONA ISTO AQUI (Os Novos Mestres de Profissão) 👇
        if (this.regiaoAtual === 'floresta_sombria' && !this.textures.exists('npc_bruxa_pocoes')) {
            this.load.spritesheet('npc_bruxa_pocoes', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/npcs/bruxa_pocoes.png', { frameWidth: 256, frameHeight: 256 });
        }
        const BASE_NPC = "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/npcs/";
        this.load.spritesheet('npc_sylas', BASE_NPC + 'npc_sylas.png', { frameWidth: 48, frameHeight: 48 });
        this.load.spritesheet('npc_grom', BASE_NPC + 'npc_grom.png', { frameWidth: 48, frameHeight: 48 });
        this.load.spritesheet('npc_elara', BASE_NPC + 'npc_elara.png', { frameWidth: 48, frameHeight: 48 });
        this.load.spritesheet('npc_borin', BASE_NPC + 'npc_borin.png', { frameWidth: 48, frameHeight: 48 });
        this.load.spritesheet('npc_paracelso', BASE_NPC + 'npc_paracelso.png', { frameWidth: 48, frameHeight: 48 });
        // 👆 -------------------------------------------------------- 👆
   
        const baseUrlRecursos = 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/itens/recurssos_mapas/';
        this.load.image('item_arvore', baseUrlRecursos + 'arvore.png'); 
        this.load.image('item_pedra', baseUrlRecursos + 'pedra.png');
        this.load.image('item_linho', baseUrlRecursos + 'linho.png');
        this.load.image('item_ferro', baseUrlRecursos + 'ferro.png'); 
        
        this.load.image('item_pena', baseUrlRecursos + 'pena.png', { frameWidth: 48, frameHeight: 48 });
        
        this.load.image('item_sangue', baseUrlRecursos + 'sangue.png');
        // Nova imagem da Forja para o Thorek
        this.load.image('item_forja', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/itens/recurssos_mapas/forja.png');
        this.load.image('item_fornalha', 'https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/itens/recurssos_mapas/refino.png');
        // ==========================================
        // 🏰 GUILDA DOS AVENTUREIROS
        // ==========================================

        this.load.image(
            'icone_guilda',
            'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/ui/icone_guilda.png'
        );

    }

    create() {
        const meuIdDoBanco = localStorage.getItem("jogadorEldoraID");
        const meuNome = localStorage.getItem("jogadorEldoraNome") || "Aventureiro";
    
        const map = this.make.tilemap({ key: this.regiaoAtual });
        // Disponibiliza os objetos de referência do Tiled para sistemas como
        // MapaInterativo, que posicionam elementos animados sobre o mapa.
        this.tilemap = map;

        const marcadoresCapital = map.getObjectLayer('Zonas de Profundidade')?.objects || [];
        const obterMarcadorCapital = nome => marcadoresCapital.find(obj =>
            String(obj.name || '').trim().toLowerCase() === nome
        );
        const pontoMarcadorCapital = (nome, fracaoX, fracaoY, fallback) => {
            const obj = obterMarcadorCapital(nome);
            if (!obj) return fallback;
            return {
                x: Number(obj.x) + Number(obj.width) * fracaoX,
                y: Number(obj.y) + Number(obj.height) * fracaoY,
                bottom: Number(obj.y) + Number(obj.height)
            };
        };

        // Na Capital, esta camada de objetos marca as zonas de profundidade.
        // O nome antigo continua aceito enquanto o mapa é renomeado no Tiled.
        // A camada de arte "Acima do Jogador" é uma tile layer independente.
        const nomeCamadaZonaProfundidade = this.regiaoAtual === 'capital_eldora'
            ? 'Zonas de Profundidade'
            : this.regiaoAtual === 'pradaria_inicial'
                ? 'Acimado jogador'
                : null;
        const camadaZonaProfundidade = nomeCamadaZonaProfundidade
            ? map.getObjectLayer(nomeCamadaZonaProfundidade) ||
                (this.regiaoAtual === 'capital_eldora'
                    ? map.getObjectLayer('Acima do Jogador')
                    : null)
            : null;
        // Na Capital, visibilidade de camada/objeto só controla os guias no
        // editor. As zonas continuam ativas mesmo quando o usuário as oculta.
        const usarZonasMesmoOcultas = this.regiaoAtual === 'capital_eldora';
        this.zonasAcimaJogador = !usarZonasMesmoOcultas && camadaZonaProfundidade?.visible === false
            ? []
            : (camadaZonaProfundidade?.objects || [])
                .filter(obj => (usarZonasMesmoOcultas || obj.visible !== false) &&
                    Number.isFinite(Number(obj.x)) &&
                    Number.isFinite(Number(obj.y)) &&
                    Number(obj.width) > 0 &&
                    Number(obj.height) > 0)
                .map(obj => new Phaser.Geom.Rectangle(
                    Number(obj.x), Number(obj.y),
                    Number(obj.width), Number(obj.height)
                ));

        // A altura do mapa não muda durante a cena; guardamos uma vez para
        // não consultar limites da física e da câmera para cada ator/quadro.
        this.alturaMundoProfundidade = Math.max(Number(map.heightInPixels) || 0, 1);

        // Divide as áreas de sobreposição em células. Cada ator consulta só
        // as áreas próximas, preservando o teste geométrico original.
        this.tamanhoCelulaZonaAcima = 128;
        this.colunasIndiceZonaAcima = Math.max(
            1,
            Math.floor((Number(map.widthInPixels) || 0) / this.tamanhoCelulaZonaAcima) + 1
        );
        this.indiceZonasAcimaJogador = new Map();
        this.zonasAcimaJogador.forEach(zona => {
            const colunaInicial = Math.floor(zona.x / this.tamanhoCelulaZonaAcima);
            const colunaFinal = Math.floor(zona.right / this.tamanhoCelulaZonaAcima);
            const linhaInicial = Math.floor(zona.y / this.tamanhoCelulaZonaAcima);
            const linhaFinal = Math.floor(zona.bottom / this.tamanhoCelulaZonaAcima);

            for (let linha = linhaInicial; linha <= linhaFinal; linha++) {
                for (let coluna = colunaInicial; coluna <= colunaFinal; coluna++) {
                    const chave = linha * this.colunasIndiceZonaAcima + coluna;
                    let zonasDaCelula = this.indiceZonasAcimaJogador.get(chave);
                    if (!zonasDaCelula) {
                        zonasDaCelula = [];
                        this.indiceZonasAcimaJogador.set(chave, zonasDaCelula);
                    }
                    zonasDaCelula.push(zona);
                }
            }
        });
        
        let todosTilesets = [];

        if (map.tilesets.some(t => t.name === 'grama reino')) {
            todosTilesets.push(
                map.addTilesetImage('grama reino', 'tiles_grama')
            );
        }

        // ==========================================
        // 🏠 TILESETS CASAS
        // ==========================================
        // Alguns mapas possuem mais de um tileset
        // chamado "casas", com firstgid diferentes.
        // Precisamos ligar a imagem em TODOS eles.
        // ==========================================

        const tilesetsCasas =
            map.tilesets.filter(
                t => t.name === 'casas'
            );


        if (
            tilesetsCasas.length > 0
            &&
            this.textures.exists(
                'tiles_casas'
            )
        ) {

            const texturaCasas =
                this.textures.get(
                    'tiles_casas'
                );


            tilesetsCasas.forEach(
                tileset => {

                    tileset.setImage(
                        texturaCasas
                    );

                    todosTilesets.push(
                        tileset
                    );

                    console.log(
                        '🏠 Tileset casas carregado:',
                        tileset.firstgid
                    );

                }
            );

        }

        if (map.tilesets.some(t => t.name === 'HPGLobbyTileset')) {
            todosTilesets.push(
                map.addTilesetImage('HPGLobbyTileset', 'tiles_hpg')
            );
        }

        if (map.tilesets.some(t => t.name === 'arvores')) {
            todosTilesets.push(
                map.addTilesetImage('arvores', 'tiles_arvores')
            );
        }

        if (
            this.regiaoAtual === 'capital_eldora' &&
            map.tilesets.some(t => t.name === 'capital eldora')
        ) {
            todosTilesets.push(
                map.addTilesetImage('capital eldora', 'tiles_capital_eldora')
            );
        }
        if (this.regiaoAtual === 'pradaria_inicial' && map.tilesets.some(t => t.name === 'pradaria')) {
            todosTilesets.push(
                map.addTilesetImage('pradaria', 'tiles_pradaria')
            );
        }

        if (this.regiaoAtual === 'pico_grifo' && map.tilesets.some(t => t.name === 'chao')) {
            todosTilesets.push(
                map.addTilesetImage('chao', 'tiles_pico_grifo_base')
            );
        }

        if (this.regiaoAtual === 'mina_ferro' && map.tilesets.some(t => t.name === 'chao')) {
            todosTilesets.push(
                map.addTilesetImage('chao', 'tiles_mina_ferro_base')
            );
        }

        // Andares 2 e 3 da Mina: uma imagem por andar, como o andar 1.
        if ((this.regiaoAtual === 'mina_ferro_2' || this.regiaoAtual === 'mina_ferro_3') && map.tilesets.some(t => t.name === 'chao')) {
            todosTilesets.push(
                map.addTilesetImage('chao', 'tiles_' + this.regiaoAtual + '_base')
            );
        }

        if (this.regiaoAtual === 'campos_linho') {
            const texturasPorNome = {
                campos_linho_linho: 'tiles_campos_linho_linho',
                campos_linho_agua: 'tiles_campos_linho_agua',
                campos_linho_construcao: 'tiles_campos_linho_construcao',
                campos_linho_grama_estradas: 'tiles_campos_linho_grama_estradas'
            };

            map.tilesets.forEach(tileset => {
                const nomeTileset = String(tileset.name || '');
                const chaveTextura = texturasPorNome[nomeTileset];

                if (!chaveTextura) {
                    if (nomeTileset === 'moinho_helices_animacao_5quadros') {
                        return;
                    }
                    // O tileset de árvores já foi associado pelo fluxo comum.
                    // portal_anim não é usado por nenhuma camada deste mapa.
                    if (nomeTileset !== 'arvores' && nomeTileset !== 'portal_anim') {
                        console.warn(
                            '[Campos de Linho] Tileset sem textura mapeada:',
                            tileset.name,
                            tileset.firstgid
                        );
                    }
                    return;
                }

                if (!this.textures.exists(chaveTextura)) {
                    console.warn(
                        '[Campos de Linho] Textura não carregada:',
                        chaveTextura,
                        'para',
                        tileset.name
                    );
                    return;
                }

                const tilesetCarregado = map.addTilesetImage(
                    tileset.name,
                    chaveTextura
                );

                if (tilesetCarregado) {
                    todosTilesets.push(tilesetCarregado);
                    console.info(
                        '[Campos de Linho] Tileset vinculado:',
                        tileset.name,
                        '→',
                        chaveTextura
                    );
                } else {
                    console.warn(
                        '[Campos de Linho] Phaser não encontrou o tileset no TMJ:',
                        tileset.name,
                        tileset.firstgid
                    );
                }
            });
        }

        if (map.tilesets.some(t => t.name === 'pedreira')) {
            todosTilesets.push(
                map.addTilesetImage('pedreira', 'tiles_pedreira')
            );
        }

        if (
            this.regiaoAtual === 'capital_eldora' &&
            map.tilesets.some(t => t.name === 'cristal_mana_rotacao') &&
            this.textures.exists('estatua_pedroca_cristal')
        ) {
            todosTilesets.push(
                map.addTilesetImage(
                    'cristal_mana_rotacao',
                    'estatua_pedroca_cristal'
                )
            );
        }

        if (
            this.regiaoAtual === 'capital_eldora' &&
            map.tilesets.some(t => t.name === 'estatua_ergue_teclado') &&
            this.textures.exists('estatua_pedroca_despertar')
        ) {
            todosTilesets.push(
                map.addTilesetImage(
                    'estatua_ergue_teclado',
                    'estatua_pedroca_despertar'
                )
            );
        }

        // ==========================================
        // 🏰 TILESETS DA DUNGEON
        // ==========================================

        if (map.tilesets.some(t => t.name === 'dungeons')) {
            todosTilesets.push(
                map.addTilesetImage(
                    'dungeons',
                    'tiles_dungeon_base'
                )
            );
        }

        if (map.tilesets.some(t => t.name === 'dungeon_1_paredes')) {
            todosTilesets.push(
                map.addTilesetImage(
                    'dungeon_1_paredes',
                    'tiles_dungeon_paredes'
                )
            );
        }

        if (map.tilesets.some(t => t.name === 'dungeon_1_chao')) {
            todosTilesets.push(
                map.addTilesetImage(
                    'dungeon_1_chao',
                    'tiles_dungeon_chao'
                )
            );
        }
        
        // ==========================================
        // 📱 CORREÇÃO DE LINHAS ENTRE TILES
        // Principalmente em telas de celular
        // ==========================================
        [
            'tiles_grama',
            'tiles_casas',
            'tiles_hpg',
            'tiles_arvores',
            'tiles_pedreira',
            'tiles_pico_grifo_base',
            'tiles_mina_ferro_base',
            'tiles_mina_ferro_2_base',
            'tiles_mina_ferro_3_base',
            'tiles_campos_linho_linho',
            'tiles_campos_linho_agua',
            'tiles_campos_linho_construcao',
            'moinho_helices_animacao_5quadros'
        ].forEach(chave => {

            if (this.textures.exists(chave)) {

                const textura = this.textures.get(chave);

                textura.setFilter(
                    Phaser.Textures.FilterMode.NEAREST
                );
            }

        });
        
        // ==========================================
        // 🗺️ CAMADAS BAIXAS DOS MAPAS
        // ==========================================
        const camadasBaixas = this.regiaoAtual === 'pradaria_inicial'
            ? [
                'chao', 'estradas', 'estrada2', 'casas', 'moinho',
                'rio', 'ponte', 'arvores', 'arvores2', 'arvores3'
            ]
            : this.regiaoAtual === 'pico_grifo'
            ? ['Chao', 'Chao2', 'Arvores', 'Arvores2', 'Decoracao']
            : (this.regiaoAtual === 'mina_ferro' || this.regiaoAtual === 'mina_ferro_2' || this.regiaoAtual === 'mina_ferro_3')
            ? ['Chao']
            : this.regiaoAtual === 'campos_linho'
            ? [
                'chao1',
                'Chao1',
                'canteiros_linho',
                'Canteiros linho',
                'casas',
                'Casas',
                'campos_linho_arvores',
                'Campos linho arvores',
                'campos_linho_agua',
                'Campos linho agua',
                'Decoracao'
            ]
            : this.regiaoAtual === 'capital_eldora'
            ? map.layers.map(layer => layer.name)
                .filter(name => !['Acima do Jogador', 'acima do jogador', 'efeitos_superiores'].includes(name))
            : [
            // DUNGEON
            'fundo',
            'chao',
            'detalhes_chao',
            'paredes',
            'objetos',

            // MAPAS EXISTENTES
            'Chao Capital',
            'Ruas Capital',
            'Chao Catedral',
            'Piso',
            'grama',

            'Arvores Frente',
            'Casas',
            'Paredes',
            'Muralha',
            'Decoracao',
            'casas',

            'arvores',
            'arvores1',
            'arvores2',
            'pedras',
            'pedras1',
            'pedras2',
            'pedreira_base'
        ];

        // Cartelas em canvas do tamanho do mapa, transparentes fora dos
        // elementos decorativos posicionados em suas coordenadas originais.
        if (this.regiaoAtual === 'campos_linho') {
            [
                { chave: 'tiles_campos_linho_bosque_lilas', profundidade: 1 },
                { chave: 'tiles_campos_linho_vegetacao_rara', profundidade: 2 }
            ].forEach(({ chave, profundidade }) => {
                if (!this.textures.exists(chave)) return;

                this.add.image(0, 0, chave)
                    .setOrigin(0, 0)
                    .setDepth(profundidade);
            });
        }

        // O PNG de grama e estradas já é o mapa completo de 60×60 tiles.
        // Desenhá-lo como uma única imagem evita que uma falha no vínculo
        // da camada Chao do Tiled deixe Campos de Linho com o fundo preto.
        if (
            this.regiaoAtual === 'campos_linho' &&
            this.textures.exists('tiles_campos_linho_grama_estradas')
        ) {
            this.add.image(
                0,
                0,
                'tiles_campos_linho_grama_estradas'
            )
                .setOrigin(0, 0)
                .setDepth(-1);
        }

        camadasBaixas.forEach(l => {

            if (!map.getLayer(l)) {
                return;
            }

            let profundidade = 0;

            // ==========================================
            // 🏰 PROFUNDIDADES EXCLUSIVAS DA DUNGEON
            // ==========================================
            if (
                this.regiaoAtual === 'dungeon_01'
            ) {

                if (l === 'fundo') {
                    profundidade = 1;
                }
                else if (l === 'chao') {
                    profundidade = 0;
                }
                else if (l === 'detalhes_chao') {
                    profundidade = 2;
                }
                else if (l === 'paredes') {
                    profundidade = 5;
                }
                else if (l === 'objetos') {
                    profundidade = 10;
                }

            }

            // ==========================================
            // 🌍 MAPAS NORMAIS
            // ==========================================
            else if (this.regiaoAtual === 'capital_eldora') {
                // As árvores têm arte inteira, incluindo tronco e copa.
                // Participam das zonas: ator atrás em 9.x, à frente em 12+.
                // Casas e escadas de base continuam abaixo dos atores.
                profundidade = ['arvores', 'Arvores Frente', 'Muralha'].includes(l) ? 10 : 0;
            }
            else {

                // Mantém o comportamento antigo.
                // Todas as camadas comuns ficam no mesmo
                // depth e respeitam a ordem do Tiled/array.
                profundidade = 0;

                if (
                    l === 'Casas' ||
                    l === 'Casas2' ||
                    l === 'casas'
                ) {
                    profundidade = 10;
                }

                if (
                    this.regiaoAtual === 'pradaria_inicial' &&
                    (l === 'moinho' || l === 'arvores' || l === 'arvores2' || l === 'arvores3')
                ) {
                    profundidade = 10;
                }

                if (
                    this.regiaoAtual === 'capital_eldora' &&
                    this.zonasAcimaJogador.length > 0 &&
                    (l === 'Muralha' || l === 'Decoracao')
                ) {
                    profundidade = 10;
                }



            }

            const camadaCriada = map.createLayer(
                l,
                todosTilesets,
                0,
                0
            ).setDepth(profundidade);

        });


        // ==========================================
        // 🌀 PORTAIS DAS REGIÕES
        // ==========================================

        if (typeof PortalManager !== 'undefined') {

            this.portalManager =
                new PortalManager(
                    this,
                    map
                );

        } else {

            console.error(
                "❌ PortalManager não foi carregado."
            );

        }


        this.physics.world.setBounds(
            0,
            0,
            map.widthInPixels,
            map.heightInPixels
        );
    
        const perfilSolicitado = PERFIS_SPRITE_PERSONAGEM[this.skinAtiva];
        const perfilCompleto = !perfilSolicitado || (
            !this.skinPerfilFalhou && this.textures.exists(perfilSolicitado.texturaRepouso)
        );
        const skinFinal = this.textures.exists(this.skinAtiva) && perfilCompleto
            ? this.skinAtiva
            : 'aventureiro_base';
        this.skinBaseAtual = skinFinal;
        this.perfilSpriteAtual = PERFIS_SPRITE_PERSONAGEM[skinFinal] || null;
        this.player = this.physics.add.sprite(27 * 32, 29 * 32, skinFinal);
        this.player
            .setCollideWorldBounds(true)
            .setDepth(this.calcularProfundidadeAtor(this.player));

        // Reduz visualmente qualquer sprite para o tamanho final do mapa
        this.player.setDisplaySize(
            this.perfilSpriteAtual?.larguraVisual || 48,
            this.perfilSpriteAtual?.alturaVisual || 48
        );

        // ==========================================
        // 🚶 HITBOX REAL NOS PÉS DO PERSONAGEM
        // ==========================================

        // A hitbox permanece em pixels da cartela original e é escalada junto
        // com o sprite. Skins novas podem declarar dimensões próprias.
        const hitboxSkin = this.perfilSpriteAtual?.hitbox || {
            largura: 54, altura: 40, offsetX: 37, offsetY: 80
        };
        this.player.body
            .setSize(hitboxSkin.largura, hitboxSkin.altura)
            .setOffset(hitboxSkin.offsetX, hitboxSkin.offsetY);
        this.criarSombraDeContatoPersonagem();
        
        try {
            this.gerarAnimacoes(skinFinal);
            if (this.perfilSpriteAtual) {
                this.aplicarAnimacaoRepouso(this.player, skinFinal, this.direcaoParadaEspecial);
            }
        } catch(e) { console.error("Erro nas animações", e); }
    
        // Acompanhamento direto: não acumula atraso quando o FPS cai no celular.
        this.cameras.main.startFollow(this.player, true, 1, 1);
        this.cameras.main.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        this.cameras.main.setRoundPixels(true);
        
        // ==========================================
        // ÍCONE DA LOJA DE SKINS (SÓ NA CAPITAL)
        // ==========================================
        if (this.regiaoAtual === 'capital_eldora') {
            // Posiciona o emblema no marcador da construção no Tiled.
            const lojaSkins = pontoMarcadorCapital('loja skin', 0.5, 0.8, { x: 370, y: 1200 });
            const lojaSkinsX = lojaSkins.x;
            const lojaSkinsY = lojaSkins.y;
            const haloLojaSkins = this.add.circle(lojaSkinsX, lojaSkinsY, 24, 0xb45cff, 0.24)
                .setDepth(29)
                .setBlendMode(Phaser.BlendModes.ADD);
            const iconeLojaSkins = this.add.sprite(lojaSkinsX, lojaSkinsY, 'icone_loja_skins_capital')
                .setDepth(30)
                .setDisplaySize(40, 40)
                .setInteractive({ useHandCursor: true });

            const placaLojaSkins = this.add.container(lojaSkinsX, lojaSkinsY - 38).setDepth(40);
            const textoPlacaSkins = this.add.text(0, 0, 'ATELIÊ DE SKINS', {
                fontFamily: 'Cinzel, Georgia, serif',
                fontSize: '10px',
                color: '#ffe6a6',
                fontStyle: 'bold',
                stroke: '#32164f',
                strokeThickness: 3,
                shadow: { offsetX: 0, offsetY: 0, color: '#ffcf5c', blur: 6, fill: true }
            }).setOrigin(0.5);
            const larguraPlacaSkins = textoPlacaSkins.width + 18;
            const alturaPlacaSkins = textoPlacaSkins.height + 10;
            const fundoPlacaSkins = this.add.graphics();
            fundoPlacaSkins.fillStyle(0x29153d, 0.96);
            fundoPlacaSkins.lineStyle(2, 0xf3c969, 1);
            fundoPlacaSkins.fillRoundedRect(
                -larguraPlacaSkins / 2,
                -alturaPlacaSkins / 2,
                larguraPlacaSkins,
                alturaPlacaSkins,
                6
            );
            fundoPlacaSkins.strokeRoundedRect(
                -larguraPlacaSkins / 2,
                -alturaPlacaSkins / 2,
                larguraPlacaSkins,
                alturaPlacaSkins,
                6
            );
            fundoPlacaSkins.fillStyle(0x29153d, 1);
            fundoPlacaSkins.fillTriangle(-5, alturaPlacaSkins / 2 - 1, 5, alturaPlacaSkins / 2 - 1, 0, alturaPlacaSkins / 2 + 5);
            fundoPlacaSkins.lineStyle(2, 0xf3c969, 1);
            fundoPlacaSkins.beginPath();
            fundoPlacaSkins.moveTo(-5, alturaPlacaSkins / 2);
            fundoPlacaSkins.lineTo(0, alturaPlacaSkins / 2 + 5);
            fundoPlacaSkins.lineTo(5, alturaPlacaSkins / 2);
            fundoPlacaSkins.strokePath();
            placaLojaSkins.add([fundoPlacaSkins, textoPlacaSkins]);

            this.tweens.add({
                targets: haloLojaSkins,
                scale: 1.3,
                alpha: 0.38,
                duration: 900,
                ease: 'Sine.InOut',
                yoyo: true,
                repeat: -1
            });
            this.tweens.add({
                targets: iconeLojaSkins,
                y: iconeLojaSkins.y - 5,
                duration: 650,
                ease: 'Sine.InOut',
                yoyo: true,
                repeat: -1
            });
            this.tweens.add({
                targets: haloLojaSkins,
                y: haloLojaSkins.y - 5,
                duration: 650,
                ease: 'Sine.InOut',
                yoyo: true,
                repeat: -1
            });
            this.tweens.add({
                targets: placaLojaSkins,
                y: placaLojaSkins.y - 5,
                duration: 650,
                ease: 'Sine.InOut',
                yoyo: true,
                repeat: -1
            });
            iconeLojaSkins.on('pointerdown', (pointer, localX, localY, event) => {
                if (event) event.stopPropagation();
                const distancia = Phaser.Math.Distance.Between(this.player.x, this.player.y, iconeLojaSkins.x, iconeLojaSkins.y);
                if (distancia <= 112) {
                    window.location.href = '/loja-skins';
                    return;
                }
                const aviso = this.add.text(this.player.x, this.player.y - 50, 'Aproxime-se da loja de skins...', {
                    fontSize: '12px', fontFamily: 'Arial', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                }).setOrigin(0.5, 1).setDepth(100);
                this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 2000, onComplete: () => aviso.destroy() });
            });
        }

        if (this.regiaoAtual === 'capital_eldora') {
            // Posiciona o Merlin pelo marcador da banca no Tiled, para o NPC
            // acompanhar a posição que foi marcada dentro da tenda.
            const objetosZonaMercado = (
                map.getObjectLayer('Zonas de Profundidade') ||
                map.getObjectLayer('Acima do Jogador')
            )?.objects || [];
            const zonaMercadoMerlin = objetosZonaMercado.find(obj =>
                String(obj.name || '').trim().toLowerCase() === 'merc merlin'
            );
            const posicaoMerlin = zonaMercadoMerlin
                ? {
                    x: Number(zonaMercadoMerlin.x) + Number(zonaMercadoMerlin.width) / 2,
                    y: Number(zonaMercadoMerlin.y) + Number(zonaMercadoMerlin.height) * 0.73,
                }
                : { x: 785, y: 1815 };
            let npcMercador = this.add.sprite(posicaoMerlin.x, posicaoMerlin.y, 'npc_merlin');
            
            // 👇 Removi o setTint(0xf1c40f) para o novo sprite aparecer nas cores reais dele! 👇
            npcMercador.setDepth(5); 
            npcMercador.setFrame(1); 
            
            this.criarPlaquinhaNome(npcMercador.x, npcMercador.y - 20, '𝐌𝐞𝐫𝐥𝐢𝐧');


            let hitboxTenda = this.add.rectangle(npcMercador.x, npcMercador.y, 128, 128, 0xff0000, 0.001)
                .setDepth(100)
                .setInteractive({ useHandCursor: true });

            hitboxTenda.on('pointerdown', (pointer, localX, localY, event) => {
                if (event) event.stopPropagation();
                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, npcMercador.x, npcMercador.y);
                
                if (dist > 160) {
                    let aviso = this.add.text(this.player.x, this.player.y - 50, "Preciso me aproximar da tenda...", {
                        fontSize: '12px', fontFamily: 'Arial', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
                    this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 2000, onComplete: () => aviso.destroy() });
                } else {
                    if (typeof window.abrirLojaAventureiro === 'function') window.abrirLojaAventureiro();
                }
            });
        }
        // ==========================================
        // ==========================================
        // ⚖️ NOVA LOJA: MERCADO DO AVENTUREIRO (ENTRE PLAYERS)
        // ==========================================
        if (this.regiaoAtual === 'capital_eldora') {
            const mercado = pontoMarcadorCapital('mercado', 0.5, 0.8, { x: 1920, y: 1207, bottom: 1257 });
            const casaMercadoX = mercado.x;
            const casaMercadoY = mercado.y;
            // Aproximação abaixo da fachada e das colisões da construção.
            const aproximacaoMercado = { x: mercado.x, y: mercado.bottom + 48 };

            // Selo e letreiro ficam alinhados sobre o centro da entrada.
            const identificadorMercado = this.criarIdentificadorMercado(casaMercadoX, casaMercadoY);
            this.mercadoRealSelo = identificadorMercado.selo;

            // Só o emblema recebe o clique; a fachada deixa de capturar toques distantes.
            identificadorMercado.areaClique.on('pointerdown', (pointer, localX, localY, event) => {
                if (event) event.stopPropagation();
                if (this.player && this.player.isGathering) return;

                const dist = Phaser.Math.Distance.Between(
                    this.player.x,
                    this.player.y,
                    aproximacaoMercado.x,
                    aproximacaoMercado.y
                );

                if (dist > 24) {
                    // Caminha até a fachada e abre ao chegar, mesmo se a colisão
                    // parar o personagem alguns pixels antes do ponto de aproximação.
                    this.mercadoRealPendente = { ...aproximacaoMercado, raio: 24 };
                    this.target.set(aproximacaoMercado.x, aproximacaoMercado.y);
                    this.isMoving = true;
                    this.physics.moveToObject(this.player, this.target, 150);

                    let aviso = this.add.text(this.player.x, this.player.y - 50, "Indo ao Mercado...", {
                        fontSize: '12px', fontFamily: 'Arial', color: '#facc15', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
                    
                    this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 1500, onComplete: () => aviso.destroy() });
                    return;
                }

                this.mercadoRealPendente = null;
                this.pararPersonagem();
                this.abrirMercadoReal();
            });
        }
        
        // ============================================================
        // 🏰 GUILDA DOS AVENTUREIROS
        // 📍 Capital de Eldora - Tile 6,5
        // ============================================================

        if (this.regiaoAtual === 'capital_eldora') {

            // ==========================================
            // 📍 POSIÇÃO REAL NO MAPA
            // ==========================================

            // Âncora no centro da fachada da guilda, conforme a colisão no Tiled.
            const guildaX = 256;
            const guildaY = 186;
            const aproximacaoGuilda = { x: guildaX, y: 300 };


            // ==========================================
            // 🛡️ ÍCONE DA GUILDA
            // ==========================================

            let iconeGuilda = this.add.image(
                guildaX,
                guildaY,
                'icone_guilda'
            )
            .setDepth(30)
            .setDisplaySize(40, 40)
            .setInteractive({
                useHandCursor: true
            });


            // ==========================================
            // ✨ ÍCONE FLUTUANDO
            // ==========================================

            this.tweens.add({
                targets: iconeGuilda,

                y: guildaY - 7,

                duration: 700,

                yoyo: true,

                repeat: -1,

                ease: 'Sine.easeInOut'
            });


            // ==========================================
            // 🏷️ PLAQUINHA
            // ==========================================

            this.criarPlaquinhaNome(
                guildaX,
                guildaY + 42,
                'Guilda dos Aventureiros'
            );


            // ==========================================
            // 👆 CLIQUE NO ÍCONE
            // ==========================================

            iconeGuilda.on(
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


                    // Não interage enquanto coleta
                    if (
                        this.player &&
                        this.player.isGathering
                    ) {
                        return;
                    }


                    const distancia =
                        Phaser.Math.Distance.Between(
                            this.player.x,
                            this.player.y,
                            aproximacaoGuilda.x,
                            aproximacaoGuilda.y
                        );


                    // ==================================
                    // 🚶 LONGE DA GUILDA
                    // ==================================

                    if (distancia > 110) {

                        this.target.set(
                            aproximacaoGuilda.x,
                            aproximacaoGuilda.y
                        );

                        this.isMoving = true;

                        this.physics.moveToObject(
                            this.player,
                            this.target,
                            150
                        );


                        let aviso =
                            this.add.text(
                                this.player.x,
                                this.player.y - 50,
                                "Indo à Guilda...",
                                {
                                    fontSize: '12px',
                                    fontFamily: 'Arial',
                                    color: '#facc15',
                                    fontStyle: 'bold',
                                    stroke: '#000',
                                    strokeThickness: 3
                                }
                            )
                            .setOrigin(0.5, 1)
                            .setDepth(100);


                        this.tweens.add({
                            targets: aviso,

                            y: aviso.y - 20,

                            alpha: 0,

                            duration: 1500,

                            onComplete: () => {
                                aviso.destroy();
                            }
                        });


                        return;
                    }


                    // ==================================
                    // 🏰 JÁ ESTÁ PERTO
                    // ==================================

                    if (
                        typeof this.pararPersonagem
                        === 'function'
                    ) {
                        this.pararPersonagem();
                    }


                    // ==================================
                    // 🏰 ACESSO OFICIAL À GUILDA
                    // ==================================

                    const jogadorId =
                        localStorage.getItem(
                            "jogadorEldoraID"
                        );

                    if (!jogadorId) {

                        if (
                            typeof window.mostrarDialogoRPG
                            === 'function'
                        ) {

                            window.mostrarDialogoRPG(
                                "Guilda dos Aventureiros",
                                "Não consegui reconhecer sua identidade. Entre novamente no reino."
                            );
                        }

                        return;
                    }


                    fetch(
                        `/api/guild/acesso/${encodeURIComponent(
                            jogadorId
                        )}?t=${Date.now()}`,
                        {
                            cache: 'no-store'
                        }
                    )
                    .then(async resposta => {

                        const dados =
                            await resposta.json();

                        if (
                            !resposta.ok ||
                            !dados ||
                            !dados.success
                        ) {

                            throw new Error(
                                dados?.error ||
                                "Não foi possível consultar a Guilda."
                            );
                        }

                        return dados;
                    })
                    .then(dados => {
                        if (dados.carta_recolhida) window.carregarMeuPerfil?.();

                        // ==================================
                        // 🔒 AINDA NÃO É AVENTUREIRO
                        // ==================================

                        if (!dados.liberado) {

                            if (
                                typeof window.mostrarDialogoRPG
                                === 'function'
                            ) {

                                window.mostrarDialogoRPG(
                                    "Recepcionista da Guilda",
                                    dados.message ||
                                    "Você ainda não possui autorização para receber contratos da Guilda."
                                );
                            }

                            return;
                        }


                        // ==================================
                        // 📜 PRIMEIRA APRESENTAÇÃO
                        // ==================================

                        if (
                            dados.apresentacao_pendente
                        ) {

                            if (
                                typeof window.mostrarDialogoRPG
                                === 'function'
                            ) {

                                window.mostrarDialogoRPG(
                                    "Recepcionista da Guilda",
                                    "Espere... este selo pertence à Arquimaga Selene. Então você é o aventureiro de quem ela falou. Sua Carta de Recomendação foi reconhecida. A partir de hoje, seu nome será registrado nos livros da Guilda dos Aventureiros. Volte a falar comigo e o Quadro de Contratos estará disponível."
                                );
                            }


                            fetch(
                                '/api/guild/apresentacao/concluir',
                                {
                                    method: 'POST',

                                    headers: {
                                        'Content-Type':
                                            'application/json'
                                    },

                                    body: JSON.stringify({
                                        user_id:
                                            jogadorId
                                    })
                                }
                            )
                            .then(async resposta => {

                                const resultado =
                                    await resposta.json();

                                if (
                                    !resposta.ok ||
                                    !resultado.success
                                ) {

                                    throw new Error(resultado.error || 'Não foi possível registrar a carta. Fale novamente com a recepcionista.');
                                }
                                await window.carregarMeuPerfil?.();
                            })
                            .catch(erro => {

                                console.error(
                                    "❌ Erro ao registrar apresentação da Guilda:",
                                    erro
                                );
                                window.alertaEldora?.('Registro da Guilda', 'Não foi possível concluir o registro. Fale novamente com a recepcionista.', 'erro');
                            });


                            return;
                        }


                        // ==================================
                        // ⚔️ AVENTUREIRO JÁ REGISTRADO
                        // ==================================

                        if (
                            typeof window.abrirGuildaMissoes
                            === 'function'
                        ) {

                            window.abrirGuildaMissoes();

                        } else {

                            console.error(
                                "❌ abrirGuildaMissoes() não encontrada. " +
                                "Verifique guild_missions.js."
                            );
                        }
                    })
                    .catch(erro => {

                        console.error(
                            "❌ Erro ao consultar acesso à Guilda:",
                            erro
                        );

                        if (
                            typeof window.mostrarDialogoRPG
                            === 'function'
                        ) {

                            window.mostrarDialogoRPG(
                                "Guilda dos Aventureiros",
                                "Os registros da Guilda não puderam ser consultados agora. Tente novamente em instantes."
                            );
                        }
                    });
                }
            );
        }

        // ============================================================
        // 🏰 CASA DO CLÃ
        // 📍 Capital de Eldora - Tile 54,33
        //
        // O brasão NÃO é decidido pelo mapa.
        // O backend informa qual é o clã atual do jogador
        // e qual logo foi escolhida na configuração.
        // ============================================================

        if (
            this.regiaoAtual ===
            'capital_eldora'
        ) {

            const sedeCla = pontoMarcadorCapital('sede do cla', 0.5, 0.63, { x: 2978, y: 2036, bottom: 2161 });
            const clanX = sedeCla.x;
            const clanY = sedeCla.y;
            const aproximacaoCla = { x: sedeCla.x, y: sedeCla.bottom + 64 };


            // ==========================================
            // 👤 PERSONAGEM ATUAL
            // ==========================================

            const jogadorId =
                localStorage.getItem(
                    "jogadorEldoraID"
                );


            if (jogadorId) {

                fetch(
                    `/api/clan/meu_clan/${encodeURIComponent(
                        jogadorId
                    )}?t=${Date.now()}`
                )
                .then(
                    resposta => {

                        if (!resposta.ok) {
                            throw new Error(
                                "Não foi possível consultar o clã."
                            );
                        }

                        return resposta.json();
                    }
                )
                .then(
                    dados => {

                        // ==================================
                        // 🛡️ JOGADOR SEM CLÃ
                        // ==================================

                        if (
                            !dados ||
                            !dados.success ||
                            !dados.possui_clan ||
                            !dados.clan
                        ) {

                            this.criarPlaquinhaNome(
                                clanX,
                                clanY - 28,
                                'Casa dos Clãs'
                            );

                            return;
                        }


                        const clan =
                            dados.clan;


                        const logoUrl =
                            String(
                                clan.logo_url ||
                                ""
                            ).trim();


                        const logoId =
                            String(
                                clan.logo_id ||
                                "padrao"
                            )
                            .replace(
                                /[^a-zA-Z0-9_-]/g,
                                "_"
                            );


                        const nomeClan =
                            String(
                                clan.nome ||
                                "Clã"
                            );


                        const tagClan =
                            String(
                                clan.tag ||
                                ""
                            );


                        // ==================================
                        // 🏷️ NOME DO CLÃ NO PRÉDIO
                        // ==================================

                        const nomeExibicao =
                            tagClan
                                ? `${nomeClan} [${tagClan}]`
                                : nomeClan;


                        this.criarPlaquinhaNome(
                            clanX,
                            clanY - 28,
                            nomeExibicao
                        );


                        // ==================================
                        // SEM URL DE BRASÃO
                        // ==================================

                        if (!logoUrl) {

                            console.warn(
                                "⚠️ O clã não possui logo_url."
                            );

                            return;
                        }


                        // ==================================
                        // 🖼️ TEXTURA ÚNICA POR BRASÃO
                        // ==================================

                        const textureKey =
                            `icone_cla_${logoId}`;


                        // ==================================
                        // 🛡️ CRIA O ÍCONE
                        // ==================================

                        const criarIconeCla =
                            () => {

                                // Evita criar duas vezes
                                // caso o loader emita mais de
                                // um evento.
                                if (
                                    this.iconeClaMapa
                                ) {
                                    return;
                                }


                                const iconeCla =
                                    this.add.image(
                                        clanX,
                                        clanY - 72,
                                        textureKey
                                    )
                                    .setDepth(31)
                                    .setDisplaySize(
                                        46,
                                        46
                                    );


                                // Guarda a escala REAL depois
                                // de reduzir a imagem para 46x46.
                                const escalaBaseX =
                                    iconeCla.scaleX;

                                const escalaBaseY =
                                    iconeCla.scaleY;


                                this.iconeClaMapa =
                                    iconeCla;

                                // ==========================
                                // 👆 ENTRADA DO CLÃ
                                // ==========================

                                iconeCla.setInteractive({
                                    useHandCursor: true
                                });


                                iconeCla.on(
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


                                        // Não permite abrir
                                        // enquanto estiver coletando.
                                        if (
                                            this.player &&
                                            this.player.isGathering
                                        ) {
                                            return;
                                        }


                                        const distancia =
                                            Phaser.Math.Distance.Between(
                                                this.player.x,
                                                this.player.y,
                                                aproximacaoCla.x,
                                                aproximacaoCla.y
                                            );


                                        // ======================
                                        // 🚶 AINDA ESTÁ LONGE
                                        // ======================

                                        if (
                                            distancia >
                                            110
                                        ) {

                                            this.target.set(
                                                aproximacaoCla.x,
                                                aproximacaoCla.y
                                            );

                                            this.isMoving =
                                                true;


                                            this.physics
                                                .moveToObject(
                                                    this.player,
                                                    this.target,
                                                    150
                                                );


                                            const aviso =
                                                this.add.text(
                                                    this.player.x,
                                                    this.player.y - 50,
                                                    "Indo ao Clã...",
                                                    {
                                                        fontSize:
                                                            '12px',

                                                        fontFamily:
                                                            'Arial',

                                                        color:
                                                            '#facc15',

                                                        fontStyle:
                                                            'bold',

                                                        stroke:
                                                            '#000',

                                                        strokeThickness:
                                                            3
                                                    }
                                                )
                                                .setOrigin(
                                                    0.5,
                                                    1
                                                )
                                                .setDepth(
                                                    100
                                                );


                                            this.tweens.add({
                                                targets:
                                                    aviso,

                                                y:
                                                    aviso.y - 20,

                                                alpha:
                                                    0,

                                                duration:
                                                    1500,

                                                onComplete:
                                                    () => {
                                                        aviso.destroy();
                                                    }
                                            });


                                            return;
                                        }


                                        // ======================
                                        // 🏰 ESTÁ PERTO
                                        // ======================

                                        if (
                                            typeof this
                                                .pararPersonagem
                                            ===
                                            'function'
                                        ) {
                                            this.pararPersonagem();
                                        }


                                        if (
                                            typeof window
                                                .abrirTelaCla
                                            ===
                                            'function'
                                        ) {

                                            window
                                                .abrirTelaCla();

                                        } else {

                                            console.error(
                                                "❌ abrirTelaCla() " +
                                                "não foi encontrada."
                                            );
                                        }
                                    }
                                );
                                
                                // ==========================
                                // ✨ FLUTUAÇÃO
                                // ==========================

                                this.tweens.add({

                                    targets:
                                        iconeCla,

                                    y:
                                        clanY - 78,

                                    duration:
                                        900,

                                    yoyo:
                                        true,

                                    repeat:
                                        -1,

                                    ease:
                                        'Sine.easeInOut'
                                });


                                // ==========================
                                // ✨ PULSO SUAVE
                                // ==========================

                                this.tweens.add({

                                    targets:
                                        iconeCla,

                                    scaleX:
                                        escalaBaseX * 1.08,

                                    scaleY:
                                        escalaBaseY * 1.08,

                                    duration:
                                        900,

                                    yoyo:
                                        true,

                                    repeat:
                                        -1,

                                    ease:
                                        'Sine.easeInOut'
                                });

                            };


                        // ==================================
                        // ♻️ TEXTURA JÁ CARREGADA
                        // ==================================

                        if (
                            this.textures.exists(
                                textureKey
                            )
                        ) {

                            criarIconeCla();

                            return;
                        }


                        // ==================================
                        // 📥 CARREGA A LOGO ESCOLHIDA
                        // PELO LÍDER
                        // ==================================

                        this.load.image(
                            textureKey,
                            logoUrl
                        );


                        this.load.once(
                            `filecomplete-image-${textureKey}`,
                            criarIconeCla
                        );


                        this.load.once(
                            'loaderror',
                            arquivo => {

                                if (
                                    arquivo &&
                                    arquivo.key ===
                                    textureKey
                                ) {

                                    console.error(
                                        "❌ Não foi possível carregar " +
                                        "o brasão do clã:",
                                        logoUrl
                                    );
                                }
                            }
                        );


                        this.load.start();

                    }
                )
                .catch(
                    erro => {

                        console.error(
                            "❌ [CLÃ MAPA] " +
                            "Falha ao carregar brasão:",
                            erro
                        );
                    }
                );
            }
        }

        if (this.spawnX && this.spawnY) {

            this.player.setPosition(
                this.spawnX,
                this.spawnY
            );

        }
        else if (this.isRespawn) {

            // Ressurge na área marcada em frente à igreja no Tiled (tile 95,14).
            this.player.setPosition(
                95 * 32 + 16,
                14 * 32 + 16
            );

        }  


        // ==========================================
        // 🌀 NASCE NO PORTAL DA REGIÃO
        // ==========================================

        if (
            this.portalChegadaId &&
            this.portalManager
        ) {

            this.portalManager
                .posicionarJogadorNaChegada(
                    this.portalChegadaId
                );

        }

        this.playerNameText = window.criarPlacaNomeJogador(
            this,
            this.player.x,
            this.player.y - 37,
            meuNome
        );
        
        // ==========================================
        // 🏰 CAMADAS ACIMA DO JOGADOR
        // ==========================================
        const camadasAltas = [
            {
                nome: 'Acima do Jogador',
                // Na Capital, esta arte participa da ordenação dinâmica:
                // o ator fica à frente fora da zona (depth 12+) e atrás
                // dentro dela (depth 9.x). Depth 20 seria sempre superior.
                profundidade: this.regiaoAtual === 'capital_eldora' ? 11 : 20
            },
            {
                nome: 'acima do jogador',
                profundidade: 20
            },
            {
                nome: 'efeitos_superiores',
                profundidade: 21
            }
        ];

        camadasAltas.forEach(camada => {

            if (!map.getLayer(camada.nome)) {
                return;
            }

            const camadaCriada = map.createLayer(
                camada.nome,
                todosTilesets,
                0,
                0
            ).setDepth(camada.profundidade);

        });

        // As hélices ficam em uma camada de objetos do Tiled para guardar a
        // posição em pixels. O ponto do objeto é o centro do sprite (192×192).
        if (
            this.regiaoAtual === 'campos_linho' &&
            this.textures.exists('moinho_helices_animacao_5quadros')
        ) {
            const camadaObjetosMoinho = map.getObjectLayer('Moinho');
            const objetosMoinho = camadaObjetosMoinho?.objects || [];
            const chaveAnimacaoMoinho = 'moinho_helices_girando';

            if (objetosMoinho.length) {
                if (!this.anims.exists(chaveAnimacaoMoinho)) {
                    this.anims.create({
                        key: chaveAnimacaoMoinho,
                        frames: this.anims.generateFrameNumbers(
                            'moinho_helices_animacao_5quadros',
                            { start: 0, end: 4 }
                        ),
                        frameRate: 8,
                        repeat: -1
                    });
                }

                objetosMoinho.forEach(objeto => {
                    if (objeto.visible === false || !objeto.gid) return;

                    const helice = this.add.sprite(
                        objeto.x,
                        objeto.y,
                        'moinho_helices_animacao_5quadros',
                        0
                    )
                        .setOrigin(0.5, 0.5)
                        .setDepth(22);

                    if (objeto.width && objeto.height) {
                        helice.setDisplaySize(objeto.width, objeto.height);
                    }
                    if (objeto.rotation) {
                        helice.setRotation(Phaser.Math.DegToRad(objeto.rotation));
                    }
                    helice.play(chaveAnimacaoMoinho);
                });

                console.info(
                    `[Campos de Linho] Hélices de ${objetosMoinho.length} moinho(s) animando como objetos do Tiled.`
                );
            } else {
                console.warn(
                    '[Campos de Linho] Camada de objetos Moinho sem hélices.'
                );
            }
        }
    
        if (map.getLayer('Camada de Colisoes')) {

            let layerCol = map.createLayer(
                'Camada de Colisoes',
                todosTilesets,
                0,
                0
            );

            layerCol
                .setCollisionByExclusion([-1])
                .setVisible(false);

            this.physics.add.collider(
                this.player,
                layerCol
            );
        }

        // ==========================================
        // 🏰 COLISÕES POR OBJETOS — DUNGEONS
        // ==========================================
        const camadaColisaoObjetos =
            map.getObjectLayer('colisao') || map.getObjectLayer('Colisao');

        if (
            camadaColisaoObjetos &&
            Array.isArray(camadaColisaoObjetos.objects)
        ) {

            const grupoColisoesObjetos = this.regiaoAtual === 'capital_eldora'
                ? this.physics.add.staticGroup() : null;

            const adicionarHitboxEstatica = (x, y, largura, altura) => {
                if (largura <= 0 || altura <= 0) {
                    return;
                }

                const hitbox = this.add.zone(
                    x,
                    y,
                    largura,
                    altura
                );

                if (grupoColisoesObjetos) {
                    grupoColisoesObjetos.add(hitbox);
                } else {
                    this.physics.add.existing(hitbox, true);
                    this.physics.add.collider(this.player, hitbox);
                }
            };

            // Arcade Physics trabalha com caixas alinhadas aos eixos. Para
            // aproximar retângulos girados, dividimos o lado maior em trechos
            // curtos e criamos uma caixa alinhada para cada trecho.
            const adicionarRetanguloOrientado = (
                centroX,
                centroY,
                largura,
                altura,
                angulo
            ) => {
                if (Math.abs(angulo % 360) < 0.01) {
                    adicionarHitboxEstatica(
                        centroX,
                        centroY,
                        largura,
                        altura
                    );
                    return;
                }

                const radianos = Phaser.Math.DegToRad(angulo);
                const cos = Math.cos(radianos);
                const sin = Math.sin(radianos);
                const ladoMaior = Math.max(largura, altura);
                const quantidade = Math.max(1, Math.ceil(ladoMaior / 24));
                const ladoLongoHorizontal = largura >= altura;

                for (let indice = 0; indice < quantidade; indice++) {
                    const trecho = ladoMaior / quantidade;
                    const deslocamento =
                        -ladoMaior / 2 + trecho * (indice + 0.5);

                    const deslocamentoX = ladoLongoHorizontal
                        ? deslocamento
                        : 0;
                    const deslocamentoY = ladoLongoHorizontal
                        ? 0
                        : deslocamento;

                    const x = centroX + deslocamentoX * cos - deslocamentoY * sin;
                    const y = centroY + deslocamentoX * sin + deslocamentoY * cos;
                    const trechoLargura = ladoLongoHorizontal ? trecho : largura;
                    const trechoAltura = ladoLongoHorizontal ? altura : trecho;
                    const larguraAABB =
                        Math.abs(cos) * trechoLargura + Math.abs(sin) * trechoAltura;
                    const alturaAABB =
                        Math.abs(sin) * trechoLargura + Math.abs(cos) * trechoAltura;

                    adicionarHitboxEstatica(
                        x,
                        y,
                        larguraAABB,
                        alturaAABB
                    );
                }
            };

            camadaColisaoObjetos.objects.forEach(obj => {

                if (!obj) {
                    return;
                }

                const largura =
                    Number(obj.width || 0);

                const altura =
                    Number(obj.height || 0);

                const rotacao = Number(obj.rotation || 0);

                // Polígonos desenhados no Tiled podem ter width/height zerados.
                // Convertemos seus lados em hitboxes curtas para não descartá-los.
                if (Array.isArray(obj.polygon) && obj.polygon.length >= 2) {
                    const radianos = Phaser.Math.DegToRad(rotacao);
                    const cos = Math.cos(radianos);
                    const sin = Math.sin(radianos);
                    const pontos = obj.polygon.map(ponto => ({
                        x: Number(obj.x || 0) + Number(ponto.x || 0) * cos - Number(ponto.y || 0) * sin,
                        y: Number(obj.y || 0) + Number(ponto.x || 0) * sin + Number(ponto.y || 0) * cos
                    }));

                    pontos.forEach((ponto, indice) => {
                        const proximo = pontos[(indice + 1) % pontos.length];
                        const dx = proximo.x - ponto.x;
                        const dy = proximo.y - ponto.y;
                        const comprimento = Math.hypot(dx, dy);

                        if (comprimento <= 0) {
                            return;
                        }

                        adicionarRetanguloOrientado(
                            (ponto.x + proximo.x) / 2,
                            (ponto.y + proximo.y) / 2,
                            comprimento,
                            12,
                            Phaser.Math.RadToDeg(Math.atan2(dy, dx))
                        );
                    });

                    return;
                }

                if (largura <= 0 || altura <= 0) {
                    return;
                }

                const radianos = Phaser.Math.DegToRad(rotacao);
                const cos = Math.cos(radianos);
                const sin = Math.sin(radianos);
                const centroX =
                    Number(obj.x || 0) + (largura / 2) * cos - (altura / 2) * sin;

                const centroY =
                    Number(obj.y || 0) + (largura / 2) * sin + (altura / 2) * cos;

                adicionarRetanguloOrientado(
                    centroX,
                    centroY,
                    largura,
                    altura,
                    rotacao
                );
            });
            if (grupoColisoesObjetos && grupoColisoesObjetos.getLength() > 0) {
                this.physics.add.collider(this.player, grupoColisoesObjetos);
            }
        }

        // O editor de colisões de blocos do Tiled grava as formas no tileset,
        // não na camada de objetos "colisao". Criamos corpos com o tamanho real
        // dessas formas; setCollisionFromCollisionGroup bloquearia o tile inteiro.
        if (this.regiaoAtual === 'capital_eldora' || this.regiaoAtual === 'pradaria_inicial') {
            const entradaTilemap = this.cache.tilemap.get(this.regiaoAtual);
            const dadosTiled = entradaTilemap && entradaTilemap.data;
            if (dadosTiled && Array.isArray(dadosTiled.tilesets)) {
                // O Tiled guarda cada forma pelo id local do seu tileset.
                // Convertemos para gid global para incluir casas e grama reino.
                const formasPorGid = new Map();
                dadosTiled.tilesets.forEach(tileset => {
                    (tileset.tiles || []).forEach(tile => {
                        const formas = tile.objectgroup && tile.objectgroup.objects;
                        if (Array.isArray(formas) && formas.length > 0) {
                            formasPorGid.set(Number(tileset.firstgid) + Number(tile.id), formas);
                        }
                    });
                });
                const corposTiles = this.physics.add.staticGroup();
                const larguraTile = Number(dadosTiled.tilewidth);
                const alturaTile = Number(dadosTiled.tileheight);
                const transformarPonto = (x, y, flags) => {
                    if (flags & 0x20000000) [x, y] = [y, x];
                    if (flags & 0x80000000) x = larguraTile - x;
                    if (flags & 0x40000000) y = alturaTile - y;
                    return { x, y };
                };
                const adicionarCorpo = (x, y, largura, altura) => {
                    if (largura <= 0 || altura <= 0) return null;
                    const zona = this.add.zone(x + largura / 2, y + altura / 2, largura, altura);
                    corposTiles.add(zona);
                    zona.body.setSize(largura, altura).updateFromGameObject();
                    return zona.body;
                };

                // Tiles colocados como objetos (portal e estátua animada) não
                // aparecem em layer.data. Suas formas usam o tamanho original
                // do tileset e precisam acompanhar a escala do sprite no mapa.
                this.adicionarColisaoDeObjetoTile = (gidOriginal, x, y, largura, altura, ativo = true) => {
                    const gid = gidOriginal & 0x1fffffff;
                    const formas = formasPorGid.get(gid);
                    const tileset = dadosTiled.tilesets.find(item =>
                        gid >= item.firstgid && gid < item.firstgid + item.tilecount
                    );
                    if (!formas || !tileset || largura <= 0 || altura <= 0) return [];

                    const escalaX = largura / Number(tileset.tilewidth);
                    const escalaY = altura / Number(tileset.tileheight);
                    const corpos = [];
                    formas.forEach(forma => {
                        if (forma.visible === false) return;
                        const rad = Phaser.Math.DegToRad(Number(forma.rotation || 0));
                        const cos = Math.cos(rad);
                        const sin = Math.sin(rad);
                        const polygon = Array.isArray(forma.polygon);
                        const pontosLocais = polygon
                            ? forma.polygon
                            : [{ x: 0, y: 0 }, { x: Number(forma.width || 0), y: 0 },
                                { x: Number(forma.width || 0), y: Number(forma.height || 0) },
                                { x: 0, y: Number(forma.height || 0) }];
                        const pontos = pontosLocais.map(ponto => ({
                            x: x + (Number(forma.x || 0) + ponto.x * cos - ponto.y * sin) * escalaX,
                            y: y + (Number(forma.y || 0) + ponto.x * sin + ponto.y * cos) * escalaY
                        }));
                        if (pontos.length < 2) return;

                        const registrar = (minX, minY, maxX, maxY) => {
                            const corpo = adicionarCorpo(minX, minY, maxX - minX, maxY - minY);
                            if (corpo) {
                                corpo.enable = ativo;
                                corpos.push(corpo);
                            }
                        };
                        if (polygon) {
                            pontos.forEach((ponto, indice) => {
                                const proximo = pontos[(indice + 1) % pontos.length];
                                const margem = 3;
                                registrar(
                                    Math.min(ponto.x, proximo.x) - margem,
                                    Math.min(ponto.y, proximo.y) - margem,
                                    Math.max(ponto.x, proximo.x) + margem,
                                    Math.max(ponto.y, proximo.y) + margem
                                );
                            });
                        } else {
                            registrar(
                                Math.min(...pontos.map(ponto => ponto.x)),
                                Math.min(...pontos.map(ponto => ponto.y)),
                                Math.max(...pontos.map(ponto => ponto.x)),
                                Math.max(...pontos.map(ponto => ponto.y))
                            );
                        }
                    });
                    return corpos;
                };

                // Somente colisões estáticas dos tiles são deduplicadas.
                // Portal e estátua mantêm corpos independentes para ativação.
                const colisoesTilesUnicas = new Set();
                const adicionarCorpoTile = (x, y, largura, altura) => {
                    if (this.regiaoAtual === 'capital_eldora') {
                        const chave = JSON.stringify([x, y, largura, altura]);
                        if (colisoesTilesUnicas.has(chave)) return;
                        colisoesTilesUnicas.add(chave);
                    }
                    return adicionarCorpo(x, y, largura, altura);
                };

                dadosTiled.layers
                    .filter(layer => layer.type === 'tilelayer' && Array.isArray(layer.data))
                    .forEach(layer => {
                        const deslocamentoX = Number(layer.offsetx || 0) + Number(layer.x || 0) * larguraTile;
                        const deslocamentoY = Number(layer.offsety || 0) + Number(layer.y || 0) * alturaTile;
                        layer.data.forEach((gidOriginal, indice) => {
                            const gid = gidOriginal & 0x1fffffff;
                            const formas = formasPorGid.get(gid);
                            if (!formas) return;

                            const origemX = (indice % layer.width) * larguraTile + deslocamentoX;
                            const origemY = Math.floor(indice / layer.width) * alturaTile + deslocamentoY;
                            const flags = gidOriginal >>> 0;
                            formas.forEach(forma => {
                                if (forma.visible === false) return;
                                const rad = Phaser.Math.DegToRad(Number(forma.rotation || 0));
                                const cos = Math.cos(rad);
                                const sin = Math.sin(rad);
                                let pontos;
                                if (Array.isArray(forma.polygon)) {
                                    pontos = forma.polygon.map(ponto => ({
                                        x: Number(ponto.x || 0), y: Number(ponto.y || 0)
                                    }));
                                } else {
                                    const w = Number(forma.width || 0);
                                    const h = Number(forma.height || 0);
                                    pontos = [{ x: 0, y: 0 }, { x: w, y: 0 },
                                        { x: w, y: h }, { x: 0, y: h }];
                                }
                                pontos = pontos.map(ponto => {
                                    const x = Number(forma.x || 0) + ponto.x * cos - ponto.y * sin;
                                    const y = Number(forma.y || 0) + ponto.x * sin + ponto.y * cos;
                                    const transformado = transformarPonto(x, y, flags);
                                    return { x: origemX + transformado.x, y: origemY + transformado.y };
                                });
                                if (pontos.length < 2) return;

                                // Polígonos delimitam as bordas; retângulos usam
                                // sua área exata (ou a caixa externa se girados).
                                if (Array.isArray(forma.polygon)) {
                                    pontos.forEach((ponto, pos) => {
                                        const proximo = pontos[(pos + 1) % pontos.length];
                                        const margem = 3;
                                        adicionarCorpoTile(
                                            Math.min(ponto.x, proximo.x) - margem,
                                            Math.min(ponto.y, proximo.y) - margem,
                                            Math.abs(ponto.x - proximo.x) + 2 * margem,
                                            Math.abs(ponto.y - proximo.y) + 2 * margem
                                        );
                                    });
                                } else {
                                    const xs = pontos.map(ponto => ponto.x);
                                    const ys = pontos.map(ponto => ponto.y);
                                    const x = Math.min(...xs);
                                    const y = Math.min(...ys);
                                    adicionarCorpoTile(x, y, Math.max(...xs) - x, Math.max(...ys) - y);
                                }
                            });
                        });
                    });

                const portais = map.getObjectLayer('Portais');
                (portais?.objects || []).forEach(objeto => {
                    if (!objeto.gid || objeto.visible === false) return;
                    this.adicionarColisaoDeObjetoTile(
                        objeto.gid,
                        Number(objeto.x),
                        Number(objeto.y) - Number(objeto.height),
                        Number(objeto.width),
                        Number(objeto.height)
                    );
                });

                if (corposTiles.getLength() > 0) {
                    this.physics.add.collider(this.player, corposTiles);
                }
            }
        }

        this.target = new Phaser.Math.Vector2();
        
        try {
            if (typeof MapaHUD !== 'undefined') this.hud = new MapaHUD(this);
            // Posições intermediárias alimentam multiplayer e incubação; timer pertence à cena.
            this.time.addEvent({ delay: 250, loop: true, callback: () => this.enviarPosicaoMapa() });

            // Os objetos do mapa (incluindo o monumento) não dependem do Socket.IO.
            if (typeof MapaInterativo !== 'undefined') {
                this.interativo = new MapaInterativo(this);
            }

            // Registra as escutas de mobs antes de entrar na região. O servidor
            // responde à entrada com a lista inicial assim que o multiplayer conecta.
            if (typeof socket !== 'undefined' && socket) {
                if (typeof window.atualizarCarregamento === 'function') {
                    window.atualizarCarregamento(99, 'Sincronizando as criaturas do mapa...');
                }
                if (typeof MotorDeInvasao !== 'undefined') this.motorInvasao = new MotorDeInvasao(this, socket);
                if (typeof MotorCacada !== 'undefined') {
                    this.motorCacada = new MotorCacada(this, socket);
                }
                if (typeof MotorMultiplayer !== 'undefined') this.motorMultiplayer = new MotorMultiplayer(this, socket);
            } else {
                // Sem Socket.IO não há snapshot remoto a aguardar.
                this.mobsMapaInicialPronto = true;
            }

            // O portal é conteúdo do mapa/evento, então sua vida não depende
            // de o Socket.IO estar conectado. Esperamos a cena terminar o boot
            // antes da primeira consulta e depois atualizamos periodicamente.
            this.portalRefreshTimer?.remove(false);
            this.portalRefreshTimer = this.time.addEvent({
                delay: 60000,
                loop: true,
                callback: () => { if (!document.hidden) this.atualizarPortalSombrio(); },
            });
            this.time.delayedCall(500, () => this.atualizarPortalSombrio());
            this.events.once('shutdown', () => {
                this.portalRefreshTimer?.remove(false);
                this.portalRefreshTimer = null;
                this.removerPortalSombrio();
            });

            // ==========================================
            // 🏰 SISTEMA DE EVENTOS DA DUNGEON 01
            // ==========================================
            if (
                this.regiaoAtual === 'dungeon_01' &&
                typeof DungeonEventManager !== 'undefined'
            ) {
                this.dungeonEventManager = new DungeonEventManager(
                    this,
                    map
                );

                this.dungeonEventManager
                    .iniciar()
                    .catch(erro => {
                        console.error(
                            "❌ [DUNGEON EVENT] Erro ao iniciar:",
                            erro
                        );
                    });
            }

            // Inicialização dos NPCs
            if (typeof NPCsEngine !== 'undefined') {
                this.motorNPC = new NPCsEngine(this);
    
                // ==========================================
                // 📍 SPAWN DE MESTRES POR REGIÃO (IDs CORRIGIDOS)
                // ==========================================

                if (this.regiaoAtual === 'capital_eldora') {
                    this.motorNPC.spawnNPCAndante('varek', 'Capitão Varek', 'npc_varek', 40 * 32 + 16, 50 * 32 + 16, 40 * 32 + 16, 50 * 32 + 16);
                    this.motorNPC.spawnNPCAndante('selene', 'Arquimaga Selene', 'npc_selene', 47 * 32 + 16, 16 * 32 + 16, 47 * 32 + 16, 16 * 32 + 16);
                    this.motorNPC.spawnNPCAndante('thorek', 'Mestre-Artesão Thorek', 'npc_thorek', 48 * 32, 29 * 32, 55 * 32, 29 * 32);
                    this.motorNPC.spawnNPCAndante('paracelso', 'Alquimista Paracelso', 'npc_paracelso', 50 * 32, 37 * 32, 46 * 32, 37 * 32);
                }
                else if (this.regiaoAtual === 'pradaria_inicial') {
                    this.motorNPC.spawnNPCAndante('grom', 'Grom o Caçador', 'npc_grom', 48 * 32, 9 * 32, 48 * 32, 16 * 32);
                    this.motorNPC.spawnNPCAndante('elara', 'Madame Elara', 'npc_elara', 20 * 32, 30 * 32, 25 * 32, 30 * 32);
                }
                else if (this.regiaoAtual === 'floresta_sombria') {
                    window.BruxaPocoes.criarNPC(this);
                    this.motorNPC.spawnNPCAndante('sylas', 'Guarda-Bosque Sylas', 'npc_sylas', 37 * 32, 14 * 32, 30 * 32, 14 * 32);
                }
                else if (this.regiaoAtual === 'pedreira_granito') {
                    this.motorNPC.spawnNPCAndante('borin', 'Mestre Bórin', 'npc_borin', 5 * 32, 19 * 32, 5 * 32, 19 * 32);
                }

            } else {
                console.warn("Motor de NPCs não carregado no index.html!");
            }
        } catch (e) {
            console.error("Erro crítico na inicialização dos motores, o mapa foi salvo:", e);
        }
        
        // 👇 2. O CLIMA SOMBRIO, CHUVA E TROVÕES DA FLORESTA 👇
        if (this.regiaoAtual === 'floresta_sombria') {
            // --- A. FILTRO AZUL/SOMBRIO ---
            let filtroSombrio = this.add.rectangle(
                map.widthInPixels / 2, 
                map.heightInPixels / 2, 
                map.widthInPixels, 
                map.heightInPixels, 
                0x0f172a 
            );
            filtroSombrio.setAlpha(0.55); 
            filtroSombrio.setDepth(90); 
            
            // 👇 A MÁGICA ESTÁ AQUI: Diz pro Phaser que o clique passa reto pela escuridão 👇
            filtroSombrio.disableInteractive(); 
            
            // --- B. CRIANDO A GOTA DE CHUVA NO CÓDIGO ---
            // 👇 A TRAVA DE SEGURANÇA: Só cria a gota se ela não existir na memória! 👇
            if (!this.textures.exists('gota_chuva')) {
                let graficosChuva = this.make.graphics({ x: 0, y: 0, add: false });
                graficosChuva.fillStyle(0x88ccff, 0.6); 
                graficosChuva.fillRect(0, 0, 2, 12); 
                graficosChuva.generateTexture('gota_chuva', 2, 12); 
            }
            
            // --- C. SISTEMA DE PARTÍCULAS (CHUVA) ---
           let particulasChuva = this.add.particles(0, 0, 'gota_chuva', {
                // Nasce em toda a largura da TELA, e não mais do mapa inteiro
                x: { min: 0, max: this.cameras.main.width }, 
                y: -50, 
                lifespan: 1500, 
                speedY: { min: 500, max: 700 }, 
                speedX: { min: -30, max: 30 }, 
                scale: { start: 1, end: 0.5 }, 
                quantity: 8, // Diminuímos a quantidade porque a área coberta agora é menor
                blendMode: 'ADD' 
            });
            
            particulasChuva.setDepth(91);
            
            // 👇 A MÁGICA PROFISSIONAL AQUI 👇
            // Isso "descola" a chuva do chão do mapa e gruda na câmera do jogador!
            particulasChuva.setScrollFactor(0);

            // --- D. SISTEMA DE TROVÕES (RELÂMPAGOS) ---
            const dispararTrovao = () => {
                // Só dispara se a cena ainda estiver rodando e na floresta
                if (this.scene.isActive() && this.regiaoAtual === 'floresta_sombria') {
                    
                    // Cria um clarão branco rapidinho na tela toda (150ms) com força de 60%
                    this.cameras.main.flash(150, 255, 255, 255, 0.6);
                    
                    // Sorteia um tempo aleatório para o próximo trovão (entre 5 e 15 segundos)
                    let proximoTrovao = Phaser.Math.Between(5000, 15000);
                    
                    // Programa o próximo disparo!
                    this.time.delayedCall(proximoTrovao, dispararTrovao);
                }
            };
            
            // Começa o ciclo de relâmpagos 3 segundos depois que você entra no mapa
            this.time.delayedCall(3000, dispararTrovao);
        }
        
        this.input.on('pointerdown', (pointer) => {

            const taverna = document.getElementById('hub-social');
            if (taverna && getComputedStyle(taverna).display !== 'none') return;

            if (this.isDead || window.BruxaPocoes?.aberta || window.__mercadoAberto || window.__guildaAberta || window.combateAbertoBloqueandoMapa || window.__eldoraDialogAberto || window.__oficinaRunasAberta) return;

            // O clique no selo do Mercado é tratado pelo próprio emblema, sem
            // também mandar o personagem caminhar para as coordenadas do ícone.
            if (this.mercadoRealSelo?.active && Phaser.Math.Distance.Between(
                pointer.worldX,
                pointer.worldY,
                this.mercadoRealSelo.x,
                this.mercadoRealSelo.y
            ) <= 25) return;

            // ==========================================
            // 🛡️ HUD DE STATUS ABERTO
            // Não permite o clique chegar ao mapa.
            // ==========================================

            if (
                window.__painelStatusAberto
            ) {
                return;
            }

            // ==========================================
            // 🌀 MENU DO PORTAL ABERTO
            // ==========================================

            if (
                document.getElementById(
                    'eldora-portal-overlay'
                )
            ) {
                return;
            }
            
            // 👇 TRAVA DE MOVIMENTO: Se o diálogo do NPC estiver aberto, ignora o clique!
            const caixaDialogo = document.getElementById('rpg-dialogo-container');
            if (caixaDialogo && caixaDialogo.style.display === 'block') {
                return; 
            }
            // 🔥 TRAVA DE AÇÃO: Se estiver coletando, cancela o clique de andar!
            if (this.player && this.player.isGathering) {
                // Cria um textinho subindo pra avisar o jogador que ele tá ocupado
                let aviso = this.add.text(this.player.x, this.player.y - 60, "Ocupado...", {
                    fontSize: '12px', fontFamily: 'Arial', color: '#facc15', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                }).setOrigin(0.5, 1).setDepth(100);
                this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 1500, onComplete: () => aviso.destroy() });
                return; // O 'return' impede o código de descer e fazer o boneco andar!
            }
            
            if (typeof window.AudioManager !== 'undefined' && !window.AudioManager.isMuted && !window.AudioManager.musicaAtual) {
                if (this.regiaoAtual === 'capital_eldora') window.AudioManager.tocarMusica('bgm_capital');
                else if (this.regiaoAtual === 'pradaria_inicial') window.AudioManager.tocarMusica('bgm_pradaria');
                else if (this.regiaoAtual === 'floresta_sombria') window.AudioManager.tocarMusica('bgm_floresta');
            }

            try {
                if (this.hud && typeof this.hud.clicouNaUI === 'function') {
                    if (this.hud.clicouNaUI(pointer)) return;
                }
            } catch(e) {}

            const alvoManual = this.motorCacada?.alvoManualPendente;
            const cliqueNoAlvoManual = alvoManual?.sprite?.active &&
                Phaser.Math.Distance.Between(
                    pointer.worldX,
                    pointer.worldY,
                    alvoManual.sprite.x,
                    alvoManual.sprite.y
                ) <= 80;
            if (!cliqueNoAlvoManual) this.motorCacada?.cancelarAlvoManual?.();

            // 🤖 AUTO CAÇADA
            // Clique manual no mapa sempre cancela a Auto Caçada.
            if (
                this.motorCacada &&
                this.motorCacada.autoCacadaAtiva &&
                typeof this.motorCacada.pararAutoCacada === "function"
            ) {
                this.motorCacada.pararAutoCacada("clique manual no mapa", false);
            }

            this.mercadoRealPendente = null;
            this.target.set(pointer.worldX, pointer.worldY);
            this.isMoving = true;
            this.physics.moveToObject(this.player, this.target, 150);

        });
        this.cursores = this.input.keyboard.createCursorKeys();
        this.teclasWASD = this.input.keyboard.addKeys('W,A,S,D');

        // ==========================================
        // 🛡️ LIBERA TECLADO PARA CHAT / INPUTS
        // ==========================================
        try {
            const K = Phaser.Input.Keyboard.KeyCodes;

            [
                K.W,
                K.A,
                K.S,
                K.D,

                K.UP,
                K.DOWN,
                K.LEFT,
                K.RIGHT,

                // 🔥 IMPORTANTE:
                // createCursorKeys() também captura SPACE e SHIFT.
                // Se não liberarmos SPACE, não é possível escrever
                // frases normalmente nos inputs HTML.
                K.SPACE,
                K.SHIFT

            ].forEach(codigo => {
                this.input.keyboard.removeCapture(codigo);
            });

        } catch (e) {
            console.warn(
                "Aviso: não foi possível liberar as teclas para os inputs:",
                e
            );
        }

        this.instalarProtecaoTecladoInputs();
        
        if (typeof window.AudioManager !== 'undefined') {
            // Toca a música certa dependendo do mapa ao carregar a cena
            if (this.regiaoAtual === 'capital_eldora') {
                window.AudioManager.tocarMusica('bgm_capital');
            } else if (this.regiaoAtual === 'pradaria_inicial') {
                window.AudioManager.tocarMusica('bgm_pradaria');
            } else if (this.regiaoAtual === 'floresta_sombria') {
                window.AudioManager.tocarMusica('bgm_floresta');
            }
        }
        
        const expressoesMapa = window.EXPRESSOES_EMOJI_MAPA || [
            { id: 'alegria', asset: 'emoji_alegria.png' }, { id: 'sorriso', asset: 'emoji_sorrisos.png' },
            { id: 'choro', asset: 'emoji_choro.png' }, { id: 'festa', asset: 'emoji_festa.png' },
            { id: 'amor', asset: 'emoji_apaixonado.png' }, { id: 'surpresa', asset: 'emoji_surpresa.png' },
            { id: 'risada', asset: 'emoji_risada.png' }, { id: 'sono', asset: 'emoji_sono.png' },
            { id: 'raiva', asset: 'emoji_raiva.png' }
        ];
        expressoesMapa.forEach(({ id }) => {
            const chave = `emoji_${id}`;
            const animacao = `anim_${chave}`;
            if (this.textures.exists(chave) && !this.anims.exists(animacao)) {
                this.anims.create({
                    key: animacao,
                    frames: this.anims.generateFrameNumbers(chave, { start: 0, end: 3 }),
                    frameRate: 8,
                    repeat: -1
                });
            }
        });

        if (this.regiaoAtual === 'capital_eldora') {
            let npcAtendente = this.add.sprite(42 * 32, 20 * 32, 'npc_atendente').setDepth(10);
            
            let nomeAtendente = this.criarPlaquinhaNome(npcAtendente.x, npcAtendente.y - 15, 'Lojista Flora');

            npcAtendente.setInteractive();
            npcAtendente.on('pointerover', () => { this.input.setDefaultCursor('pointer'); });
            npcAtendente.on('pointerout', () => { this.input.setDefaultCursor('default'); });

            npcAtendente.on('pointerdown', (pointer, localX, localY, event) => {
                event.stopPropagation(); 

                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, npcAtendente.x, npcAtendente.y);
                
                if (dist < 80) { 
                    if (typeof window.abrirLojaReino === 'function') {
                        window.abrirLojaReino();
                    } else {
                        window.avisoEldora("A Lojista Flora está arrumando o estoque! (Verifique o F12)");
                    }
                } else { 
                    let aviso = this.add.text(this.player.x, this.player.y - 50, "Preciso chegar mais perto da Flora...", {
                        fontSize: '12px', fontFamily: 'Arial', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
                    
                    this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 2000, onComplete: () => aviso.destroy() });
                }
            });
        }
        // ==========================================
        // ⚒️ FORJA DO THOREK (SÓ NA CAPITAL)
        // ==========================================
        if (this.regiaoAtual === 'capital_eldora') {
            const marcadorForja = pontoMarcadorCapital('forja', 0.5, 0.9, { x: 1374, y: 1858 });
            let forjaThorek = this.physics.add.sprite(marcadorForja.x, marcadorForja.y, 'item_forja').setDepth(20).setDisplaySize(64, 64);
            
            // Textinho flutuante em cima da forja
            this.add.text(forjaThorek.x, forjaThorek.y - 35, 'Forja', {
                fontSize: '12px', color: '#f30808', fontFamily: 'Cinzel, Arial', 
                stroke: '#000', strokeThickness: 4, fontStyle: 'bold'
            }).setOrigin(0.5).setDepth(30);

            forjaThorek.setInteractive({ useHandCursor: true });
            forjaThorek.on('pointerover', () => this.input.setDefaultCursor('pointer'));
            forjaThorek.on('pointerout', () => this.input.setDefaultCursor('default'));

            forjaThorek.on('pointerdown', (pointer, localX, localY, event) => {
                if (event) event.stopPropagation(); // Trava o personagem para não andar
                
                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, forjaThorek.x, forjaThorek.y);
                
                // Distância aumentada para 120 para compensar o tamanho da bigorna
                if (dist > 120) {
                    let aviso = this.add.text(this.player.x, this.player.y - 50, "Preciso me aproximar da Forja...", {
                        fontSize: '12px', fontFamily: 'Arial', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
                    this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 2000, onComplete: () => aviso.destroy() });
                } else {
                    // AQUI ESTÁ A CORREÇÃO! Chama a função do ficheiro forja.js
                    if (typeof window.abrirUIForja === 'function') {
                        window.abrirUIForja();
                    } else {
                        window.avisoEldora("Atenção: A interface não abriu! Verifique se adicionou o <script src='/static/js/forja.js'></script> no seu index.html");
                        console.error("Função window.abrirUIForja não encontrada.");
                    }
                }
            });
        }

        // ==========================================
        // 🔥 FORNALHA DE REFINO (SÓ NA CAPITAL)
        // ==========================================
        if (this.regiaoAtual === 'capital_eldora') {
            const marcadorRefino = pontoMarcadorCapital('refino', 0.5, 0.9, { x: 1792, y: 2112 });
            const fornalhaRefinoX = marcadorRefino.x;
            const fornalhaRefinoY = marcadorRefino.y;
            const haloRefino = this.add.circle(fornalhaRefinoX, fornalhaRefinoY, 24, 0xa10cf7, 0.2)
                .setDepth(19)
                .setBlendMode(Phaser.BlendModes.ADD);
            const fornalhaRefino = this.add.sprite(fornalhaRefinoX, fornalhaRefinoY, 'item_fornalha')
                .setDepth(20)
                .setDisplaySize(48, 48);
            
            // Pinta ela de um tom meio laranja/avermelhado para diferenciar da forja
            //fornalhaRefino.setTint(a10cf7); 
            
            // Textinho flutuante em cima da fornalha
            const placaRefino = this.add.text(fornalhaRefino.x, fornalhaRefino.y - 35, 'Refino', {
                fontSize: '12px', color: '#2f0cf7', fontFamily: 'Cinzel, Arial', 
                stroke: '#000', strokeThickness: 4, fontStyle: 'bold'
            }).setOrigin(0.5).setDepth(30);

            this.tweens.add({
                targets: fornalhaRefino,
                y: fornalhaRefinoY - 4,
                duration: 750,
                ease: 'Sine.InOut',
                yoyo: true,
                repeat: -1
            });
            this.tweens.add({
                targets: [haloRefino, placaRefino],
                y: '-=4',
                duration: 750,
                ease: 'Sine.InOut',
                yoyo: true,
                repeat: -1
            });
            this.tweens.add({
                targets: haloRefino,
                scale: 1.25,
                alpha: 0.42,
                duration: 900,
                ease: 'Sine.InOut',
                yoyo: true,
                repeat: -1
            });

            fornalhaRefino.setInteractive({ useHandCursor: true });
            fornalhaRefino.on('pointerover', () => this.input.setDefaultCursor('pointer'));
            fornalhaRefino.on('pointerout', () => this.input.setDefaultCursor('default'));

            fornalhaRefino.on('pointerdown', (pointer, localX, localY, event) => {
                if (event) event.stopPropagation(); 
                
                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, fornalhaRefino.x, fornalhaRefino.y);
                
                if (dist > 120) {
                    let aviso = this.add.text(this.player.x, this.player.y - 50, "Preciso me aproximar da Fornalha...", {
                        fontSize: '12px', fontFamily: 'Arial', color: '#ef44446e', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
                    this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 2000, onComplete: () => aviso.destroy() });
                } else {
                    // Chama a função mágica do seu refinaria.js!
                    if (typeof window.abrirUIRefinaria === 'function') {
                        window.abrirUIRefinaria();
                    } else {
                        window.avisoEldora("Atenção: A interface não abriu! Verifique se adicionou o <script src='/static/js/refinaria.js'></script> no seu index.html");
                    }
                }
            });
        }
        // ==========================================
        this.input.on('gameobjectdown', (pointer, gameObject, event) => {
            const taverna = document.getElementById('hub-social');
            if (taverna && getComputedStyle(taverna).display !== 'none') {
                if (event) event.stopPropagation();
                return;
            }
            
            // 🔥 TRAVA DE AÇÃO: Bloqueia clique em NPCs ou Monstros durante a coleta
            if (this.player && this.player.isGathering) {
                if (event) event.stopPropagation();
                return;
            }

            // 👇 NOVA LÓGICA: Se a imagem do objeto clicado começar com 'npc_', é um NPC interativo!
            if (gameObject.texture && gameObject.texture.key.startsWith('npc_')) {
    
                // 👇 COMENTE OU REMOVA ESTA LINHA! Ela está matando o clique do npc.
                // if (event) event.stopPropagation();
    
                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, gameObject.x, gameObject.y);
                
                if (dist < 80) {

                    // =====================================================
                    // 🔮 SELENE POSSUI FLUXO PRÓPRIO NO NPCsEngine
                    // =====================================================
                    if (
                        gameObject.texture &&
                        gameObject.texture.key === 'npc_selene'
                    ) {
                        return;
                    }

                    if (typeof window.motorMissoesNPC !== 'undefined') {
                        // Dicionário mágico: Liga a textura da imagem ao ID real do NPC
                        const npcMapeamento = {
                            'npc_selene':    { id: 'selene', nome: 'Arquimaga Selene' },
                            'npc_thorek':    { id: 'thorek', nome: 'Mestre Thorek' },
                            'npc_varek':     { id: 'varek', nome: 'Capitão Varek' },
                            'npc_sylas':     { id: 'sylas', nome: 'Guarda-Bosque Sylas' },
                            'npc_grom':      { id: 'grom', nome: 'Grom o Caçador' },
                            'npc_elara':     { id: 'elara', nome: 'Madame Elara' },
                            'npc_borin':     { id: 'borin', nome: 'Mestre Bórin' },
                            'npc_paracelso': { id: 'paracelso', nome: 'Alquimista Paracelso' }
                        };

                       if (dadosNPC) {

                            // =====================================================
                            // 🛡️ CAPITÃO VAREK
                            //
                            // O Varek já possui toda a sequência q1, q2 e q3
                            // controlada pelo NPCsEngine.
                            //
                            // Então NÃO chamamos o MotorDeMissoesNPC para ele,
                            // evitando duas falas no mesmo clique.
                            // =====================================================
                            if (dadosNPC.id === 'varek') {
                                return;
                            }

                            // Outros NPCs continuam usando o sistema novo normalmente.
                            let imgURL =
                                `https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/npcs/${gameObject.texture.key}_rosto.png`;

                            window.motorMissoesNPC.interagir(
                                dadosNPC.id,
                                dadosNPC.nome,
                                imgURL
                            );
                        }
                    }
                } else { 
                    let aviso = this.add.text(this.player.x, this.player.y - 50, "Preciso me aproximar mais...", {
                        fontSize: '12px', fontFamily: 'Arial', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
                    
                    this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 2000, onComplete: () => aviso.destroy() });
                }
            }
        });

        if (this.veioDeRespawn) {
            this.tocarAnimacaoRenascimento();
            this.veioDeRespawn = false; 
        }
        this.time.delayedCall(1500, () => {
            this.travadoNoPortal = false;
            console.log("🌍 Portais destravados e prontos para uso!");
        });
        // ==========================================
        // 🌿 SISTEMA DE RECURSOS (BRILHO PERMANENTE)
        // ==========================================
        this.recursosNoMapa = []; 

        const spawnRecurso = (idUnico, tipoRecurso, nomeExibicao, skinRecurso, tileX, tileY) => {
            let posX = tileX * 32;
            let posY = tileY * 32;
            
            let recurso = this.physics.add.sprite(posX, posY, skinRecurso).setDepth(13);
            // 👇 ADICIONE ESTAS 3 LINHAS PARA FORÇAR O TAMANHO DA PENA 👇
            if (skinRecurso === 'item_pena') {
                recurso.setDisplaySize(48, 48); // Esmaga a imagem gigante para caber num bloquinho de 32x32!
            }
            recurso.tipo = tipoRecurso;
            recurso.id = idUnico;
            recurso.estoque = 50; // Quantidade máxima
            
            // Texto mostrando quanto falta
            recurso.label = this.add.text(posX, posY - 30, `${nomeExibicao} (${recurso.estoque}/50)`, {
                fontSize: '11px', color: '#a7f3d0', fontFamily: 'Arial', stroke: '#000', strokeThickness: 3
            }).setOrigin(0.5).setDepth(30).setVisible(false);

            recurso.setInteractive({ useHandCursor: true });
            
            // ⭐ O CONTORNO BRILHANTE (AGORA FICA LIGADO PARA SEMPRE) ⭐

            // O mouse agora só muda o cursor (a mãozinha), não mexe mais no brilho
            recurso.on('pointerover', () => {
                this.input.setDefaultCursor('pointer'); 
            });
            
            recurso.on('pointerout', () => {
                this.input.setDefaultCursor('default'); 
            });
            
            // ⭐ AÇÃO DE CORTAR (COM PRÉ-VERIFICAÇÃO DE FERRAMENTA) ⭐
            recurso.on('pointerdown', async (pointer, localX, localY, event) => {
                if (event) event.stopPropagation();
                if (this.player.isGathering) return; 
                if (recurso.estoque <= 0) return; 
                
                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, recurso.x, recurso.y);
                if (dist > 60) {
                    // 1. Faz o personagem andar até o recurso clicado
                    this.target.set(recurso.x, recurso.y);
                    this.isMoving = true;
                    this.physics.moveToObject(this.player, this.target, 150);

                    // 2. Mostra um aviso mais amigável de que ele está a caminho
                    let aviso = this.add.text(this.player.x, this.player.y - 50, "Me aproximando...", {
                        fontSize: '12px', fontFamily: 'Arial', color: '#facc15', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
        
                    this.tweens.add({ targets: aviso, y: aviso.y - 20, alpha: 0, duration: 1500, onComplete: () => aviso.destroy() });
        
                    // 3. Retorna para impedir que a coleta inicie enquanto ele ainda está longe
                    return; 
                }

                // ===============================================
                // 🛑 TRAVA DE PROFISSÃO: Cada macaco no seu galho!
                // ===============================================
                const p = window.perfilDadosGlobais || {};

                function normalizarProfissaoColetaMapa(valor) {
                    return String(valor || "")
                        .trim()
                        .toLowerCase()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "");
                }

                function jogadorTemProfissaoColetaMapa(player, profExigida) {
                    profExigida = normalizarProfissaoColetaMapa(profExigida);

                    if (!profExigida) return true;

                    const encontradas = [];

                    const profAtual = player?.profession || {};

                    if (typeof profAtual === "string") {
                        encontradas.push(profAtual);
                    } else if (profAtual && typeof profAtual === "object") {
                        encontradas.push(profAtual.key);
                        encontradas.push(profAtual.type);

                        // Compatibilidade com formatos antigos:
                        // profession: {"colhedor": {"level": 1}}
                        Object.keys(profAtual).forEach(k => encontradas.push(k));
                    }

                    const learned = player?.learned_professions || {};

                    if (Array.isArray(learned)) {
                        learned.forEach(prof => {
                            if (typeof prof === "string") {
                                encontradas.push(prof);
                            } else if (prof && typeof prof === "object") {
                                encontradas.push(prof.key);
                                encontradas.push(prof.type);
                                encontradas.push(prof.profession);
                            }
                        });
                    } else if (learned && typeof learned === "object") {
                        Object.entries(learned).forEach(([key, value]) => {
                            encontradas.push(key);

                            if (typeof value === "string") {
                                encontradas.push(value);
                            } else if (value && typeof value === "object") {
                                encontradas.push(value.key);
                                encontradas.push(value.type);
                                encontradas.push(value.profession);
                            }
                        });
                    }

                    return encontradas.some(x => normalizarProfissaoColetaMapa(x) === profExigida);
                }

                const mapaProfissao = {
                    'madeira': 'lenhador',
                    'madeira_de_carvalho': 'lenhador',
                    'casca_rigida': 'lenhador',
                    'seiva_de_ent': 'lenhador',
                    'ambar_seiva': 'lenhador',
                    'madeira_rara': 'lenhador',
                    'madeira_mogno': 'lenhador',
                    'madeira_elfica': 'lenhador',
                    'tronco_antigo': 'lenhador',
                    'raiz_do_mundo': 'lenhador',
                    'pedra': 'minerador',
                    'ferro': 'minerador',
                    'minerio_de_ferro': 'minerador',
                    'minerio_de_cobre': 'minerador',
                    'minerio_de_estanho': 'minerador',
                    'minerio_de_prata': 'minerador',
                    'minerio_de_ouro': 'minerador',
                    'minerio_de_mithril': 'minerador',
                    'minerio_de_adamantio': 'minerador',
                    'carvao': 'minerador',
                    'gema_bruta': 'minerador',
                    'cristal_bruto': 'minerador',
                    'cristal_mana': 'minerador',
                    'nucleo_de_energia_instavel': 'minerador',
                    'pedra_vulcanica': 'minerador',
                    'obsidiana_ancestral': 'minerador',
                    'escoria_metalica': 'minerador',
                    'fragmento_de_magma': 'minerador',
                    'nucleo_igneo': 'minerador',
                    'linho': 'colhedor',
                    'linho_fino': 'colhedor',
                    'erva_cura': 'colhedor',
                    'cogumelo_azul': 'colhedor',
                    'raiz_sangrenta': 'colhedor',
                    'fibra_resistente': 'colhedor',
                    'fibra_sedosa': 'colhedor',
                    'flor_da_lua': 'colhedor',
                    'semente_encantada': 'colhedor',
                    'raiz_solar': 'colhedor',
                    'fruta_imortalidade': 'colhedor',
                    'pena': 'esfolador',
                    'pano_simples': 'esfolador',
                    'pena_grande': 'esfolador',
                    'asa_de_morcego': 'esfolador',
                    'couro_de_grifo': 'esfolador',
                    'garras_de_grifo': 'esfolador',
                    'couro_dragao': 'esfolador',
                    'pluma_celestial': 'esfolador',
                    'sangue': 'alquimista',
                    'poeira_magica': 'alquimista',
                    'agua_pura': 'alquimista',
                    'esporo_de_cogumelo': 'alquimista',
                    'lodo_toxico': 'alquimista',
                    'ectoplasma': 'alquimista',
                    'sangue_regenerativo': 'alquimista',
                    'essencia_sombra': 'alquimista',
                    'essencia_de_fogo': 'alquimista',
                    'cinzas_elementais': 'alquimista',
                    'luz_estelar': 'alquimista'
                };

                const profExigida = normalizarProfissaoColetaMapa(mapaProfissao[recurso.tipo]);

                let temProfissao = jogadorTemProfissaoColetaMapa(p, profExigida);

                if (profExigida && !temProfissao) {
                    let avisoProf = this.add.text(this.player.x, this.player.y - 50, `Requer: ${profExigida.toUpperCase()}`, {
                        fontSize: '12px', fontFamily: 'Arial', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                    }).setOrigin(0.5, 1).setDepth(100);
                    
                    this.tweens.add({ targets: avisoProf, y: avisoProf.y - 20, alpha: 0, duration: 2000, onComplete: () => avisoProf.destroy() });
                    return;
                }

                // 1. TRAVA INICIAL E VERIFICAÇÃO NO SERVIDOR
                this.player.isGathering = true;
                this.pararPersonagem(); 

                // ✨ LIGA O BRILHO DOURADO AQUI (Ao iniciar a tentativa) ✨
                try {
                    recurso.fxGlow = recurso.preFX.addGlow(0xfacc15, 4, 0, false); // 0xfacc15 = Dourado
                } catch(e) {
                    recurso.setTint(0xfacc15); // Fallback para PCs/Telemóveis mais fracos
                }

                const charId = localStorage.getItem("jogadorEldoraID");

                try {
                    // Pergunta rápida ao servidor: "Tenho a ferramenta?"
                    const res = await fetch('/api/personagem/coletar', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ user_id: charId, recurso_tipo: recurso.tipo, regiao: (({ mina_ferro_2: 'mina_ferro', mina_ferro_3: 'mina_ferro' })[this.regiaoAtual] || this.regiaoAtual), acao: 'verificar' })
                    });
                    
                    const data = await res.json();

                    // SE O SERVIDOR BARROU (NÃO TEM FERRAMENTA)
                    if (!data.success) {
                        this.player.isGathering = false; 
                        
                        // ❌ TIRA O BRILHO DOURADO SE DER ERRO ❌
                        if (recurso.fxGlow) { recurso.preFX.remove(recurso.fxGlow); recurso.fxGlow = null; }
                        recurso.clearTint();
                        
                        let avisoFerramenta = this.add.text(this.player.x, this.player.y - 50, data.error || "Não pode coletar!", {
                            fontSize: '12px', fontFamily: 'Arial', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 3
                        }).setOrigin(0.5, 1).setDepth(100);
                        
                        this.tweens.add({ targets: avisoFerramenta, y: avisoFerramenta.y - 20, alpha: 0, duration: 2000, onComplete: () => avisoFerramenta.destroy() });
                        return; 
                    }

                    // ===============================================
                    // SE CHEGOU AQUI, TEM A FERRAMENTA. COMEÇA O TRABALHO!
                    // ===============================================
                    
                    let tempoTrabalho = 120000; // Coloquei 5s pra teste rápido, mude para 60000 depois!
                    
                    // 🌟 1. CONTAINER DA UI 🌟
                    let uiContainer = this.add.container(this.player.x, this.player.y - 55).setDepth(200);

                    // Texto "Coletando..." centralizado e Amarelinho
                    let textoColeta = this.add.text(0, -16, "Coletando...", {
                        fontSize: '10px', fontFamily: 'Arial', color: '#facc15', stroke: '#000', strokeThickness: 3, fontStyle: 'bold'
                    }).setOrigin(0.5);

                    // 🌟 2. FUNDO DA BARRA (Cantos Arredondados) 🌟
                    let bgBar = this.add.graphics();
                    bgBar.fillStyle(0x0f172a, 0.8); // Fundo escuro azulado
                    bgBar.lineStyle(1.5, 0xca8a04, 1); // Borda Dourada
                    // Parâmetros: X, Y, Largura, Altura, Raio (Arredondamento)
                    bgBar.fillRoundedRect(-25, -4, 50, 8, 4); 
                    bgBar.strokeRoundedRect(-25, -4, 50, 8, 4);

                    // 🌟 3. BARRA DE PREENCHIMENTO 🌟
                    let fillBar = this.add.graphics();

                    // Adiciona tudo ao container
                    uiContainer.add([bgBar, fillBar, textoColeta]);

                    // Animações de esforço e pulsação
                    let pulsoTexto = this.tweens.add({ targets: textoColeta, alpha: 0.4, yoyo: true, duration: 600, repeat: -1 });
                    let animBatida = this.tweens.add({ targets: this.player, y: this.player.y - 3, angle: 5, yoyo: true, duration: 350, repeat: -1 });

                    // 🌟 4. A MÁGICA DE ENCHER A BARRA 🌟
                    // Criamos um objeto falso só para o Tween aumentar o valor de 0 até 46
                    let progresso = { valor: 0 };

                    this.tweens.add({
                        targets: progresso,
                        valor: 46, // Largura máxima interna (50 - margens)
                        duration: tempoTrabalho, 
                        onUpdate: () => {
                            // A cada milissegundo, a barra é redesenhada maior!
                            fillBar.clear();
                            if (progresso.valor > 0) {
                                fillBar.fillStyle(0xfacc15, 1); // 👈 Amarelo Eldora
                                fillBar.fillRoundedRect(-23, -2, progresso.valor, 4, 2); 
                            }
                        },
                        onComplete: async () => {
                            // ❌ TIRA O BRILHO DOURADO QUANDO TERMINA A COLETA ❌
                            if (recurso.fxGlow) { recurso.preFX.remove(recurso.fxGlow); recurso.fxGlow = null; }
                            recurso.clearTint();

                            animBatida.stop();
                            this.player.y = this.player.y; 
                            this.player.angle = 0; 
                            
                            pulsoTexto.stop();
                            uiContainer.destroy(); 
                            
                            const coletaConfirmada = await this.coletarRecursoAPI(recurso);
                            this.player.isGathering = false;
                            if (!coletaConfirmada) return;

                            recurso.estoque -= 1;
                            recurso.label.setText(`${nomeExibicao} (${recurso.estoque}/50)`);

                            if (recurso.estoque <= 0) {
                                recurso.setVisible(false);
                                recurso.label.setVisible(false);
                                recurso.disableInteractive();
                                
                                setTimeout(() => {
                                    recurso.estoque = 50;
                                    recurso.label.setText(`${nomeExibicao} (${recurso.estoque}/50)`);
                                    recurso.setVisible(true);
                                    recurso.setInteractive();
                                }, 3600000); 
                            }
                        }
                    });

                } catch (e) {
                    this.player.isGathering = false; 
                    // ❌ TIRA O BRILHO DOURADO SE A REDE CAIR ❌
                    if (recurso.fxGlow) { recurso.preFX.remove(recurso.fxGlow); recurso.fxGlow = null; }
                    recurso.clearTint();
                    console.error("Erro ao verificar coleta:", e);
                }
            });
        }
        // 👇 DISTRIBUIÇÃO LÓGICA PELAS REGIÕES 👇
        // Substitua os números (X, Y) pelas coordenadas reais do seu Tiled!
        if (this.regiaoAtual === 'pradaria_inicial') {
            // A Pradaria é área de início, sem nós de coleta.
        }
        else if (this.regiaoAtual === 'floresta_sombria') {
            // Madeira fica na região florestal; minério e sangue foram para suas regiões próprias.
            spawnRecurso('arvore_2', 'madeira', '🌳 Carvalho Ancestral', 'item_arvore', 20, 18);
            spawnRecurso('arvore_3', 'madeira', '🌳 Carvalho Ancestral', 'item_arvore', 28, 25);
        }
        else if (this.regiaoAtual === 'pedreira_granito') {
            // Pedra fica na pedreira; ferro e sangue foram para Mina e Pântano.
            spawnRecurso('pedra_2', 'pedra', '🪨 Rocha', 'item_pedra', 46, 14);
        }
        else if (this.regiaoAtual === 'mina_ferro') {
            // Veios de ferro ao lado da entrada da galeria e na borda da cratera.
            spawnRecurso('ferro_1', 'minerio_de_ferro', '⛏️ Veio de Ferro', 'item_ferro', 47, 49);
            spawnRecurso('ferro_2', 'minerio_de_ferro', '⛏️ Veio de Ferro', 'item_ferro', 44, 19);
        }
        else if (this.regiaoAtual === 'mina_ferro_2') {
            // Veios nos poços de minério das Galerias Fundas.
            spawnRecurso('ferro_g1', 'minerio_de_ferro', '⛏️ Veio de Ferro', 'item_ferro', 48, 40);
            spawnRecurso('ferro_g2', 'minerio_de_ferro', '⛏️ Veio de Ferro', 'item_ferro', 52, 40);
        }
        else if (this.regiaoAtual === 'campos_linho') {
            // Os quatro nós ficam sobre os canteiros desenhados no TMJ dos Campos de Linho.
            spawnRecurso('linho_canteiro_1', 'linho', '🌾 Linho', 'item_linho', 12, 4);
            spawnRecurso('linho_canteiro_2', 'linho', '🌾 Linho', 'item_linho', 48, 4);
            spawnRecurso('linho_canteiro_3', 'linho', '🌾 Linho', 'item_linho', 44, 40);
            spawnRecurso('linho_canteiro_4', 'linho', '🌾 Linho', 'item_linho', 10, 45);
        }
        // Nota: capital_eldora não tem recursos para manter a cidade limpa.

        /// ==========================================
        // 📡 FUNÇÃO DE COMUNICAÇÃO COM O BACKEND (CORRIGIDA)
        // ==========================================
        this.coletarRecursoAPI = async (recurso) => {
            const charId = localStorage.getItem("jogadorEldoraID");

            try {
                const res = await fetch('/api/personagem/coletar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        user_id: charId,
                        recurso_tipo: recurso.tipo,
                        recurso_id: recurso.id,
                        // Os andares da Mina usam a tabela de coleta da Mina de Ferro.
                        regiao: (({ mina_ferro_2: 'mina_ferro', mina_ferro_3: 'mina_ferro' })[this.regiaoAtual] || this.regiaoAtual),
                        acao: 'coletar'
                    })
                });
                
                const data = await res.json();
                
                if (data.success) {
                    const recompensas = Array.isArray(data.recompensas) && data.recompensas.length
                        ? data.recompensas
                        : [{ quantidade: data.quantidade, item_nome: data.item_nome }];
                    const textoRecompensas = recompensas
                        .map(item => `+${item.quantidade} ${item.item_nome}`)
                        .join('\n');
                    let floatText = this.add.text(recurso.x, recurso.y - 40, textoRecompensas, {
                        fontSize: '14px', color: '#2ecc71', stroke: '#000', strokeThickness: 4, fontStyle: 'bold'
                    }).setOrigin(0.5).setDepth(100);
                    
                    this.tweens.add({ targets: floatText, y: floatText.y - 40, alpha: 0, duration: 2000, onComplete: () => floatText.destroy() });
                    
                    if (typeof window.AudioManager !== 'undefined') window.AudioManager.tocarSFX('som_coleta');

                    if (typeof window.carregarMeuPerfil === 'function') window.carregarMeuPerfil();
                    
                    // 🔥 APAGAMOS AQUI O CÓDIGO VELHO QUE FAZIA A ÁRVORE SUMIR!
                    // Agora a árvore só vai sumir quando o recurso.estoque chegar a 0 lá no spawnRecurso!
                    return true;

                } else {
                    if (window.alertaEldora) window.alertaEldora("Falha na Coleta", data.error, "erro");
                    return false;
                }
            } catch (e) {
                console.error(e);
                if (window.alertaEldora) window.alertaEldora("Falha na Coleta", "Não foi possível confirmar a recompensa. Tente novamente.", "erro");
                return false;
            }
        };
    }

        instalarProtecaoTecladoInputs() {
        if (window.__eldoraProtecaoTecladoInputsInstalada) return;
        window.__eldoraProtecaoTecladoInputsInstalada = true;

        const ehCampoTexto = (el) => {
            if (!el) return false;

            const tag = String(el.tagName || "").toUpperCase();

            return (
                tag === "INPUT" ||
                tag === "TEXTAREA" ||
                tag === "SELECT" ||
                el.isContentEditable
            );
        };

        const campoEstaVisivel = (el) => {
            if (!el) return false;

            const style = getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden") return false;

            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        };

        const pausarTecladoMapa = () => {
            try {
                const cenaMapa = window.jogoEldora?.scene?.getScene("MapaScene");
                if (cenaMapa && cenaMapa.input && cenaMapa.input.keyboard) {
                    cenaMapa.input.keyboard.enabled = false;
                }
            } catch (e) {}
        };

        const liberarTecladoMapa = () => {
            if (window.__mercadoAberto || window.BruxaPocoes?.aberta || window.__guildaAberta || window.combateAbertoBloqueandoMapa || window.__eldoraDialogAberto || window.__oficinaRunasAberta) return;
            try {
                const ativo = document.activeElement;

                // Se ainda está digitando em campo visível, mantém o teclado do mapa pausado.
                if (ehCampoTexto(ativo) && campoEstaVisivel(ativo)) {
                    return;
                }

                const cenaMapa = window.jogoEldora?.scene?.getScene("MapaScene");
                if (cenaMapa && cenaMapa.input && cenaMapa.input.keyboard) {
                    cenaMapa.input.keyboard.enabled = true;
                }
            } catch (e) {}
        };

        document.addEventListener("focusin", (evt) => {
            if (ehCampoTexto(evt.target)) {
                pausarTecladoMapa();
            }
        }, true);

        document.addEventListener("focusout", () => {
            setTimeout(liberarTecladoMapa, 80);
        }, true);

        document.addEventListener("keydown", (evt) => {
            const alvo = evt.target;

            if (!ehCampoTexto(alvo)) return;

            // Enter continua enviando mensagem normalmente.
            if (evt.key === "Enter") {
                if (alvo.id === "input-balao-mapa") {
                    evt.preventDefault();
                    if (typeof window.enviarBalaoMapa === "function") {
                        window.enviarBalaoMapa();
                    }
                }

                if (alvo.id === "input-chat") {
                    evt.preventDefault();
                    if (typeof window.enviarMensagemChat === "function") {
                        window.enviarMensagemChat();
                    }
                }
            }
        }, true);

        // Se uma janela fechar e deixar input escondido ainda focado,
        // isso tira o foco e devolve o WASD ao mapa.
        setInterval(() => {
            const ativo = document.activeElement;

            if (ehCampoTexto(ativo) && !campoEstaVisivel(ativo)) {
                ativo.blur();
                liberarTecladoMapa();
            }
        }, 300);
    }
    
    criarSombraDeContatoPersonagem() {
        if (!this.player?.active || this.sombraPersonagem?.active) return;

        const larguraVisual = Number(this.player.displayWidth) || 48;
        const alturaVisual = Number(this.player.displayHeight) || 48;
        const origemY = Number.isFinite(this.player.originY) ? this.player.originY : 0.5;
        const basePes = Number.isFinite(this.player.body?.bottom)
            ? this.player.body.bottom
            : this.player.y + alturaVisual * (1 - origemY);
        this.sombraPersonagem = this.add.ellipse(
            this.player.x,
            basePes + 1,
            Math.max(28, larguraVisual * 0.84),
            Math.max(5, alturaVisual * 0.11),
            0x151a12,
            0.22
        ).setDepth(this.player.depth - 0.01);
    }

    atualizarSombraDeContatoPersonagem() {
        if (!this.player?.active || !this.sombraPersonagem?.active) return;

        const alturaVisual = Number(this.player.displayHeight) || 48;
        const origemY = Number.isFinite(this.player.originY) ? this.player.originY : 0.5;
        const basePes = Number.isFinite(this.player.body?.bottom)
            ? this.player.body.bottom
            : this.player.y + alturaVisual * (1 - origemY);
        const xSombra = this.player.x;
        const ySombra = basePes + 1;
        if (this.sombraPersonagem.x !== xSombra || this.sombraPersonagem.y !== ySombra) {
            this.sombraPersonagem.setPosition(xSombra, ySombra);
        }

        const profundidadeSombra = this.player.depth - 0.01;
        if (this.sombraPersonagem.depth !== profundidadeSombra) {
            this.sombraPersonagem.setDepth(profundidadeSombra);
        }
    }

    calcularProfundidadeAtor(ator) {
        if (!ator) return 12;

        const xAtor = Number(ator.x || 0);
        const yAtor = Number(ator.y || 0);
        const origemY = Number.isFinite(ator.originY) ? ator.originY : 0.5;
        const alturaVisual = Number(ator.displayHeight) || 0;
        const profundidadeAnterior = this.cacheProfundidadeAtores?.get(ator);
        if (
            profundidadeAnterior &&
            profundidadeAnterior.x === xAtor &&
            profundidadeAnterior.y === yAtor &&
            profundidadeAnterior.origemY === origemY &&
            profundidadeAnterior.alturaVisual === alturaVisual
        ) {
            return profundidadeAnterior.depth;
        }

        const alturaMundo = this.alturaMundoProfundidade || Math.max(
            Number(this.physics?.world?.bounds?.height) || 0,
            Number(this.cameras?.main?.getBounds?.().height) || 0,
            1
        );
        const basePes = yAtor + alturaVisual * (1 - origemY);
        const posicaoNormalizada = Phaser.Math.Clamp(basePes / alturaMundo, 0, 1);
        const coluna = Math.floor(xAtor / this.tamanhoCelulaZonaAcima);
        const linha = Math.floor(basePes / this.tamanhoCelulaZonaAcima);
        const dentroDoIndice = coluna >= 0 && coluna < this.colunasIndiceZonaAcima && linha >= 0;
        const zonasCandidatas = dentroDoIndice
            ? (this.indiceZonasAcimaJogador.get(
                linha * this.colunasIndiceZonaAcima + coluna
            ) || [])
            : [];

        const estaAtrasDaCamada = zonasCandidatas.some(zona =>
            Phaser.Geom.Rectangle.Contains(zona, xAtor, basePes)
        );
        const profundidade = estaAtrasDaCamada
            ? 9 + posicaoNormalizada * 0.9
            : 12 + posicaoNormalizada * 6;

        this.cacheProfundidadeAtores?.set(ator, {
            x: xAtor,
            y: yAtor,
            origemY,
            alturaVisual,
            depth: profundidade
        });
        return profundidade;
    }

    calcularProfundidadeMob(mob) {
        return this.calcularProfundidadeAtor(mob);
    }

    atualizarProfundidadeAtores() {
        const atualizar = ator => {
            if (!ator?.active) return;
            const profundidade = this.calcularProfundidadeAtor(ator);
            if (ator.depth !== profundidade) {
                ator.setDepth(profundidade);
            }
        };

        atualizar(this.player);

        const mobs = this.motorCacada?.mobsNoMapa?.getChildren?.() || [];
        mobs.forEach(mob => {
            if (mob?.active) {
                const profundidade = this.calcularProfundidadeMob(mob);
                if (mob.depth !== profundidade) {
                    mob.setDepth(profundidade);
                }
            }
            if (mob?.corruptionAura?.active) {
                const profundidadeAura = mob.depth - 0.01;
                if (mob.corruptionAura.depth !== profundidadeAura) {
                    mob.corruptionAura.setDepth(profundidadeAura);
                }
            }
        });

        const outros = this.outrosJogadores?.getChildren?.() || [];
        outros.forEach(outro => {
            atualizar(outro);
            if (outro.lapideAtiva?.active) atualizar(outro.lapideAtiva);
        });
    }

    registrarCarregamentoMobInicial(promessa) {
        if (!this.mobsMapaInicialPronto && promessa && typeof promessa.then === 'function') {
            this.carregamentosMobsIniciais.push(promessa);
        }
    }

    concluirCarregamentoMobsMapa(total, falhas = 0) {
        if (this.mobsMapaInicialPronto) return;

        if (falhas > 0) {
            if (typeof window.atualizarCarregamento === 'function') {
                window.atualizarCarregamento(
                    99,
                    `Falha ao baixar ${falhas} imagem(ns) de mob. Atualize a página para tentar novamente.`
                );
            }
            return;
        }

        this.mobsMapaInicialPronto = true;
        this.carregamentosMobsIniciais = [];

        if (typeof window.atualizarCarregamento === 'function') {
            window.atualizarCarregamento(99, `Criaturas do mapa prontas: ${total}.`);
        }

        this.tentarFinalizarCarregamentoMapa();
    }

    tentarFinalizarCarregamentoMapa() {
        if (
            this.carregamentoMapaFinalizado ||
            !this.graficosProntos ||
            !this.mobsMapaInicialPronto
        ) return;

        this.carregamentoMapaFinalizado = true;
        if (typeof window.finalizarCarregamento === 'function') {
            window.finalizarCarregamento();
        }
    }

    update(time, delta) {

        // ==========================================
        // 🖼️ PRIMEIRO FRAME DO NOVO MAPA
        // ==========================================
        // Isso PRECISA acontecer antes das travas
        // de interface. Caso contrário, qualquer
        // modal aberto pode prender a tela de loading.
        // ==========================================

        if (!this.graficosProntos) {

            this.graficosProntos = true;

            this.tentarFinalizarCarregamentoMapa();

            this.cameras.main.fadeIn(
                800,
                0,
                0,
                0
            );

        }


        // ==========================================
        // 🛑 INTERFACES QUE BLOQUEIAM O MAPA
        // ==========================================

        if (
            window.BruxaPocoes?.aberta
            ||
            window.__mercadoAberto
            ||
            window.__guildaAberta
            ||
            window.combateAbertoBloqueandoMapa
            ||
            window.__eldoraDialogAberto
            ||
            window.__oficinaRunasAberta
            ||
            window.__coliseuPvPAb
        ) {

            this.cancelarAnimacaoParadaEspecial();
            this.inicioParadoEspecial = null;
            this.isMoving = false;

            this.player?.body?.stop();
            this.motorCacada?.cancelarAlvoManual?.();

            return;
        }

        // Atualiza a sombra em cada quadro e ordena atores a 25 Hz.
        this.atualizarSombraDeContatoPersonagem();
        if (time - this.ultimaAtualizacaoProfundidade >= 40) {
            this.ultimaAtualizacaoProfundidade = time;
            this.atualizarProfundidadeAtores();
        }

        if (this.playerNameText) {
            this.playerNameText.setPosition(Math.floor(this.player.x), Math.floor(this.player.y - 37));
        }
    
        if (this.interativo && (this.regiaoAtual !== 'capital_eldora' ||
            time >= (this.proximaVerificacaoInterativa || 0))) {
            this.proximaVerificacaoInterativa = time + 100;
            this.interativo.verificarProximidade(this.player);
        }

        // 🤖 AUTO CAÇADA
        // Verifica se o personagem já chegou perto do mob escolhido.
        if (this.motorCacada && typeof this.motorCacada.verificarAutoCacada === "function") {
            this.motorCacada.verificarAutoCacada();
        }
        if (this.motorCacada && typeof this.motorCacada.verificarAlvoManual === "function") {
            this.motorCacada.verificarAlvoManual();
        }

        // 🛑 TRAVA DE SEGURANÇA (Não apague isso, impede o boneco de andar morto)
        if (this.isDead || this.travadoNoPortal) return;

        // Abre o Mercado assim que o personagem alcança a área caminhável diante da porta.
        if (this.mercadoRealPendente) {
            const { x, y, raio } = this.mercadoRealPendente;
            const distanciaMercado = Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y);
            if (distanciaMercado <= raio) {
                this.mercadoRealPendente = null;
                this.pararPersonagem();
                this.abrirMercadoReal();
                return;
            }
        }

        // ====================================================
        // 🎮 NOVA FÍSICA DE MOVIMENTO (JOYSTICK + TECLADO)
        // ====================================================
        let moveX = 0;
        let moveY = 0;

        // Se o jogador estiver digitando no chat/input,
        // WASD e setas não movem o personagem.
        const elementoAtivo = document.activeElement;
        const digitandoTexto =
            elementoAtivo &&
            (
                elementoAtivo.tagName === "INPUT" ||
                elementoAtivo.tagName === "TEXTAREA" ||
                elementoAtivo.tagName === "SELECT" ||
                elementoAtivo.isContentEditable
            );

        if (!digitandoTexto) {
            if (this.cursores.left.isDown || this.teclasWASD.A.isDown) moveX = -1;
            else if (this.cursores.right.isDown || this.teclasWASD.D.isDown) moveX = 1;

            if (this.cursores.up.isDown || this.teclasWASD.W.isDown) moveY = -1;
            else if (this.cursores.down.isDown || this.teclasWASD.S.isDown) moveY = 1;
        }

        // Novo analógico real: movimento livre em qualquer direção.
        const joyVector = window.joyVector || null;
        const usandoAnalogico = Boolean(joyVector?.active);

        if (usandoAnalogico) {
            moveX = joyVector.x;
            moveY = joyVector.y;
        }

        if (moveX !== 0 || moveY !== 0) {
            this.mercadoRealPendente = null;
            this.cancelarAnimacaoParadaEspecial();
            this.inicioParadoEspecial = null;

            // Movimento manual por teclado/analógico cancela a aproximação ao mob.
            this.motorCacada?.cancelarAlvoManual?.();

            // 🤖 AUTO CAÇADA
            // Movimento manual por teclado/joystick cancela a Auto Caçada.
            if (
                this.motorCacada &&
                this.motorCacada.autoCacadaAtiva &&
                typeof this.motorCacada.pararAutoCacada === "function"
            ) {
                this.motorCacada.pararAutoCacada("movimento manual", false);
            }

            // Cancelar clique se usar o controle
            this.isMoving = false; 
            this.target.copy(this.player);
            
            const velocidadeBase = usandoAnalogico ? 120 : 150;
            const magnitudeMovimento = Math.sqrt((moveX * moveX) + (moveY * moveY));
            let intensidadeAnalogico = 1;

            if (usandoAnalogico) {
                if (magnitudeMovimento > 0) {
                    moveX /= magnitudeMovimento;
                    moveY /= magnitudeMovimento;
                }

                // Resposta progressiva: movimentos pequenos do dedo são suaves.
                // Analógico limitado a 120 px/s; teclado permanece em 150 px/s.
                const zonaMorta = 0.08;
                const intensidadeNormalizada = Phaser.Math.Clamp(
                    (Number(joyVector.intensity || 0) - zonaMorta) / (1 - zonaMorta),
                    0,
                    1
                );
                intensidadeAnalogico = Math.pow(intensidadeNormalizada, 1.5);
            } else if (magnitudeMovimento > 1) {
                moveX /= magnitudeMovimento;
                moveY /= magnitudeMovimento;
            }
            
            this.player.setVelocity(
                moveX * velocidadeBase * intensidadeAnalogico,
                moveY * velocidadeBase * intensidadeAnalogico
            );
            
            // Animações enquanto anda no analógico/teclado
            try {
                this.aplicarAnimacaoMovimento(
                    this.player,
                    this.skinBaseAtual || this.skinAtiva,
                    this.player.body.velocity.x,
                    this.player.body.velocity.y
                );
            } catch(e) {}
            
        } else {
            // ====================================================
            // 🖱️ MANTÉM SEU SISTEMA DE CLIQUE ORIGINAL AQUI
            // ====================================================
            if (this.isMoving) {
                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.target.x, this.target.y);

                const vxReal = this.player.body.velocity.x;
                const vyReal = this.player.body.velocity.y;
                const deltaSeguro = Number.isFinite(delta) && delta > 0
                    ? Math.min(delta, 250)
                    : 16.67;
                const toleranciaChegada = Math.max(
                    6,
                    Math.min(40, Math.hypot(vxReal, vyReal) * deltaSeguro / 1000 + 2)
                );

                // Em quadros lentos o personagem pode cruzar o alvo entre duas
                // atualizações. A tolerância acompanha a distância percorrida
                // naquele quadro e evita inverter a direção perto do destino.
                if (dist <= toleranciaChegada) {
                    this.pararPersonagem();
                } else if (Math.abs(vxReal) < 5 && Math.abs(vyReal) < 5) {
                    this.pararPersonagem();
                } else {
                    this.physics.moveToObject(this.player, this.target, 150);

                    const vxNovo = this.player.body.velocity.x;
                    const vyNovo = this.player.body.velocity.y;

                    try {
                        this.cancelarAnimacaoParadaEspecial();
                        this.inicioParadoEspecial = null;
                        this.aplicarAnimacaoMovimento(
                            this.player,
                            this.skinBaseAtual || this.skinAtiva,
                            vxNovo,
                            vyNovo
                        );
                    } catch(e) {}
                }
            } else {
                this.player.setVelocity(0, 0);
                if (!this.atualizarAnimacaoParadaEspecial(time)) {
                    try {
                        this.aplicarAnimacaoRepouso(
                            this.player,
                            this.skinBaseAtual || this.skinAtiva,
                            this.direcaoParadaEspecial
                        );
                    } catch(e) {}
                }
            }
        }

        this.verificarTransicoes();
    }

    // ========================================================
    // 🚪 EXECUTAR TRANSIÇÃO DE MAPA
    // ========================================================

    executarTransicaoMapa(
        destino,
        nasceX,
        nasceY
    ) {

        console.log(
            `Viajando de ${this.regiaoAtual} para ${destino} ` +
            `(Spawn: X=${nasceX}, Y=${nasceY})`
        );


        const telaLoad =
            document.getElementById(
                'tela-carregamento'
            );


        if (
            telaLoad
        ) {

            telaLoad.style.display =
                'flex';

            telaLoad.style.opacity =
                '1';


            if (
                typeof window.atualizarCarregamento
                ===
                'function'
            ) {

                window.atualizarCarregamento(
                    50,
                    "Viajando para "
                    + destino
                    + "..."
                );

            }

        }


        // Trava absoluta para impedir loops.
        this.travadoNoPortal =
            true;

        this.isMoving =
            false;


        if (
            this.player?.body
        ) {
            this.player.body.stop();
        }


        const spawnX =
            Number(nasceX) * 32;

        const spawnY =
            Number(nasceY) * 32;


        // Salva o destino correto antes de recriar o mapa.
        localStorage.setItem(
            "eldora_lastRegiao",
            destino
        );

        localStorage.setItem(
            "eldora_lastX",
            String(spawnX)
        );

        localStorage.setItem(
            "eldora_lastY",
            String(spawnY)
        );


        // Fecha qualquer estado visual da saída.
        window.__eldoraDungeonExitAberto =
            false;


        // Garante teclado liberado antes da troca.
        if (
            this.input?.keyboard
        ) {

            this.input.keyboard.enabled =
                true;

        }


        // ================================================
        // 🗺️ TROCA DE MAPA
        // ================================================
        // Reinicia somente a Scene atual.
        // Não destrói o Phaser.Game inteiro.
        // ================================================

        this.scene.restart({

            regiao:
                String(destino),

            skin:
                this.skinAtiva,

            spawnX:
                spawnX,

            spawnY:
                spawnY

        });

    }

    // ========================================================
    // 🗝️ CONFIRMAÇÃO PARA ENTRAR NA DUNGEON
    // ========================================================

    abrirConfirmacaoEntradaDungeon({
        nomeDungeon,
        dungeonId,
        chaveQtd = 1,
        aoAutorizar,
        aoCancelar
    }) {

        const antigo =
            document.getElementById(
                'eldora-dungeon-entry-overlay'
            );


        if (
            antigo
        ) {
            antigo.remove();
        }


        const overlay =
            document.createElement(
                'div'
            );


        overlay.id =
            'eldora-dungeon-entry-overlay';


        overlay.style.cssText = `
            position: fixed;
            inset: 0;
            z-index: 100000;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            box-sizing: border-box;
            background: rgba(5, 10, 18, 0.78);
            backdrop-filter: blur(4px);
        `;


        const caixa =
            document.createElement(
                'div'
            );


        caixa.style.cssText = `
            width: min(360px, 92vw);
            box-sizing: border-box;
            padding: 24px 18px 18px;
            border: 1px solid #c9a74f;
            border-radius: 18px;
            background:
                linear-gradient(
                    180deg,
                    #1f2b3d 0%,
                    #111923 100%
                );
            box-shadow:
                0 18px 45px rgba(0, 0, 0, 0.55),
                inset 0 0 0 1px rgba(255, 220, 120, 0.05);
            text-align: center;
            font-family: Arial, sans-serif;
        `;


        const icone =
            document.createElement(
                'div'
            );


        icone.textContent =
            '🗝️';


        icone.style.cssText = `
            width: 56px;
            height: 56px;
            margin: 0 auto 16px;
            display: flex;
            align-items: center;
            justify-content: center;
            border: 1px solid rgba(224, 188, 92, 0.45);
            border-radius: 16px;
            background: rgba(224, 188, 92, 0.08);
            font-size: 27px;
        `;


        const titulo =
            document.createElement(
                'div'
            );


        titulo.textContent =
            String(
                nomeDungeon
                || 'Masmorra'
            ).toUpperCase();


        titulo.style.cssText = `
            margin-bottom: 12px;
            color: #f2d99b;
            font-family: Cinzel, Georgia, serif;
            font-size: 20px;
            font-weight: 800;
            letter-spacing: 0.6px;
        `;


        const mensagem =
            document.createElement(
                'div'
            );


        mensagem.innerHTML =
            `
                Deseja entrar em
                <strong>${nomeDungeon || 'esta masmorra'}</strong>?
                <br><br>
                🗝️ Será consumida
                <strong>${Number(chaveQtd) || 1}
                Chave de Masmorra</strong>.
            `;


        mensagem.style.cssText = `
            margin: 0 auto 22px;
            color: #cbd5e1;
            font-size: 14px;
            line-height: 1.55;
        `;


        const btnEntrar =
            document.createElement(
                'button'
            );


        btnEntrar.type =
            'button';


        btnEntrar.textContent =
            '⚔️ Entrar';


        btnEntrar.style.cssText = `
            width: 100%;
            min-height: 46px;
            margin-bottom: 10px;
            border: 1px solid #e0b958;
            border-radius: 12px;
            background:
                linear-gradient(
                    180deg,
                    #f2cf75 0%,
                    #d7a93f 100%
                );
            color: #17120a;
            font-size: 14px;
            font-weight: 800;
            cursor: pointer;
        `;


        const btnFicar =
            document.createElement(
                'button'
            );


        btnFicar.type =
            'button';


        btnFicar.textContent =
            'Permanecer';


        btnFicar.style.cssText = `
            width: 100%;
            min-height: 43px;
            border: 1px solid #46556a;
            border-radius: 12px;
            background: #243145;
            color: #e2e8f0;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
        `;


        caixa.appendChild(
            icone
        );

        caixa.appendChild(
            titulo
        );

        caixa.appendChild(
            mensagem
        );

        caixa.appendChild(
            btnEntrar
        );

        caixa.appendChild(
            btnFicar
        );

        overlay.appendChild(
            caixa
        );

        document.body.appendChild(
            overlay
        );


        // ================================================
        // 🔒 BLOQUEIA MOVIMENTO
        // ================================================

        if (
            this.input?.keyboard
        ) {

            this.input.keyboard.enabled =
                false;

        }


        let processando =
            false;


        const fechar =
            autorizado => {

                if (
                    overlay.isConnected
                ) {
                    overlay.remove();
                }


                if (
                    this.input?.keyboard
                ) {

                    this.input.keyboard.enabled =
                        true;

                }


                if (
                    autorizado
                ) {

                    if (
                        typeof aoAutorizar
                        ===
                        'function'
                    ) {
                        aoAutorizar();
                    }

                }

                else {

                    if (
                        typeof aoCancelar
                        ===
                        'function'
                    ) {
                        aoCancelar();
                    }

                }

            };


        // ================================================
        // ⚔️ CONFIRMAR ENTRADA
        // ================================================

        btnEntrar.addEventListener(
            'click',
            async () => {

                // Proteção contra clique duplo.
                if (
                    processando
                ) {
                    return;
                }


                processando =
                    true;


                btnEntrar.disabled =
                    true;

                btnFicar.disabled =
                    true;


                btnEntrar.textContent =
                    '🗝️ Abrindo passagem...';


                try {

                    const userId =
                        localStorage.getItem(
                            'jogadorEldoraID'
                        );


                    if (
                        !userId
                    ) {

                        throw new Error(
                            'Jogador não identificado.'
                        );

                    }


                    const response =
                        await fetch(
                            '/api/dungeon/entrada',
                            {
                                method:
                                    'POST',

                                headers: {
                                    'Content-Type':
                                        'application/json'
                                },

                                body:
                                    JSON.stringify({
                                        user_id:
                                            userId,

                                        dungeon_id:
                                            dungeonId
                                    })
                            }
                        );


                    let data = {};

                    try {

                        data =
                            await response.json();

                    }
                    catch (
                        parseError
                    ) {

                        throw new Error(
                            'Resposta inválida do servidor.'
                        );

                    }


                    if (
                        !response.ok
                        ||
                        !data.autorizado
                    ) {

                        const erro =
                            data.mensagem
                            ||
                            data.error
                            ||
                            'Entrada não autorizada.';


                        if (
                            window.alertaEldora
                        ) {

                            window.alertaEldora(
                                'Entrada bloqueada',
                                erro,
                                'aviso'
                            );

                        }

                        else {

                            alert(
                                erro
                            );

                        }


                        fechar(
                            false
                        );

                        return;
                    }


                    // ========================================
                    // ✅ CHAVE JÁ FOI CONSUMIDA NO SERVIDOR
                    // ========================================

                    fechar(
                        true
                    );

                }

                catch (
                    erro
                ) {

                    console.error(
                        'Erro ao entrar na dungeon:',
                        erro
                    );


                    const mensagemErro =
                        erro?.message
                        ||
                        'Não foi possível entrar na masmorra.';


                    if (
                        window.alertaEldora
                    ) {

                        window.alertaEldora(
                            'Entrada da Masmorra',
                            mensagemErro,
                            'erro'
                        );

                    }

                    else {

                        alert(
                            mensagemErro
                        );

                    }


                    fechar(
                        false
                    );

                }

            }
        );


        // ================================================
        // 🚶 PERMANECER
        // ================================================

        btnFicar.addEventListener(
            'click',
            () => {

                if (
                    processando
                ) {
                    return;
                }


                fechar(
                    false
                );

            }
        );

    }

    // ========================================================
    // 🏰 CONFIRMAÇÃO PARA SAIR DA DUNGEON
    // ========================================================

    abrirConfirmacaoSaidaDungeon({
        nomeDungeon,
        aoConfirmar,
        aoCancelar
    }) {

        const antigo =
            document.getElementById(
                'eldora-dungeon-exit-overlay'
            );


        if (
            antigo
        ) {
            antigo.remove();
        }


        const overlay =
            document.createElement(
                'div'
            );


        overlay.id =
            'eldora-dungeon-exit-overlay';


        overlay.style.cssText = `
            position: fixed;
            inset: 0;
            z-index: 100000;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            box-sizing: border-box;
            background: rgba(5, 10, 18, 0.78);
            backdrop-filter: blur(4px);
        `;


        const caixa =
            document.createElement(
                'div'
            );


        caixa.style.cssText = `
            width: min(360px, 92vw);
            box-sizing: border-box;
            padding: 24px 18px 18px;
            border: 1px solid #c9a74f;
            border-radius: 18px;
            background:
                linear-gradient(
                    180deg,
                    #1f2b3d 0%,
                    #111923 100%
                );
            box-shadow:
                0 18px 45px rgba(0, 0, 0, 0.55),
                inset 0 0 0 1px rgba(255, 220, 120, 0.05);
            text-align: center;
            font-family: Arial, sans-serif;
        `;


        const icone =
            document.createElement(
                'div'
            );


        icone.textContent =
            '🚪';


        icone.style.cssText = `
            width: 56px;
            height: 56px;
            margin: 0 auto 16px;
            display: flex;
            align-items: center;
            justify-content: center;
            border: 1px solid rgba(224, 188, 92, 0.45);
            border-radius: 16px;
            background: rgba(224, 188, 92, 0.08);
            font-size: 27px;
        `;


        const titulo =
            document.createElement(
                'div'
            );


        titulo.textContent =
            'DEIXAR AS CATACUMBAS?';


        titulo.style.cssText = `
            margin-bottom: 12px;
            color: #f2d99b;
            font-family: Cinzel, Georgia, serif;
            font-size: 21px;
            font-weight: 800;
            letter-spacing: 0.6px;
        `;


        const mensagem =
            document.createElement(
                'div'
            );


        mensagem.textContent =
            `Deseja realmente deixar ${nomeDungeon} ` +
            `e retornar à Pradaria Inicial?`;


        mensagem.style.cssText = `
            margin: 0 auto 22px;
            color: #cbd5e1;
            font-size: 14px;
            line-height: 1.55;
        `;


        const btnSair =
            document.createElement(
                'button'
            );


        btnSair.type =
            'button';


        btnSair.textContent =
            '🚪 Sair das Catacumbas';


        btnSair.style.cssText = `
            width: 100%;
            min-height: 46px;
            margin-bottom: 10px;
            border: 1px solid #e0b958;
            border-radius: 12px;
            background:
                linear-gradient(
                    180deg,
                    #f2cf75 0%,
                    #d7a93f 100%
                );
            color: #17120a;
            font-size: 14px;
            font-weight: 800;
            cursor: pointer;
        `;


        const btnFicar =
            document.createElement(
                'button'
            );


        btnFicar.type =
            'button';


        btnFicar.textContent =
            'Permanecer';


        btnFicar.style.cssText = `
            width: 100%;
            min-height: 43px;
            border: 1px solid #46556a;
            border-radius: 12px;
            background: #243145;
            color: #e2e8f0;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
        `;


        caixa.appendChild(
            icone
        );

        caixa.appendChild(
            titulo
        );

        caixa.appendChild(
            mensagem
        );

        caixa.appendChild(
            btnSair
        );

        caixa.appendChild(
            btnFicar
        );

        overlay.appendChild(
            caixa
        );

        document.body.appendChild(
            overlay
        );


        window.__eldoraDungeonExitAberto =
            true;


        // Impede WASD enquanto a decisão estiver aberta.
        if (
            this.input?.keyboard
        ) {

            this.input.keyboard.enabled =
                false;

        }


        const fechar =
            confirmado => {

                if (
                    overlay.isConnected
                ) {
                    overlay.remove();
                }


                window.__eldoraDungeonExitAberto =
                    false;


                if (
                    this.input?.keyboard
                ) {

                    this.input.keyboard.enabled =
                        true;

                }


                if (
                    confirmado
                ) {

                    if (
                        typeof aoConfirmar
                        ===
                        'function'
                    ) {
                        aoConfirmar();
                    }

                }

                else {

                    if (
                        typeof aoCancelar
                        ===
                        'function'
                    ) {
                        aoCancelar();
                    }

                }

            };


        btnSair.addEventListener(
            'click',
            () => fechar(true)
        );


        btnFicar.addEventListener(
            'click',
            () => fechar(false)
        );

    }


    // ========================================================
    // 🌀 VERIFICAR TRANSIÇÕES
    // ========================================================

    verificarTransicoes() {

        if (
            this.isDead
            ||
            this.veioDeRespawn
            ||
            this.travadoNoPortal
            ||
            this.confirmacaoTransicaoAberta
        ) {
            return;
        }


        // Reutiliza o mapa criado em create(): reconstruí-lo aqui recriava
        // todas as células de todas as camadas a cada quadro, mesmo parado.
        const mapaContexto = this.tilemap;
        if (!mapaContexto) return;


        const camadaTransicoes =
            mapaContexto.getObjectLayer(
                'Transicoes'
            );


        if (
            !camadaTransicoes
            ||
            !Array.isArray(
                camadaTransicoes.objects
            )
        ) {
            return;
        }


        let dentroDeAlgumaTransicao =
            false;


        for (
            const obj
            of camadaTransicoes.objects
        ) {

            const zona =
                new Phaser.Geom.Rectangle(
                    obj.x,
                    obj.y,
                    obj.width,
                    obj.height
                );


            const estaDentro =
                Phaser.Geom.Rectangle.Contains(
                    zona,
                    this.player.x,
                    this.player.y
                );


            if (
                !estaDentro
            ) {
                continue;
            }


            dentroDeAlgumaTransicao =
                true;


            // Se escolheu permanecer, não abre
            // novamente enquanto continuar na porta.
            if (
                this.transicaoRecusadaId
                ===
                obj.id
            ) {
                continue;
            }


            let destino =
                null;

            let nasceX =
                10;

            let nasceY =
                10;

            let confirmar =
                false;

            let nomeDungeon =
                'as Catacumbas';

            let requerChave =
                false;

            let chaveQtd =
                1;

            if (
                obj.properties
                &&
                Array.isArray(
                    obj.properties
                )
            ) {

                const propDestino =
                    obj.properties.find(
                        p =>
                            p.name
                            ===
                            'destino'
                    );


                const propX =
                    obj.properties.find(
                        p =>
                            p.name
                            ===
                            'nasce_x'
                    );


                const propY =
                    obj.properties.find(
                        p =>
                            p.name
                            ===
                            'nasce_y'
                    );


                const propConfirmar =
                    obj.properties.find(
                        p =>
                            p.name
                            ===
                            'confirmar'
                    );


                const propNomeDungeon =
                    obj.properties.find(
                        p =>
                            p.name
                            ===
                            'nome_dungeon'
                    );

                const propRequerChave =
                    obj.properties.find(
                        p =>
                            p.name
                            ===
                            'requer_chave'
                    );


                const propChaveQtd =
                    obj.properties.find(
                        p =>
                            p.name
                            ===
                            'chave_qtd'
                    );

                if (
                    propDestino
                ) {
                    destino =
                        propDestino.value;
                }


                if (
                    propX
                ) {
                    nasceX =
                        propX.value;
                }


                if (
                    propY
                ) {
                    nasceY =
                        propY.value;
                }


                if (
                    propConfirmar
                ) {

                    confirmar =
                        propConfirmar.value
                        ===
                        true;

                }


                if (
                    propNomeDungeon
                ) {

                    nomeDungeon =
                        String(
                            propNomeDungeon.value
                            ||
                            nomeDungeon
                        );

                }

                if (
                    propRequerChave
                ) {

                    requerChave =
                        propRequerChave.value
                        ===
                        true;

                }


                if (
                    propChaveQtd
                ) {

                    chaveQtd =
                        Math.max(
                            1,
                            Number(
                                propChaveQtd.value
                                ||
                                1
                            )
                        );

                }                
            }


            if (
                !destino
                ||
                this.regiaoAtual
                ===
                destino
            ) {
                continue;
            }

            // ================================================
            // 🗝️ ENTRADA EM DUNGEON COM CHAVE
            // ================================================

            if (
                requerChave
            ) {

                this.confirmacaoTransicaoAberta =
                    true;

                this.isMoving =
                    false;


                if (
                    this.player?.body
                ) {

                    this.player.body.stop();

                }


                this.abrirConfirmacaoEntradaDungeon({

                    nomeDungeon:
                        nomeDungeon,

                    dungeonId:
                        String(
                            destino
                        ),

                    chaveQtd:
                        chaveQtd,


                    aoAutorizar:
                        () => {

                            this.confirmacaoTransicaoAberta =
                                false;

                            this.executarTransicaoMapa(
                                destino,
                                nasceX,
                                nasceY
                            );

                        },


                    aoCancelar:
                        () => {

                            this.confirmacaoTransicaoAberta =
                                false;

                            this.transicaoRecusadaId =
                                obj.id;

                        }

                });


                return;
            }


            // ================================================
            // 🚪 SAÍDA DE DUNGEON
            // ================================================

            if (
                confirmar
            ) {

                this.confirmacaoTransicaoAberta =
                    true;

                this.isMoving =
                    false;


                if (
                    this.player?.body
                ) {
                    this.player.body.stop();
                }


                this.abrirConfirmacaoSaidaDungeon({

                    nomeDungeon,

                    aoConfirmar:
                        () => {

                            this.confirmacaoTransicaoAberta =
                                false;

                            this.executarTransicaoMapa(
                                destino,
                                nasceX,
                                nasceY
                            );

                        },

                    aoCancelar:
                        () => {

                            this.confirmacaoTransicaoAberta =
                                false;

                            this.transicaoRecusadaId =
                                obj.id;

                        }

                });


                return;
            }


            // Transições normais continuam
            // exatamente como funcionavam antes.
            this.executarTransicaoMapa(
                destino,
                nasceX,
                nasceY
            );

            return;

        }


        // Se o jogador escolheu "Permanecer",
        // precisa sair da área da porta antes
        // de a pergunta poder aparecer novamente.
        if (
            !dentroDeAlgumaTransicao
        ) {

            this.transicaoRecusadaId =
                null;

        }

    }

    enviarPosicaoMapa() {
        const conexao = window.eldoraSocket || (typeof socket !== 'undefined' ? socket : null);
        if (!conexao?.connected || !this.player?.body || this.travadoNoPortal) return;
        conexao.emit('mover', {
            x: Math.round(this.player.x), y: Math.round(this.player.y),
            skin: this.skinResolvida || this.skinAtiva
        });
    }

    pararPersonagem() {
        this.player.body.stop();
        this.isMoving = false;
        const skinVisivel = this.skinBaseAtual || this.skinAtiva;
        if (PERFIS_SPRITE_PERSONAGEM[skinVisivel]) {
            this.aplicarAnimacaoRepouso(this.player, skinVisivel, this.direcaoParadaEspecial);
        } else {
            // Mantém a pose de parada das folhas antigas exatamente como antes.
            this.player.anims.stop();
            this.player.setFrame(1);
        }

        localStorage.setItem("eldora_lastX", Math.round(this.player.x));
        localStorage.setItem("eldora_lastY", Math.round(this.player.y));
        localStorage.setItem("eldora_lastRegiao", this.regiaoAtual);

        if (typeof socket !== 'undefined' && socket) {
            socket.emit('mover', { 
                x: Math.round(this.player.x), 
                y: Math.round(this.player.y), 
                skin: this.skinResolvida || this.skinAtiva 
            });
        }

        this.salvarPosicaoServidor();
    }

    // Salva a posição no servidor no máximo a cada 20 s (o socket já avisa os outros
    // jogadores na hora). A última posição sempre é salva: com atraso, ou na hora em
    // que o jogo vai para segundo plano. Cada envio conta no limite do worker.
    salvarPosicaoServidor(agora = false) {
        const uid = localStorage.getItem("jogadorEldoraID");
        if (!uid || !this.player) return;
        this.posicaoPendente = { x: Math.round(this.player.x), y: Math.round(this.player.y), regiao: this.regiaoAtual };
        const enviar = () => {
            clearTimeout(this.timerSalvarPosicao);
            this.timerSalvarPosicao = null;
            const pos = this.posicaoPendente;
            if (!pos) return;
            this.posicaoPendente = null;
            this.ultimoSalvarPosicao = Date.now();
            fetch('/api/save_position', {
                method: 'POST',
                keepalive: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ user_id: uid, position: pos })
            }).catch(()=>{});
        };
        if (!this.ouvinteSalvarPosicao) {
            this.ouvinteSalvarPosicao = () => { if (document.hidden && this.posicaoPendente) enviar(); };
            document.addEventListener('visibilitychange', this.ouvinteSalvarPosicao);
            this.events.once('shutdown', () => {
                if (this.posicaoPendente) enviar();
                document.removeEventListener('visibilitychange', this.ouvinteSalvarPosicao);
                this.ouvinteSalvarPosicao = null;
            });
        }
        const espera = 20000 - (Date.now() - (this.ultimoSalvarPosicao || 0));
        if (agora || espera <= 0) { enviar(); return; }
        if (!this.timerSalvarPosicao) this.timerSalvarPosicao = setTimeout(enviar, espera);
    }

    gerarAnimacoes(skin) {
        const perfil = PERFIS_SPRITE_PERSONAGEM[skin];
        if (perfil) {
            if (!this.textures.exists(skin) || !this.textures.exists(perfil.texturaRepouso)) return;
            for (const [direcao, linha] of Object.entries(perfil.linhas)) {
                const inicio = linha * 4;
                const movimento = `movimento_${skin}_${direcao}`;
                const repouso = `repouso_${skin}_${direcao}`;
                if (!this.anims.exists(movimento)) {
                    this.anims.create({
                        key: movimento,
                        frames: this.anims.generateFrameNumbers(skin, { start: inicio, end: inicio + 3 }),
                        frameRate: 10,
                        repeat: -1
                    });
                }
                if (!this.anims.exists(repouso)) {
                    this.anims.create({
                        key: repouso,
                        frames: this.anims.generateFrameNumbers(perfil.texturaRepouso, { start: inicio, end: inicio + 3 }),
                        frameRate: 5,
                        repeat: -1
                    });
                }
            }
            return;
        }

        if (!this.anims.exists('down_' + skin)) {
            this.anims.create({ key: 'down_' + skin, frames: this.anims.generateFrameNumbers(skin, { start: 0, end: 2 }), frameRate: 10, repeat: -1 });
            this.anims.create({ key: 'left_' + skin, frames: this.anims.generateFrameNumbers(skin, { start: 3, end: 5 }), frameRate: 10, repeat: -1 });
            this.anims.create({ key: 'right_' + skin, frames: this.anims.generateFrameNumbers(skin, { start: 6, end: 8 }), frameRate: 10, repeat: -1 });
            this.anims.create({ key: 'up_' + skin, frames: this.anims.generateFrameNumbers(skin, { start: 9, end: 11 }), frameRate: 10, repeat: -1 });
        }
        this.criarAnimacoesParadaEspecial(skin);
    }

    chaveAnimacaoMovimento(skin, direcao) {
        return PERFIS_SPRITE_PERSONAGEM[skin]
            ? `movimento_${skin}_${direcao}`
            : `${direcao}_${skin}`;
    }

    aplicarAnimacaoMovimento(sprite, skin, velocidadeX, velocidadeY) {
        if (!sprite || (Math.abs(velocidadeX) < 0.01 && Math.abs(velocidadeY) < 0.01)) return false;
        const direcao = Math.abs(velocidadeX) > Math.abs(velocidadeY)
            ? (velocidadeX > 0 ? 'right' : 'left')
            : (velocidadeY > 0 ? 'down' : 'up');
        sprite.direcaoParadaEspecial = direcao;
        if (sprite === this.player) this.direcaoParadaEspecial = direcao;
        this.gerarAnimacoes(skin);
        const chave = this.chaveAnimacaoMovimento(skin, direcao);
        if (!this.anims.exists(chave)) return false;
        if (sprite.texture?.key !== skin) sprite.setTexture(skin);
        sprite.anims.play(chave, true);
        return true;
    }

    aplicarAnimacaoRepouso(sprite, skin, direcao = 'down') {
        if (!sprite) return false;
        const perfil = PERFIS_SPRITE_PERSONAGEM[skin];
        if (perfil) {
            this.gerarAnimacoes(skin);
            const chaveRepouso = `repouso_${skin}_${direcao}`;
            if (this.anims.exists(chaveRepouso)) {
                sprite.anims.play(chaveRepouso, true);
                return true;
            }
        }
        sprite.anims.stop();
        sprite.setTexture(skin);
        sprite.setFrame(1);
        return false;
    }

    criarAnimacoesParadaEspecial(skin) {
        const config = ANIMACOES_PARADAS_ESPECIAIS[skin];
        if (!config || !this.textures.exists(config.textureKey)) return;

        this.skinEspecialParadaId = skin;
        const inicioLinha = { down: 0, left: 3, right: 6, up: 9 };
        for (const [direcao, inicio] of Object.entries(inicioLinha)) {
            for (let colunaInicial = 0; colunaInicial < 3; colunaInicial++) {
                const key = `parado_especial_${skin}_${direcao}_${colunaInicial}`;
                if (this.anims.exists(key)) continue;
                const frames = [0, 1, 2].map(offset => ({
                    key: config.textureKey,
                    frame: inicio + ((colunaInicial + offset) % 3)
                }));
                this.anims.create({ key, frames, frameRate: 6, repeat: 0 });
            }
        }
    }

    carregarAnimacaoParadaEspecial(skin) {
        const config = ANIMACOES_PARADAS_ESPECIAIS[skin];
        if (!config) {
            this.skinEspecialParadaId = null;
            this.cancelarAnimacaoParadaEspecial();
            return;
        }

        this.skinEspecialParadaId = skin;
        if (this.player) this.skinBaseAtual = skin;
        this.garantirFolhaAnimacaoParadaEspecial(skin);
    }

    garantirFolhaAnimacaoParadaEspecial(skin, aoCarregar) {
        const config = ANIMACOES_PARADAS_ESPECIAIS[skin];
        if (!config) return;
        if (this.textures.exists(config.textureKey)) {
            this.criarAnimacoesParadaEspecial(skin);
            if (aoCarregar) aoCarregar();
            return;
        }

        if (!this.callbacksFolhasParadaEspecial) this.callbacksFolhasParadaEspecial = {};
        if (aoCarregar) {
            (this.callbacksFolhasParadaEspecial[skin] ||= []).push(aoCarregar);
        }
        if (this.carregandoSkinParadaEspecial === skin) return;

        this.carregandoSkinParadaEspecial = skin;
        const url = `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/${config.assetPath}?v=${Date.now()}`;
        this.load.once(`filecomplete-spritesheet-${config.textureKey}`, () => {
            this.carregandoSkinParadaEspecial = null;
            this.criarAnimacoesParadaEspecial(skin);
            const callbacks = this.callbacksFolhasParadaEspecial?.[skin] || [];
            delete this.callbacksFolhasParadaEspecial[skin];
            callbacks.forEach(callback => callback());
        });
        this.load.once('loaderror', (file) => {
            if (file.key !== config.textureKey) return;
            this.carregandoSkinParadaEspecial = null;
            delete this.callbacksFolhasParadaEspecial[skin];
            console.warn(`Não foi possível carregar a animação especial de ${skin}: ${url}`);
        });
        this.load.spritesheet(config.textureKey, url, { frameWidth: 128, frameHeight: 128 });
        this.load.start();
    }

    atualizarAnimacaoParadaEspecial(time) {
        const skin = this.player?.texture?.key === this.skinBaseAtual
            ? this.skinBaseAtual
            : this.skinEspecialParadaId;
        const config = ANIMACOES_PARADAS_ESPECIAIS[skin];
        if (!config || !this.textures.exists(config.textureKey)) {
            this.inicioParadoEspecial = null;
            return false;
        }

        if (this.animacaoParadaEspecialAtiva) return true;
        if (this.inicioParadoEspecial === null) {
            this.inicioParadoEspecial = time;
            return false;
        }
        if (time - this.inicioParadoEspecial < 4000) return false;

        const coluna = this.indiceParadoEspecial % 3;
        const linha = { down: 0, left: 3, right: 6, up: 9 }[this.direcaoParadaEspecial] ?? 0;
        this.indiceParadoEspecial = (coluna + 1) % 3;
        this.animacaoParadaEspecialAtiva = true;
        this.player.anims.stop();
        this.player.setTexture(config.textureKey);
        this.player.setFrame(linha + coluna);
        this.timerPoseParadaEspecial = this.time.delayedCall(800, () => {
            this.timerPoseParadaEspecial = null;
            this.animacaoParadaEspecialAtiva = false;
            if (!this.player || this.isMoving) return;
            this.player.setTexture(this.skinBaseAtual || skin);
            this.player.setFrame(1);
            this.inicioParadoEspecial = this.time.now;
        });
        return true;
    }

    cancelarAnimacaoParadaEspecial() {
        if (!this.player) return;
        if (this.timerPoseParadaEspecial) {
            this.timerPoseParadaEspecial.remove(false);
            this.timerPoseParadaEspecial = null;
        }
        if (!this.animacaoParadaEspecialAtiva) return;
        this.player.anims.stop();
        this.player.setTexture(this.skinBaseAtual || this.skinAtiva);
        this.player.setFrame(1);
        this.animacaoParadaEspecialAtiva = false;
    }

    tocarAnimacaoRenascimento() {
        if (!this.player) return;

        if (typeof window.AudioManager !== 'undefined') {
            window.AudioManager.tocarSFX('som_spawn');
        }

        if (!this.anims.exists('anim_respawn')) {
            this.anims.create({
                key: 'anim_respawn',
                frames: this.anims.generateFrameNumbers('circulo_magico', { start: 0, end: 15 }),
                frameRate: 6,  
                repeat: 0,     
                hideOnComplete: true 
            });
        }

        let circulo = this.add.sprite(this.player.x, this.player.y + 15, 'circulo_magico').setDepth(this.player.depth - 1);
        circulo.setScale(2.5);
        circulo.setBlendMode(Phaser.BlendModes.ADD); 
        circulo.play('anim_respawn');

        circulo.on('animationcomplete', () => {
            circulo.destroy();
        });

        this.cameras.main.flash(1200, 255, 255, 255); 

        let texto = this.add.text(this.player.x, this.player.y - 40, "RESSUSCITADO", {
            fontFamily: 'Cinzel, Arial', fontSize: '14px', color: '#d946ef', stroke: '#000000', strokeThickness: 5, fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(this.player.depth + 20);

        this.tweens.add({
            targets: texto,
            y: texto.y - 50,
            alpha: 0,
            duration: 3500, 
            ease: 'Power1',
            onComplete: () => texto.destroy()
        });

        this.tweens.add({
            targets: this.player,
            alpha: 0.3,
            yoyo: true,
            repeat: 7, 
            duration: 350 
        });
        // 👇 ADICIONE ESTAS LINHAS AQUI 👇
        // Isso força a interface a atualizar os anéis de HP/MP e ler a vida cheia do banco de dados
        setTimeout(() => {
            if (typeof window.carregarMeuPerfil === 'function') window.carregarMeuPerfil();
            if (typeof window.atualizarHudCircular === 'function') window.atualizarHudCircular();
        }, 500);
    } 

    // Lápide apoiada nos pés do herói (mesma base da sombra de contato), com
    // uma queda curta e poeira. Também usada para a lápide de outros jogadores.
    criarLapideNoChao(x, pesY, profundidade) {
        const reduz = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const base = pesY + 3; // a grama da arte cobre a linha da sombra
        const prof = Number.isFinite(profundidade) ? profundidade : 14;
        const sombra = this.add.ellipse(x, pesY + 1, 34, 8, 0x151a12, 0.32).setDepth(prof - 0.02);
        const tumulo = this.add.sprite(x, base, 'img_lapide')
            .setOrigin(0.5, 1)
            .setDisplaySize(28, 48)
            .setDepth(prof);
        tumulo.once('destroy', () => { if (sombra.active) sombra.destroy(); });

        if (!reduz) {
            tumulo.y = base - 34;
            tumulo.setAlpha(0);
            sombra.setScale(0.4).setAlpha(0);
            this.tweens.add({ targets: tumulo, y: base, alpha: 1, duration: 380, ease: 'Bounce.easeOut' });
            this.tweens.add({ targets: sombra, scale: 1, alpha: 0.32, duration: 380, ease: 'Quad.easeOut' });
            this.time.delayedCall(230, () => {
                if (!tumulo.active) return;
                for (let i = 0; i < 6; i++) {
                    const lado = i < 3 ? -1 : 1;
                    const poeira = this.add.circle(x + lado * Phaser.Math.Between(4, 12), pesY, Phaser.Math.Between(2, 3), 0xd6d3c4, 0.7)
                        .setDepth(prof + 0.01);
                    this.tweens.add({
                        targets: poeira,
                        x: poeira.x + lado * Phaser.Math.Between(10, 20),
                        y: poeira.y - Phaser.Math.Between(3, 9),
                        alpha: 0, scale: 0.4, duration: 450,
                        onComplete: () => poeira.destroy()
                    });
                }
            });
        }
        return tumulo;
    }

    iniciarFuneralNoLocal() {
        // 🛡️ TRAVA DE SEGURANÇA: Impede que a função rode se o jogador já estiver morto
        if (!this.player || this.isDead) return;

        // Centro da área marcada em frente à igreja no Tiled (tile 95,14).
        const resgateX = 95 * 32 + 16;
        const resgateY = 14 * 32 + 16;

        // 🛑 PARADA IMEDIATA DE MOVIMENTO E FÍSICA
        this.isDead = true; // Ativa a trava de input imediatamente
        this.isMoving = false; // Reseta o estado de caminhada do update
        
        if (this.player.body) {
            this.player.body.stop(); // Para a inércia atual
            this.player.body.setEnable(false); // Desativa a física para não ser empurrado por mobs
        }

        // Base dos pés (a mesma da sombra de contato): a lápide fica apoiada no chão.
        const alturaVisualMorte = Number(this.player.displayHeight) || 48;
        const origemYMorte = Number.isFinite(this.player.originY) ? this.player.originY : 0.5;
        const pesY = Math.round(Number.isFinite(this.player.body?.bottom)
            ? this.player.body.bottom
            : this.player.y + alturaVisualMorte * (1 - origemYMorte));

        // 📢 MULTIPLAYER: Avisa o servidor para mostrar a lápide aos outros jogadores
        if (typeof socket !== 'undefined' && socket) {
            socket.emit('jogador_morreu', {
                x: Math.round(this.player.x),
                y: Math.round(this.player.y),
                pesY,
                nome: localStorage.getItem("jogadorEldoraNome") || "Um herói"
            });
        }

        // Configurações visuais locais
        this.player.setVisible(false);
        if (this.playerNameText) this.playerNameText.setVisible(false);
        // A sombra de contato ficava sozinha abaixo da lápide (parecia flutuar).
        if (this.sombraPersonagem?.active) this.sombraPersonagem.setVisible(false);
        this.cameras.main.stopFollow(); // Câmera trava no local da morte

        // Cria a lápide localmente, apoiada nos pés do herói
        let tumulo = this.criarLapideNoChao(this.player.x, pesY, this.player.depth);

        // Texto do cronômetro de ressurreição
        let tempoRestante = 10;
        let tempoTxt = this.add.text(this.player.x, pesY - 62, tempoRestante + "s", {
            fontFamily: 'Cinzel, Arial', 
            fontSize: '18px', 
            color: '#ef4444', 
            stroke: '#000', 
            strokeThickness: 5, 
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(Math.max(30, this.player.depth + 1));

        // Evento de contagem regressiva
        this.time.addEvent({
            delay: 1000,
            repeat: 9,
            callback: () => {
                tempoRestante--;
                if (tempoRestante > 0) {
                    tempoTxt.setText(tempoRestante + "s");
                } else {
                    // Limpeza de objetos temporários antes do restart
                    tempoTxt.destroy(); 
                    tumulo.destroy();
                    
                    // Salva a nova posição de respawn na memória local
                    localStorage.setItem("eldora_lastX", resgateX);
                    localStorage.setItem("eldora_lastY", resgateY);
                    localStorage.setItem("eldora_lastRegiao", "capital_eldora");

                    // Reinicia a cena garantindo o reset de todas as variáveis de trava
                    this.scene.restart({
                        regiao: 'capital_eldora',
                        skin: this.skinAtiva,
                        isRespawn: true, 
                        spawnX: resgateX,
                        spawnY: resgateY
                    });
                }
            }
        });
        
    }
    abrirMercadoReal() {
        if (typeof window.abrirMercado === 'function') {
            window.abrirMercado();
        } else {
            console.error("Interface do Mercado (abrirMercado) não encontrada!");
        }
    }

    criarIdentificadorMercado(x, y) {
        const placa = this.add.container(x, y - 55).setDepth(31);
        const fundoPlaca = this.add.graphics();

        fundoPlaca.fillStyle(0x0b1725, 0.97);
        fundoPlaca.fillRoundedRect(-57, -13, 114, 26, 6);
        fundoPlaca.fillTriangle(-6, 10, 6, 10, 0, 17);
        fundoPlaca.lineStyle(2, 0xd8b45f, 1);
        fundoPlaca.strokeRoundedRect(-57, -13, 114, 26, 6);
        fundoPlaca.beginPath();
        fundoPlaca.moveTo(-6, 10);
        fundoPlaca.lineTo(0, 17);
        fundoPlaca.lineTo(6, 10);
        fundoPlaca.strokePath();
        fundoPlaca.lineStyle(1, 0x725528, 0.95);
        fundoPlaca.strokeRoundedRect(-52, -9, 104, 18, 4);

        fundoPlaca.fillStyle(0xf0d48d, 1);
        fundoPlaca.fillPoints([
            { x: -47, y: 0 }, { x: -44, y: -3 }, { x: -41, y: 0 }, { x: -44, y: 3 }
        ], true);
        fundoPlaca.fillPoints([
            { x: 47, y: 0 }, { x: 44, y: -3 }, { x: 41, y: 0 }, { x: 44, y: 3 }
        ], true);

        const titulo = this.add.text(0, 0, 'MERCADO REAL', {
            fontSize: '11px',
            fontFamily: 'Cinzel, Georgia, serif',
            fontStyle: 'bold',
            color: '#f5dfaa',
            letterSpacing: 0.6,
            stroke: '#08111b',
            strokeThickness: 2
        }).setOrigin(0.5).setResolution(2);
        placa.add([fundoPlaca, titulo]);

        const selo = this.add.container(x, y - 21).setDepth(32);
        const desenho = this.add.graphics();
        desenho.fillStyle(0x091522, 0.98);
        desenho.fillCircle(0, 0, 16);
        desenho.lineStyle(2, 0xe5bd68, 1);
        desenho.strokeCircle(0, 0, 16);
        desenho.lineStyle(1, 0x79602f, 1);
        desenho.strokeCircle(0, 0, 12.5);

        desenho.lineStyle(1.8, 0xf5d88f, 1);
        desenho.beginPath();
        desenho.moveTo(0, -9);
        desenho.lineTo(0, 8);
        desenho.moveTo(-8, -5);
        desenho.lineTo(8, -5);
        desenho.moveTo(0, -8);
        desenho.lineTo(-2, -5);
        desenho.lineTo(0, -2);
        desenho.lineTo(2, -5);
        desenho.moveTo(-7, -5);
        desenho.lineTo(-9, 1);
        desenho.moveTo(7, -5);
        desenho.lineTo(9, 1);
        desenho.moveTo(-3, -5);
        desenho.lineTo(-1, 1);
        desenho.moveTo(3, -5);
        desenho.lineTo(1, 1);
        desenho.moveTo(-10, 1);
        desenho.lineTo(-8, 4);
        desenho.lineTo(-3, 4);
        desenho.lineTo(-1, 1);
        desenho.moveTo(10, 1);
        desenho.lineTo(8, 4);
        desenho.lineTo(3, 4);
        desenho.lineTo(1, 1);
        desenho.strokePath();
        selo.add(desenho);

        this.tweens.add({
            targets: selo,
            y: y - 17,
            scaleX: 1.04,
            scaleY: 1.04,
            duration: 850,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });

        // Área de toque acompanha o selo animado e não cobre a porta inteira.
        const areaClique = this.add.zone(0, 0, 50, 50)
            .setInteractive({ useHandCursor: true });
        selo.add(areaClique);

        return { placa, selo, areaClique };
    }

    // ==========================================
    // 🏷️ CRIADOR DE PLAQUINHAS DE NOME ESTILO RPG
    // ==========================================
    criarPlaquinhaNome(x, y, texto) {
        // Cria um container para segurar o fundo e o texto juntos
        let container = this.add.container(x, y).setDepth(30);

        // 1. Cria o Texto primeiro para sabermos a largura
        let txt = this.add.text(0, -8, texto, {
            fontSize: '11px',
            fontFamily: 'Arial',
            color: '#ffffff', // Texto branco
            fontStyle: 'bold'
        }).setOrigin(0.5, 1);

        let larg = txt.width + 16; // Margem horizontal
        let alt = txt.height + 8;  // Margem vertical

        let bg = this.add.graphics();

        // 2. Cores Exatas da Plaquinha (Marrom e Borda Escura)
        let corFundo = 0x5c3a21;
        let corBorda = 0x2a160c;

        bg.fillStyle(corFundo, 1);
        bg.lineStyle(2, corBorda, 1);

        let rx = -larg / 2;
        let ry = -txt.height - 12;

        // 3. Desenha o fundo arredondado
        bg.fillRoundedRect(rx, ry, larg, alt, 4);
        bg.strokeRoundedRect(rx, ry, larg, alt, 4);

        // 4. Desenha a setinha (triângulo) apontando para baixo
        bg.fillStyle(corFundo, 1);
        bg.fillTriangle(-5, ry + alt - 1, 5, ry + alt - 1, 0, ry + alt + 5);

        // 5. Desenha a linha escura contornando a setinha
        bg.lineStyle(2, corBorda, 1);
        bg.beginPath();
        bg.moveTo(-5, ry + alt);
        bg.lineTo(0, ry + alt + 5);
        bg.lineTo(5, ry + alt);
        bg.strokePath();

        // Junta tudo no container (o fundo entra primeiro para ficar atrás)
        container.add([bg, txt]);
        return container;
    }
}

let jogoEldora = null;

// ==========================================
// INICIALIZAÇÃO DO MAPA (COM MEMÓRIA DE POSIÇÃO)
// ==========================================
function iniciarMapa(reg, skin, x, y) {
    const largura = window.innerWidth;
    const altura = window.innerHeight;
    
    const PRACA_X = 27 * 32; 
    const PRACA_Y = 29 * 32;

    const config = { 
        type: Phaser.AUTO, 
        parent: 'game-container', 
        width: largura,    
        height: altura,
        pixelArt: false, 
        antialias: true,
        roundPixels: true, 
        scale: {
            mode: Phaser.Scale.RESIZE,
            autoCenter: Phaser.Scale.CENTER_BOTH
        },
        physics: { default: 'arcade', arcade: { debug: false } }, 
        render: {
            antialias: true,
            pixelArt: false,
            roundPixels: true,
            transparent: false
        },
        backgroundColor: '#000000' 
    };
    
    if (window.jogoEldora) {
        window.jogoEldora.destroy(true); 
    }
    
    let finalX = x ?? parseInt(localStorage.getItem("eldora_lastX")) ?? CATEDRAL_X;
    let finalY = y ?? parseInt(localStorage.getItem("eldora_lastY")) ?? CATEDRAL_Y;
    let finalReg = reg || localStorage.getItem("eldora_lastRegiao") || 'capital_eldora';

    window.jogoEldora = new Phaser.Game(config);
    
    window.jogoEldora.scene.add('MapaScene', MapaScene, true, { 
        regiao: finalReg, 
        skin: skin || window.minhaSkinAtual || 'aventureiro',
        spawnX: finalX, 
        spawnY: finalY 
    });

    localStorage.setItem("eldora_lastX", finalX);
    localStorage.setItem("eldora_lastY", finalY);
    localStorage.setItem("eldora_lastRegiao", finalReg);
}


window.animarLevelUpNoMapa = function(novoNivel) {
    const cena = window.jogoEldora?.scene?.getScene('MapaScene');
    const nivelTexto = String(novoNivel || '').trim();
    const reduz = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    // Faixa na tela: aparece mesmo se a cena ainda estiver voltando do combate.
    if (!document.getElementById('eldora-levelup-estilo')) {
        const estilo = document.createElement('style');
        estilo.id = 'eldora-levelup-estilo';
        estilo.textContent = `
#eldora-levelup-faixa{position:fixed;left:50%;top:57%;z-index:9000;pointer-events:none;transform:translateX(-50%);
  min-width:250px;max-width:88vw;padding:14px 26px 12px;text-align:center;border-radius:14px;
  background:linear-gradient(180deg,rgba(43,28,8,.94),rgba(20,13,4,.94));border:2px solid #e8c25a;
  box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 28px rgba(255,200,80,.55),inset 0 0 18px rgba(255,210,110,.18);
  color:#fff3cf;font-family:Cinzel,Georgia,serif;opacity:0;animation:eldoraLvEntra 3.4s ease-out forwards}
#eldora-levelup-faixa .lv-titulo{font-size:22px;font-weight:900;letter-spacing:2px;color:#ffd75e;
  text-shadow:0 0 10px rgba(255,190,60,.85),0 2px 0 #5a3a00}
#eldora-levelup-faixa .lv-nivel{margin-top:2px;font-size:34px;font-weight:900;color:#fff;
  text-shadow:0 0 14px rgba(255,220,120,.95),0 3px 0 #6b4500}
#eldora-levelup-faixa .lv-sub{margin-top:4px;font-family:system-ui,sans-serif;font-size:13px;color:#cfe9c0}
@keyframes eldoraLvEntra{
  0%{opacity:0;transform:translateX(-50%) scale(.6)}
  12%{opacity:1;transform:translateX(-50%) scale(1.08)}
  20%{transform:translateX(-50%) scale(1)}
  82%{opacity:1;transform:translateX(-50%) scale(1)}
  100%{opacity:0;transform:translateX(-50%) translateY(-16px) scale(.96)}}
@media (prefers-reduced-motion: reduce){
  #eldora-levelup-faixa{animation:eldoraLvSuave 3.4s linear forwards}
  @keyframes eldoraLvSuave{0%{opacity:0}10%{opacity:1}85%{opacity:1}100%{opacity:0}}}`;
        document.head.appendChild(estilo);
    }
    document.getElementById('eldora-levelup-faixa')?.remove();
    const faixa = document.createElement('div');
    faixa.id = 'eldora-levelup-faixa';
    faixa.setAttribute('role', 'status');
    faixa.setAttribute('aria-live', 'polite');
    const titulo = document.createElement('div');
    titulo.className = 'lv-titulo';
    titulo.textContent = 'SUBIU DE NÍVEL!';
    faixa.appendChild(titulo);
    if (nivelTexto) {
        const nivel = document.createElement('div');
        nivel.className = 'lv-nivel';
        nivel.textContent = `Nível ${nivelTexto}`;
        faixa.appendChild(nivel);
    }
    const sub = document.createElement('div');
    sub.className = 'lv-sub';
    sub.textContent = 'Vida e mana restauradas';
    faixa.appendChild(sub);
    document.body.appendChild(faixa);
    setTimeout(() => faixa.remove(), 3600);

    if (!cena || !cena.player || !cena.add) return;
    const player = cena.player;
    const altura = Number(player.displayHeight) || 48;
    const pesY = () => player.y + altura / 2;
    const profundidade = (Number(player.depth) || 0) + 20;
    const objetos = [];
    const seguir = [];

    // Com movimento reduzido fica só a faixa na tela.
    if (reduz) return;

    // Coluna de luz dourada que sobe dos pés do herói.
    const larguraColuna = 34, alturaColuna = 150;
    // Atrás do herói, para ele continuar visível dentro da luz.
    const coluna = cena.add.graphics().setDepth((Number(player.depth) || 0) - 0.015).setBlendMode(Phaser.BlendModes.ADD);
    coluna.fillGradientStyle(0xffe9a0, 0xffe9a0, 0xffc93c, 0xffc93c, 0, 0, 0.85, 0.85);
    coluna.fillRect(-larguraColuna / 2, -alturaColuna, larguraColuna, alturaColuna);
    coluna.fillGradientStyle(0xffffff, 0xffffff, 0xfff4c8, 0xfff4c8, 0, 0, 0.9, 0.9);
    coluna.fillRect(-larguraColuna / 6, -alturaColuna, larguraColuna / 3, alturaColuna);
    coluna.setPosition(player.x, pesY()).setScale(0.2, 0).setAlpha(0);
    objetos.push(coluna);
    seguir.push([coluna, 0, 0]);
    cena.tweens.add({ targets: coluna, scaleX: 1, scaleY: 1, alpha: 0.75, duration: 320, ease: 'Cubic.Out' });
    cena.tweens.add({ targets: coluna, scaleX: 0.1, alpha: 0, delay: 1100, duration: 700, ease: 'Sine.In' });

    // Anel que se abre no chão.
    const anel = cena.add.ellipse(player.x, pesY(), 70, 24).setStrokeStyle(3, 0xffd75e, 1)
        .setDepth((Number(player.depth) || 0) - 0.02).setScale(0.2).setAlpha(1);
    objetos.push(anel);
    seguir.push([anel, 0, 0]);
    cena.tweens.add({ targets: anel, scale: 1.6, alpha: 0, duration: 900, ease: 'Cubic.Out' });

    // Faíscas que sobem ao redor do herói.
    for (let i = 0; i < 16; i++) {
        const dx = (Math.random() - 0.5) * 50;
        const faisca = cena.add.star(player.x + dx, pesY() - Math.random() * 10, 4, 1.5, 4, i % 3 ? 0xffe27a : 0xffffff)
            .setDepth(profundidade + 1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
        objetos.push(faisca);
        cena.tweens.add({
            targets: faisca,
            alpha: { from: 1, to: 0 },
            y: faisca.y - 60 - Math.random() * 70,
            x: faisca.x + (Math.random() - 0.5) * 24,
            angle: 180,
            delay: 120 + Math.random() * 600,
            duration: 900 + Math.random() * 500,
            ease: 'Sine.Out'
        });
    }

    cena.cameras?.main?.flash(220, 255, 220, 140);

    // A coluna e o anel acompanham o herói se ele andar durante o efeito.
    const acompanhar = () => {
        if (!player.active) return;
        for (const [obj] of seguir) obj.setPosition(player.x, pesY());
    };
    cena.events.on('update', acompanhar);
    const limpar = () => {
        cena.events.off('update', acompanhar);
        cena.events.off('shutdown', limpar);
        objetos.forEach(o => { try { o.destroy(); } catch (e) {} });
    };
    cena.events.once('shutdown', limpar);
    cena.time.delayedCall(2600, limpar);
};

// ==========================================
// ✨ EFEITO ÉPICO DE DESPERTAR DE CLASSE (COM SPRITE SHEET)
// ==========================================
window.animarDespertarClasse = function(nomeDaClasse, callbackFinal) {
    const cena = window.jogoEldora.scene.getScene('MapaScene');
    
    if (!cena || !cena.player) {
        if (callbackFinal) callbackFinal();
        return;
    }

    cena.player.body.stop();
    cena.isDead = true; 
    cena.player.anims.stop();
    cena.player.setFrame(1);

    if (typeof window.AudioManager !== 'undefined') {
        window.AudioManager.tocarSFX('som_spawn');
    }

    let escuridao = cena.add.rectangle(cena.player.x, cena.player.y, 2000, 2000, 0x000000, 0)
        .setDepth(cena.player.depth + 5);
    
    cena.tweens.add({
        targets: escuridao,
        fillAlpha: 0.7, 
        duration: 1000
    });

    cena.cameras.main.shake(3500, 0.008); 

    setTimeout(() => {
        cena.cameras.main.flash(500, 255, 255, 255); 

        if (!cena.anims.exists('anim_efeito_despertar')) {
            cena.anims.create({
                key: 'anim_efeito_despertar',
                frames: cena.anims.generateFrameNumbers('efeito_despertar', { start: 0, end: 11 }), 
                frameRate: 4, 
                repeat: 1,     
                hideOnComplete: true 
            });
        }

        const selene = cena.motorNPC?.npcs?.selene;
        const magiaX = selene?.active ? selene.x : cena.player.x;
        const magiaY = selene?.active ? selene.y + 24 : cena.player.y + 40;
        const magiaDepth = selene?.active ? selene.depth + 1 : cena.player.depth + 1;

        let magia = cena.add.sprite(magiaX, magiaY, 'efeito_despertar')
            .setDepth(magiaDepth)
            .setOrigin(0.5, 1).setAlpha(0.7) 
            .setBlendMode(Phaser.BlendModes.ADD); 

        magia.play('anim_efeito_despertar');

        magia.on('animationcomplete', () => {
            escuridao.destroy();
            magia.destroy();
        });

        setTimeout(() => {
            let falaMistica = `O firmamento reconhece seu poder! A ancestral linha de mana do ${nomeDaClasse} despertou em sua alma. Erga-se, herói de Eldora!`;
            
            window.mostrarDialogoRPG("Arquimaga Selene", falaMistica, () => {
                if (callbackFinal) callbackFinal();
            });
        }, 1000); 

    }, 1000); 
};

// ==========================================
// 🌍 EFEITO MULTIPLAYER: CÉU ESCURECENDO PARA TODOS (ÉPICO & LENTO)
// ==========================================
window.tocarEfeitoGlobalDespertar = function(nomeJogador, nomeDaClasse) {
    const cena = window.jogoEldora.scene.getScene('MapaScene');
    if (!cena) return;

    if (typeof window.AudioManager !== 'undefined') window.AudioManager.tocarSFX('som_spawn');

    cena.cameras.main.shake(6000, 0.005);

    let escuridao = cena.add.rectangle(
        cena.cameras.main.centerX, 
        cena.cameras.main.centerY, 
        4000, 4000, 0x000000, 0
    ).setDepth(9000).setScrollFactor(0);

    cena.tweens.add({
        targets: escuridao,
        fillAlpha: 0.85, 
        yoyo: true,      
        hold: 4000,      
        duration: 3000,  
        ease: 'Sine.easeInOut',
        onComplete: () => escuridao.destroy()
    });

    setTimeout(() => {
        cena.cameras.main.flash(500, 255, 255, 255); 
        if (typeof window.AudioManager !== 'undefined') window.AudioManager.tocarSFX('som_spawn'); 
    }, 2500);

    let textoAviso = cena.add.text(cena.cameras.main.centerX, cena.cameras.main.centerY - 80, 
        `O céu se contorce...\n${nomeJogador} despertou como ${nomeDaClasse}!`, {
        fontFamily: 'Cinzel, serif', 
        fontSize: '14px', 
        color: '#facc15', 
        stroke: '#000', 
        strokeThickness: 3,
        align: 'center',
        fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(9001).setScrollFactor(0).setAlpha(0).setScale(0.8); 

    cena.tweens.add({
        targets: textoAviso,
        alpha: 1,
        scale: 1.2,      
        yoyo: true,
        hold: 3500,      
        duration: 2500,  
        ease: 'Sine.easeOut',
        delay: 1500,     
        onComplete: () => textoAviso.destroy()
    });
};

// ==========================================
// SISTEMA DE POÇÕES RÁPIDAS NO MAPA
// ==========================================
window.usarPocaoRapida = async function(tipoSlot) {
    const charId = localStorage.getItem("jogadorEldoraID");
    if (!charId) return;

    try {
        const res = await fetch('/api/personagem/usar_pocao_rapida', { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ user_id: charId, tipo: tipoSlot }) 
        });
        
        const data = await res.json();
        
        if (data.sucesso) {
            // Efeito visual no Mapa (Texto subindo)
            if (window.jogoEldora) {
                const cena = window.jogoEldora.scene.getScene('MapaScene');
                if (cena && cena.player) {
                    let textoCura = cena.add.text(cena.player.x, cena.player.y - 40, `+${data.cura}`, {
                        fontFamily: 'Cinzel, Arial', fontSize: '20px', color: data.cor, 
                        stroke: '#000', strokeThickness: 4, fontStyle: 'bold'
                    }).setOrigin(0.5).setDepth(200);

                    cena.tweens.add({
                        targets: textoCura,
                        y: textoCura.y - 50,
                        alpha: 0,
                        duration: 1500,
                        ease: 'Power2',
                        onComplete: () => textoCura.destroy()
                    });
                }
            }
            
            // Toca um som de beber poção (se você tiver o AudioManager)
            if (typeof window.AudioManager !== 'undefined') {
                // Pode adicionar um som de "glup" depois se quiser
            }

            // Atualiza os anéis de HP/MP da interface imediatamente!
            // Atualiza perfil geral
            if (typeof carregarMeuPerfil === 'function') {
                carregarMeuPerfil();
            }

            // Atualiza os círculos HP/MP/XP
            if (typeof atualizarHudCircular === 'function') {
                atualizarHudCircular();
            }

            // Atualiza também a janela de status caso esteja aberta.
            // Isso atualiza HP/MP e também a quantidade das poções.
            if (typeof window.carregarDadosDoHUD === 'function') {
                window.carregarDadosDoHUD();
            }
            
        } else {
            // Se a poção acabou ou não equipou, avisa com o seu alerta bonito!
            if (window.alertaEldora) {
                window.alertaEldora("Aviso de Cinto", data.erro, "erro");
            } else {
                window.avisoEldora(data.erro);
            }
        }
    } catch(e) {
        console.error("Erro ao beber poção:", e);
    }
}

