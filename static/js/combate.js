const salasGrupoDevolvidas = new Set();
let retornoGrupoPendente = false;
function atualizarBotaoRetornoGrupo() {
    const botao = document.querySelector('#botoes-fim-batalha button');
    if (!botao) return;
    const sala = window.estadoCombateGrupoAtual;
    const grupo = !!window.salaCombateGrupoAtual && sala?.tipo === 'cacada';
    const lider = String(sala?.lider_id) === String(localStorage.getItem('jogadorEldoraID'));
    botao.disabled = grupo && (!lider || retornoGrupoPendente);
    botao.textContent = 'Voltar';
    botao.title = grupo && !lider
        ? 'Aguardando o líder voltar ao mapa'
        : grupo && retornoGrupoPendente
            ? 'Aguardando o retorno do grupo'
            : 'Voltar ao mapa';
    botao.setAttribute('aria-label', botao.title);
}
function receberRetornoGrupo(sala) {
    const id = String(sala?.sala_id || '');
    if (!id || id !== String(window.salaCombateGrupoAtual || '')) return;
    salasGrupoDevolvidas.add(id);
    if (salasGrupoDevolvidas.size > 50) salasGrupoDevolvidas.delete(salasGrupoDevolvidas.values().next().value);
    retornoGrupoPendente = false;
    sairDaArena(true);
}

// /static/js/combate.js - VERSÃO DEFINITIVA COM TRADUTOR DE SKIN ATUALIZADO

// ==========================================
// 1. DICIONÁRIO DE CENÁRIOS
// ==========================================
const LINK_FUNDOS = "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/fundos/";
const FUNDOS_ARENAS = {
    "capital_eldora":   `${LINK_FUNDOS}capital.png`, 
    "pradaria_inicial": `${LINK_FUNDOS}pradaria.png`, 
    "floresta_sombria": `${LINK_FUNDOS}floresta.png`,
    "campos_linho":     `${LINK_FUNDOS}campos.png`,
    "pedreira_granito": `${LINK_FUNDOS}pedreira.png`,
    "pico_grifo":       `${LINK_FUNDOS}pico.png`,
    "mina_ferro":       `${LINK_FUNDOS}mina.png`,
    "mina_ferro_2":     `${LINK_FUNDOS}mina.png`,
    "mina_ferro_3":     `${LINK_FUNDOS}mina.png`,
    "forja_abandonada": `${LINK_FUNDOS}forja.png`,
    "pantano_maldito":  `${LINK_FUNDOS}pantano.png`,
    "picos_gelados":    `${LINK_FUNDOS}gelados.png`,
    "deserto_ancestral":`${LINK_FUNDOS}deserto.png`,
    "dungeon_01":       `${LINK_FUNDOS}fundo_combate_dungeon_01.png`,
    // Arena da prova de evolução (guardião da ascensão de classe).
    "_prova_evolucao":  `${LINK_FUNDOS}pvp_combate.png`
};

// ==========================================
// IMAGENS LEVES DO COMBATE (WebP, com o PNG de reserva)
// ==========================================
const ELDORA_VERSAO_ARTE_COMBATE = '2';
const PASTAS_COMBATE_REGIAO = {
    capital_eldora: 'capital', pradaria_inicial: 'pradaria', floresta_sombria: 'floresta',
    pedreira_granito: 'pedreira', mina_ferro_2: 'mina_ferro', mina_ferro_3: 'mina_ferro'
};
const RAIZ_STATIC_IMG = /^https:\/\/raw\.githubusercontent\.com\/Eldorabotpy\/static-img\//;

function urlImagemLeveCombate(url) {
    const texto = String(url || '');
    if (!RAIZ_STATIC_IMG.test(texto)) return texto;
    if (!/\/assets\/(fundos|mob\/combate|classes_costa)\//.test(texto)) return texto;
    return texto.replace(/\.png(?=$|[?#])/i, '.webp');
}

function urlImagemReservaCombate(url) {
    return String(url || '').replace(/\.webp(?=$|[?#])/i, '.png');
}

// Fundos entram como CSS (sem CORS); monstro e herói usam CORS, igual à tela de VS.
function imagemCombateUsaCors(url) {
    return RAIZ_STATIC_IMG.test(url) && !/\/assets\/fundos\//.test(url);
}

const imagensLevesCombate = new Map();

// Resolve com a URL que carregou: o WebP ou, se ele falhar, o PNG original.
function carregarImagemLeveCombate(url) {
    const leve = urlImagemLeveCombate(url);
    if (!leve) return Promise.resolve('');
    if (imagensLevesCombate.has(leve)) return imagensLevesCombate.get(leve);
    const tentar = (src) => new Promise((resolve, reject) => {
        const img = new Image();
        if (imagemCombateUsaCors(src)) img.crossOrigin = 'anonymous';
        img.onload = () => (img.naturalWidth > 0 ? resolve(src) : reject(new Error('Imagem vazia.')));
        img.onerror = () => reject(new Error('Falha ao carregar ' + src));
        img.src = src;
    });
    const reserva = urlImagemReservaCombate(leve);
    const promessa = tentar(leve).catch(erro => (reserva !== leve ? tentar(reserva) : Promise.reject(erro)));
    imagensLevesCombate.set(leve, promessa);
    promessa.catch(() => imagensLevesCombate.delete(leve));
    return promessa;
}
window.carregarImagemLeveCombate = carregarImagemLeveCombate;

function aplicarImagemLeveCombate(elemento, url) {
    if (!elemento) return Promise.resolve('');
    const leve = urlImagemLeveCombate(url);
    if (imagemCombateUsaCors(leve)) elemento.crossOrigin = 'anonymous';
    else elemento.removeAttribute('crossorigin');
    elemento.onerror = function () {
        const reserva = urlImagemReservaCombate(leve);
        if (reserva !== leve && elemento.getAttribute('src') === leve) {
            elemento.onerror = null;
            elemento.src = reserva;
        }
    };
    elemento.src = leve;
    return carregarImagemLeveCombate(url).catch(() => '');
}

// ==========================================
// MONSTRO ANIMADO NA ARENA: usa a folha do mapa (quadros de 256 px em linha).
// Se a folha não existir ou falhar, fica a imagem de combate de sempre.
// ==========================================
const PASTAS_MAPA_DO_COMBATE = { pradaria: 'pradaria_inicial', pedreira: 'pedreira_granito' };
const PASTAS_SEM_FOLHA_MAPA = ['invasao', 'fenda', 'fenda_dimencional'];
// Folhas desenhadas olhando para o outro lado (usado só se a comparação automática falhar).
const MOBS_FOLHA_ESPELHADA = ['slime_verde', 'morcego_mana', 'cogumelo_gigante', 'ent_jovem', 'espectro_do_bosque',
    'goblin_batedor', 'javali_com_presas', 'lobo_alfa', 'lobo_magro', 'xama_goblin', 'basilisco_jovem',
    'gargula_de_vigia', 'golem_de_pedra_pequeno', 'kobold_escavador'];
const quadrosMobCache = new Map();

function urlFolhaMapaDoMob(urlCombate) {
    const m = String(urlCombate || '').match(/\/assets\/mob\/combate\/([^/]+)\/([^/?#]+)\.(?:png|webp)/i);
    if (!m || PASTAS_SEM_FOLHA_MAPA.includes(m[1])) return null;
    const pasta = PASTAS_MAPA_DO_COMBATE[m[1]] || m[1];
    return { id: m[2], url: `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/${pasta}/${m[2]}.png` };
}

function carregarImagemCors(src) {
    return new Promise((resolve, reject) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => (im.naturalWidth > 0 ? resolve(im) : reject(new Error('Imagem vazia.')));
        im.onerror = () => reject(new Error('Falha ao carregar ' + src));
        im.src = src;
    });
}

// Compara o 1º quadro com a arte de combate (normal e espelhado) em 32x32 para saber o lado.
function folhaOlhaParaOutroLado(quadro, combate) {
    const tam = 32;
    const amostra = (fonte, sx, sy, sw, sh, espelhar) => {
        const c = document.createElement('canvas'); c.width = tam; c.height = tam;
        const ctx = c.getContext('2d');
        if (espelhar) { ctx.translate(tam, 0); ctx.scale(-1, 1); }
        ctx.drawImage(fonte, sx, sy, sw, sh, 0, 0, tam, tam);
        const d = ctx.getImageData(0, 0, tam, tam).data;
        const v = new Float32Array(tam * tam);
        for (let i = 0; i < v.length; i++) v[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3 * (d[i * 4 + 3] / 255);
        return v;
    };
    const caixaCombate = caixaOpaca(combate, 0, 0, combate.naturalWidth, combate.naturalHeight);
    if (!caixaCombate) return null;
    const a = amostra(quadro.canvas, quadro.x, quadro.y, quadro.w, quadro.h, false);
    const b = amostra(combate, caixaCombate.x, caixaCombate.y, caixaCombate.w, caixaCombate.h, false);
    const bf = amostra(combate, caixaCombate.x, caixaCombate.y, caixaCombate.w, caixaCombate.h, true);
    let d0 = 0, d1 = 0;
    for (let i = 0; i < a.length; i++) { d0 += (a[i] - b[i]) ** 2; d1 += (a[i] - bf[i]) ** 2; }
    if (Math.abs(d0 - d1) / Math.max(d0, d1, 1) < 0.08) return false; // quase simétrico: não vira
    return d1 < d0;
}

function caixaOpaca(fonte, sx, sy, sw, sh) {
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(fonte, sx, sy, sw, sh, 0, 0, sw, sh);
    const d = ctx.getImageData(0, 0, sw, sh).data;
    let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        if (d[(y * sw + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return x1 < 0 ? null : { x: sx + x0, y: sy + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Recorta os quadros pela caixa que cabe em todos (o monstro não "pula"), vira se preciso e
// devolve URLs de blob já decodificadas.
async function prepararQuadrosMob(urlCombate, srcCombateCarregado) {
    const folha = urlFolhaMapaDoMob(urlCombate);
    if (!folha) return null;
    if (quadrosMobCache.has(folha.url)) return quadrosMobCache.get(folha.url);
    const promessa = (async () => {
        const img = await carregarImagemCors(folha.url);
        const lado = img.naturalHeight;
        const total = Math.floor(img.naturalWidth / lado);
        if (!lado || total < 4 || img.naturalWidth % lado !== 0) return null;
        const base = document.createElement('canvas');
        base.width = img.naturalWidth; base.height = lado;
        base.getContext('2d').drawImage(img, 0, 0);
        let caixa = null;
        for (let i = 0; i < total; i++) {
            const c = caixaOpaca(base, i * lado, 0, lado, lado);
            if (!c) continue;
            const rel = { x0: c.x - i * lado, y0: c.y, x1: c.x - i * lado + c.w, y1: c.y + c.h };
            caixa = caixa ? { x0: Math.min(caixa.x0, rel.x0), y0: Math.min(caixa.y0, rel.y0), x1: Math.max(caixa.x1, rel.x1), y1: Math.max(caixa.y1, rel.y1) } : rel;
        }
        if (!caixa) return null;
        let espelhar = MOBS_FOLHA_ESPELHADA.includes(folha.id);
        try {
            const combate = await carregarImagemCors(srcCombateCarregado || urlCombate);
            const r = folhaOlhaParaOutroLado({ canvas: base, x: caixa.x0, y: caixa.y0, w: caixa.x1 - caixa.x0, h: caixa.y1 - caixa.y0 }, combate);
            if (r !== null) espelhar = r;
        } catch (e) { /* sem comparação: usa a lista */ }
        const w = caixa.x1 - caixa.x0, h = caixa.y1 - caixa.y0;
        const urls = [];
        for (let i = 0; i < total; i++) {
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            const ctx = c.getContext('2d');
            if (espelhar) { ctx.translate(w, 0); ctx.scale(-1, 1); }
            ctx.drawImage(base, i * lado + caixa.x0, caixa.y0, w, h, 0, 0, w, h);
            const blob = await new Promise(res => c.toBlob(res, 'image/png'));
            if (!blob) return null;
            urls.push(URL.createObjectURL(blob));
        }
        // Decodifica antes de animar para não piscar.
        await Promise.all(urls.map(u => { const im = new Image(); im.src = u; return im.decode ? im.decode().catch(() => {}) : Promise.resolve(); }));
        return urls;
    })().catch(() => null);
    quadrosMobCache.set(folha.url, promessa);
    promessa.then(r => { if (!r) quadrosMobCache.delete(folha.url); });
    return promessa;
}

function pararAnimacaoMobCombate() {
    const anim = window.__eldoraAnimMobQuadros;
    if (anim) { clearInterval(anim.timer); window.__eldoraAnimMobQuadros = null; }
    const el = document.getElementById('sprite-mob');
    if (el) { el.__eldoraQuadroAnim = false; el.classList.remove('mob-animado-folha'); }
}

async function animarMobCombate(el, urlCombate, srcCombateCarregado) {
    if (!el || combateReduzMovimento()) return;
    const pedido = (window.__eldoraPedidoAnimMob = (window.__eldoraPedidoAnimMob || 0) + 1);
    const urls = await prepararQuadrosMob(urlCombate, srcCombateCarregado);
    if (!urls || pedido !== window.__eldoraPedidoAnimMob) return;
    // Se outra luta trocou a imagem enquanto preparava, não mexe.
    const srcAtual = el.getAttribute('src') || '';
    if (srcCombateCarregado && srcAtual !== srcCombateCarregado && srcAtual !== urlImagemLeveCombate(urlCombate)) return;
    pararAnimacaoMobCombate();
    el.__eldoraQuadroAnim = false;
    el.classList.add('mob-animado-folha');
    el.src = urls[0]; // o 1º quadro realinha a base pelos pés
    let i = 0;
    const timer = setInterval(() => {
        if (!urls.includes(el.getAttribute('src'))) { pararAnimacaoMobCombate(); return; }
        if (document.hidden || !el.offsetParent) return;
        i = (i + 1) % urls.length;
        el.__eldoraQuadroAnim = true; // troca de quadro não realinha a base
        el.src = urls[i];
    }, 170);
    window.__eldoraAnimMobQuadros = { timer, urls };
}

function aplicarFundoLeveCombate(elemento, url) {
    if (!elemento || !url) return Promise.resolve('');
    const leve = urlImagemLeveCombate(url);
    elemento.style.backgroundImage = `url('${leve}')`;
    return carregarImagemLeveCombate(url).then(src => {
        if (src && src !== leve && elemento.style.backgroundImage.indexOf(leve) !== -1) {
            elemento.style.backgroundImage = `url('${src}')`;
        }
        return src;
    }).catch(() => '');
}

// Herói do combate: URL estável (sem horário), para o navegador reaproveitar a imagem.
function urlHeroiCombate() {
    const base = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/classes_costa/";
    const skinMemoria = localStorage.getItem("skinEquipada") || "";
    let skinLimpa = 'aventureiro_m';
    if (skinMemoria && skinMemoria !== "padrao") {
        skinLimpa = skinMemoria.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, '_');
        skinLimpa = skinLimpa.replace('_masculino', '_m').replace('_feminino', '_f');
        if (skinLimpa === 'player') skinLimpa = 'aventureiro_m';
    }
    return `${base}${skinLimpa}.png?v=${ELDORA_VERSAO_ARTE_COMBATE}`;
}

// Baixa antes da luta o fundo da região, o monstro e o herói.
function preloadArteCombate(regiao, monsterId) {
    const tarefas = [];
    const fundo = FUNDOS_ARENAS[regiao];
    if (fundo) tarefas.push(carregarImagemLeveCombate(fundo));
    if (monsterId) {
        const pasta = PASTAS_COMBATE_REGIAO[regiao] || regiao;
        tarefas.push(carregarImagemLeveCombate(`https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/combate/${pasta}/${monsterId}.png`));
    }
    tarefas.push(carregarImagemLeveCombate(urlHeroiCombate()));
    return Promise.allSettled(tarefas);
}
window.preloadArteCombate = preloadArteCombate;

// Os comandos esperam a arte da arena (no máximo 1,5 s).
function travarComandosAteArteCarregar(promessas) {
    const menu = document.getElementById('menu-botoes');
    if (!menu) return;
    if (!document.getElementById('estilo-cmd-carregando-arte')) {
        const estilo = document.createElement('style');
        estilo.id = 'estilo-cmd-carregando-arte';
        estilo.textContent = '#menu-botoes.cmd-carregando-arte{pointer-events:none;opacity:.55;filter:saturate(.6);transition:opacity .2s ease;}';
        document.head.appendChild(estilo);
    }
    const marca = (window.__eldoraTravaArte = (window.__eldoraTravaArte || 0) + 1);
    menu.classList.add('cmd-carregando-arte');
    const liberar = () => {
        if (window.__eldoraTravaArte === marca) menu.classList.remove('cmd-carregando-arte');
    };
    Promise.race([
        Promise.allSettled(promessas),
        new Promise(resolve => setTimeout(resolve, 1500))
    ]).then(liberar);
}

let musicaDeFundoAtual = null;
let sfxEmExecucao = [];

// ==========================================
// BLINDAGEM: IMPEDE CLIQUE VAZAR DO COMBATE PARA O MAPA
// ==========================================
function instalarTravaCliqueCombate() {
    if (window.__travaCliqueCombateInstalada) return;
    window.__travaCliqueCombateInstalada = true;

    const eventos = [
        'click',
        'dblclick',
        'mousedown',
        'mouseup',
        'pointerdown',
        'pointerup',
        'touchstart',
        'touchend',
        'contextmenu',
        'wheel'
    ];

    eventos.forEach(evtNome => {
        document.addEventListener(evtNome, function(evt) {
            const tela = document.getElementById('tela-combate-global');

            const combateAberto =
                tela &&
                tela.style.display !== 'none' &&
                getComputedStyle(tela).display !== 'none';

            if (!combateAberto || evt.target.closest?.('.eldora-dialog')) return;

            const clicouDentroCombate = tela.contains(evt.target);

            // Se o combate está aberto, qualquer clique fora dele é cancelado.
            // Isso impede o mapa/Phaser de receber clique por baixo.
            if (!clicouDentroCombate) {
                evt.preventDefault();
                evt.stopPropagation();
                evt.stopImmediatePropagation();
                return false;
            }
        }, true);
    });
}

let entradaAntesCombate = null;
function travarMapaDuranteCombate(ativo) {
    const cena = window.jogoEldora?.scene?.getScene('MapaScene');
    if (ativo && !entradaAntesCombate && cena?.input) {
        entradaAntesCombate = {cena, mouse:cena.input.enabled, teclado:cena.input.keyboard?.enabled};
        cena.input.enabled = false;
        if (cena.input.keyboard) { cena.input.keyboard.resetKeys?.(); cena.input.keyboard.enabled = false; }
        cena.isMoving = false;
        cena.player?.body?.stop();
    } else if (!ativo && entradaAntesCombate) {
        const anterior = entradaAntesCombate;
        entradaAntesCombate = null;
        anterior.cena.input.enabled = anterior.mouse;
        if (anterior.cena.input.keyboard) { anterior.cena.input.keyboard.resetKeys?.(); anterior.cena.input.keyboard.enabled = anterior.teclado; }
    }
    const tela = document.getElementById('tela-combate-global');
    if (tela && !tela.dataset.eventosIsolados) {
        tela.dataset.eventosIsolados = '1';
        for (const evento of ['click','dblclick','pointerdown','pointerup','pointermove','mousedown','mouseup','touchstart','touchend','touchmove','wheel','keydown','keyup']) tela.addEventListener(evento, e => e.stopPropagation());
    }
    const elementosMapa = [
        document.getElementById('game-container'),
        document.getElementById('phaser-game'),
        document.querySelector('canvas'),
        document.getElementById('hud-moderno'),
        document.getElementById('eldora-party-hud')
    ];

    elementosMapa.forEach(el => {
        if (!el) return;
        el.style.pointerEvents = ativo ? 'none' : '';
    });

    window.combateAbertoBloqueandoMapa = !!ativo;
}

instalarTravaCliqueCombate();
function ocultarUiMapaDuranteCombate() {
    const idsParaOcultar = [
        'btn-abrir-menu',
        'hud-moderno',
        'online-counter',
        'btn-chat-mapa',
        'eldora-party-hud'
    ];

    idsParaOcultar.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;

        el.dataset.displayAntesCombate = el.style.display || '';
        el.style.display = 'none';
        el.style.pointerEvents = 'none';
    });

    document.querySelectorAll('.btn-passe-mapa, .btn-social-mapa').forEach(el => {
        el.dataset.displayAntesCombate = el.style.display || '';
        el.style.display = 'none';
        el.style.pointerEvents = 'none';
    });

    // Janelas do mapa (Diário, guia de objetivo) não ficam por cima da luta.
    const diarioAberto = document.getElementById('modal-diario-quests');
    if (diarioAberto && diarioAberto.style.display && diarioAberto.style.display !== 'none') diarioAberto.style.display = 'none';
    ['guia-jogador', 'guia-seta'].forEach(id => { const guia = document.getElementById(id); if (guia) guia.style.display = 'none'; });

    document.body.classList.add('combate-aberto');
}

function restaurarUiMapaDepoisCombate() {
    const idsParaRestaurar = [
        'btn-abrir-menu',
        'hud-moderno',
        'online-counter',
        'btn-chat-mapa',
        'eldora-party-hud'
    ];

    idsParaRestaurar.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;

        el.style.display = el.dataset.displayAntesCombate || '';
        el.style.pointerEvents = '';
        delete el.dataset.displayAntesCombate;
    });

    document.querySelectorAll('.btn-passe-mapa, .btn-social-mapa').forEach(el => {
        el.style.display = el.dataset.displayAntesCombate || '';
        el.style.pointerEvents = '';
        delete el.dataset.displayAntesCombate;
    });

    document.body.classList.remove('combate-aberto');
}
// ==========================================
// UTILITIES
// ==========================================
function animarCorteVisual(alvoId, cor_brilho) { animarEfeitoVisual(alvoId, 'corte', cor_brilho); }

function animarEfeitoVisual(alvoId, tipoEfeito = 'corte', corExtra = '#fff') {
    const alvo = document.getElementById(alvoId);
    if (!alvo) return;
    const efeito = document.createElement('div');
    
    switch(tipoEfeito) {
        case 'impacto': efeito.className = 'impact-effect'; efeito.style.borderColor = corExtra; break;
        case 'fogo': efeito.className = 'fire-effect'; efeito.style.boxShadow = `0 0 20px ${corExtra}`; break;
        case 'cura': efeito.className = 'heal-effect'; efeito.style.background = `radial-gradient(circle, ${corExtra} 0%, transparent 70%)`; break;
        case 'trevas':
        case 'veneno': efeito.className = 'dark-effect'; efeito.style.background = corExtra; break;
        case 'corte':
        default: efeito.className = 'slash-effect'; efeito.style.boxShadow = `0 0 10px #fff, 0 0 20px ${corExtra}`; break;
    }
    
    // Tamanho do efeito acompanha o boneco (bonecos maiores desde a nova escala).
    const tamanho = Math.max(60, Math.round(alvo.offsetHeight || 0));
    efeito.style.setProperty('--tam', tamanho + 'px');
    efeito.style.left = (alvo.offsetLeft + alvo.offsetWidth / 2) + 'px';
    efeito.style.top = (alvo.offsetTop + alvo.offsetHeight / 2) + 'px';
    alvo.parentElement.appendChild(efeito);
    setTimeout(() => efeito.remove(), 600);

    // Corte: segundo risco cruzado. Cura: partículas verdes subindo.
    if (tipoEfeito === 'corte' || !['impacto', 'fogo', 'cura', 'trevas', 'veneno'].includes(tipoEfeito)) {
        const risco2 = efeito.cloneNode();
        risco2.classList.add('slash-effect-2');
        risco2.style.animationDelay = '0.08s';
        alvo.parentElement.appendChild(risco2);
        setTimeout(() => risco2.remove(), 700);
    } else if (tipoEfeito === 'cura' && !combateReduzMovimento()) {
        for (let i = 0; i < 7; i++) {
            const p = document.createElement('div');
            p.className = 'heal-particle';
            p.style.background = corExtra;
            p.style.color = corExtra;
            p.style.left = (alvo.offsetLeft + alvo.offsetWidth * (0.25 + Math.random() * 0.5)) + 'px';
            p.style.top = (alvo.offsetTop + alvo.offsetHeight * (0.55 + Math.random() * 0.35)) + 'px';
            p.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
            alvo.parentElement.appendChild(p);
            setTimeout(() => p.remove(), 1200);
        }
    }
}

// Evolução visível: tier da classe do herói (1 = classe base). Espelha tier_num de
// modules/game_data/class_evolution.py; classes fora da lista usam tier 1 (sem aura).
// Necromante e as suas evoluções: todas comandam a legião.
const CLASSES_LINHA_NECROMANTE = ["necromante", "ceifador_de_almas", "senhor_dos_mortos", "lich", "arauto_da_praga", "avatar_da_morte"];
const TIERS_CLASSE_ELDORA = {"ceifador_de_almas": 2, "senhor_dos_mortos": 3, "lich": 4, "arauto_da_praga": 5, "avatar_da_morte": 6, "cavaleiro": 2, "templario": 3, "guardiao_divino": 4, "avatar_da_egide": 5, "lenda_divina": 6, "barbaro": 2, "selvagem": 3, "ira_primordial": 4, "avatar_da_calamidade": 5, "deus_da_ira": 6, "franco_atirador": 2, "olho_de_aguia": 3, "atirador_espectral": 4, "o_horizonte_longinquo": 5, "lenda_do_arco": 6, "punho_elemental": 2, "ascendente": 3, "punho_divino": 4, "o_dragao_interior": 5, "lenda_do_punho": 6, "elementalista": 2, "arquimago": 3, "mago_de_batalha": 4, "arcanista_supremo": 5, "aspecto_arcano": 6, "menestrel": 2, "trovador": 3, "mestre_de_concerto": 4, "harmonista": 5, "aspecto_musical": 6, "ladrao_de_sombras": 2, "ninja": 3, "mestre_das_laminas": 4, "ceifador": 5, "aspecto_da_noite": 6, "ronin": 2, "kenshi": 3, "shogunato": 4, "mestre_de_bushido": 5, "aspecto_da_lamina": 6, "clerigo": 2, "sacerdote": 3, "hierofante": 4, "oraculo_celestial": 5, "lenda_da_cura": 6};

function aplicarAuraTierCombate(classe) {
    const arena = document.getElementById('arena-box');
    if (!arena) return;
    for (let t = 2; t <= 6; t++) arena.classList.remove('tier-heroi-' + t);
    const chave = String(classe || '').toLowerCase().trim();
    const tier = TIERS_CLASSE_ELDORA[chave] || 1;
    if (tier >= 2) arena.classList.add('tier-heroi-' + tier);
}

// Entrada da luta: monstro surge na plataforma, herói desliza até a sua (~500 ms).
function animarEntradaCombate() {
    const mob = document.getElementById('sprite-mob');
    const heroi = document.getElementById('sprite-player');
    const reduz = combateReduzMovimento();
    if (mob) {
        mob.animate(reduz ? [{ opacity: 0 }, { opacity: 1 }] : [
            { opacity: 0, transform: 'translate(0, 14%) scale(0.85)', filter: 'brightness(2)' },
            { opacity: 1, transform: 'translate(0, -3%) scale(1.03)', filter: 'brightness(1.2)', offset: 0.7 },
            { opacity: 1, transform: 'translate(0, 0) scale(1)', filter: 'brightness(1)' }
        ], { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
    }
    if (heroi) {
        heroi.animate(reduz ? [{ opacity: 0 }, { opacity: 1 }] : [
            { opacity: 0, transform: 'translate(-45%, 0)' },
            { opacity: 1, transform: 'translate(0, 0)' }
        ], { duration: 480, delay: 80, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' });
    }
}

function combateReduzMovimento() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function larguraArenaCombate(el) {
    const arena = (el && el.closest && el.closest('#arena-box')) || document.getElementById('arena-box');
    const largura = arena ? arena.getBoundingClientRect().width : 0;
    return largura > 0 ? largura : 400;
}

// ==========================================
// PLATAFORMAS: a base de cada lutador segue os pés reais da imagem.
// Cada skin/monstro tem um espaço vazio diferente em volta; medimos o pixel mais baixo
// e o centro dos pés uma vez por imagem (cache) e posicionamos a base ali.
// A base não acompanha investidas nem respiração (fica parada no chão).
// ==========================================
function eldoraMedirPesSprite(img, aoMedir) {
    const src = img && (img.currentSrc || img.src);
    if (!src) return;
    const cache = window.__eldoraPesCache || (window.__eldoraPesCache = {});
    if (cache[src]) { aoMedir(cache[src]); return; }
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
        try {
            const w = Math.max(1, Math.min(im.naturalWidth, 256));
            const h = Math.max(1, Math.round(im.naturalHeight * w / im.naturalWidth));
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(im, 0, 0, w, h);
            const d = ctx.getImageData(0, 0, w, h).data;
            const opaco = (x, y) => d[(y * w + x) * 4 + 3] > 40;
            let base = -1;
            for (let y = h - 1; y >= 0 && base < 0; y--) {
                for (let x = 0; x < w; x++) { if (opaco(x, y)) { base = y; break; } }
            }
            if (base < 0) return;
            // Caixa visível (para o tamanho dos efeitos de habilidade).
            let topo = -1, esq = w, dir = -1;
            for (let y = 0; y < h && topo < 0; y++) for (let x = 0; x < w; x++) if (opaco(x, y)) { topo = y; break; }
            for (let y = Math.max(0, topo); y <= base; y++) for (let x = 0; x < w; x++) if (opaco(x, y)) { if (x < esq) esq = x; if (x > dir) dir = x; }
            const faixa = Math.max(2, Math.round(h * 0.12));
            let minX = w, maxX = -1;
            for (let y = Math.max(0, base - faixa); y <= base; y++) {
                for (let x = 0; x < w; x++) { if (opaco(x, y)) { if (x < minX) minX = x; if (x > maxX) maxX = x; } }
            }
            cache[src] = {
                pesY: (base + 1) / h,
                centroX: maxX >= minX ? (minX + maxX + 1) / 2 / w : 0.5,
                // Largura ocupada perto dos pés (fração da imagem), para dimensionar a base.
                larguraPes: maxX >= minX ? (maxX - minX + 1) / w : 0.6,
                caixa: dir >= esq ? { x0: esq / w, x1: (dir + 1) / w, y0: Math.max(0, topo) / h, y1: (base + 1) / h } : null
            };
            aoMedir(cache[src]);
        } catch (e) { /* imagem sem CORS: mantém a posição padrão do CSS */ }
    };
    im.src = src;
}

function eldoraAlinharPlataforma(spriteId, plataformaId) {
    const img = document.getElementById(spriteId);
    const plat = document.getElementById(plataformaId);
    if (!img || !plat || !img.naturalWidth) return;
    eldoraMedirPesSprite(img, (m) => {
        const arena = img.parentElement;
        if (!arena || !arena.clientWidth || !arena.clientHeight || !img.offsetWidth) return;
        // Limite de tamanho: monstro até 34% da largura e 24% da altura da arena (chefe/elite +10%);
        // herói até 30% da altura. Mede o corpo visível, não a caixa da imagem.
        img.style.removeProperty('height');
        const ehMob = spriteId === 'sprite-mob';
        const extra = ehMob && arena.dataset.inimigoEspecial === '1' ? 1.1 : 1;
        const cx = m.caixa || { x0: 0, x1: 1, y0: 0, y1: 1 };
        const visW = img.offsetWidth * (cx.x1 - cx.x0), visH = img.offsetHeight * (cx.y1 - cx.y0);
        const maxW = arena.clientWidth * (ehMob ? 0.34 : 0.42) * extra;
        const maxH = arena.clientHeight * (ehMob ? 0.24 : 0.30) * extra;
        const fator = Math.min(1, visW ? maxW / visW : 1, visH ? maxH / visH : 1);
        if (fator < 0.999) img.style.setProperty('height', (img.offsetHeight * fator) + 'px', 'important');
        // Linha do chão = posição da base no CSS (guardada uma vez). O boneco desce até os pés
        // tocarem essa linha, para nenhum monstro ficar "flutuando" acima da base.
        if (!plat.dataset.baseBottom) {
            plat.style.bottom = '';
            plat.dataset.baseBottom = String(parseFloat(getComputedStyle(plat).bottom) / arena.clientHeight * 100);
        }
        const baseY = Number(plat.dataset.baseBottom) || 0;
        // Base do tamanho do boneco: ~1,1x a largura dos pés, entre 16% e 46% da arena; altura 30%.
        const larguraPx = Math.min(arena.clientWidth * 0.46, Math.max(arena.clientWidth * 0.16, img.offsetWidth * (m.larguraPes || 0.6) * 1.1));
        const alturaPx = larguraPx * 0.3;
        plat.style.width = (larguraPx / arena.clientWidth * 100) + '%';
        plat.style.paddingBottom = (alturaPx / arena.clientWidth * 100) + '%';
        plat.style.bottom = baseY + '%';
        // Os pés ficam a ~58% da altura da elipse (dentro da base, não na borda de cima).
        const linhaPesPct = baseY - (alturaPx * 0.08) / arena.clientHeight * 100;
        const vazioAbaixoPes = img.offsetHeight * (1 - m.pesY);
        img.style.setProperty('bottom', (linhaPesPct - vazioAbaixoPes / arena.clientHeight * 100) + '%', 'important');
        // offsetLeft ignora transform/scale, então a base não "pula" durante animações.
        const x = img.offsetLeft + img.offsetWidth * m.centroX;
        plat.style.left = (x / arena.clientWidth * 100) + '%';
    });
}

function eldoraAlinharPlataformas() {
    const alinhar = () => {
        eldoraAlinharPlataforma('sprite-player', 'plataforma-player');
        eldoraAlinharPlataforma('sprite-mob', 'plataforma-mob');
    };
    // setTimeout (e não requestAnimationFrame) para também rodar com a aba em segundo plano.
    clearTimeout(window.__eldoraTimerPlataforma);
    window.__eldoraTimerPlataforma = setTimeout(alinhar, 30);
}

(function ligarPlataformasCombate() {
    const ligar = () => {
        ['sprite-player', 'sprite-mob'].forEach((id) => {
            const img = document.getElementById(id);
            if (img && !img.__eldoraPlataforma) {
                img.__eldoraPlataforma = true;
                img.addEventListener('load', () => { if (!img.__eldoraQuadroAnim) eldoraAlinharPlataformas(); });
            }
        });
        const arena = document.getElementById('arena-box');
        if (arena && window.ResizeObserver && !arena.__eldoraPlataforma) {
            arena.__eldoraPlataforma = true;
            new ResizeObserver(eldoraAlinharPlataformas).observe(arena);
        }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();
    window.addEventListener('resize', eldoraAlinharPlataformas);
})();

// tipo: null (dano/cura), 'esquiva' ou 'bloqueio'.
function mostrarNumeroDano(alvoId, valor, critico = false, tipo = null, elemento = null) {
    const alvo = document.getElementById(alvoId);
    const container = alvo ? alvo.parentElement : null;
    if (!alvo || !container) return;
    
    const num = document.createElement('div');
    num.style.textAlign = 'center';
    num.style.lineHeight = '1';
    num.style.whiteSpace = 'nowrap';
    if (critico) {
        const rotulo = document.createElement('div');
        rotulo.textContent = 'CRÍTICO!';
        rotulo.style.fontSize = '0.45em';
        rotulo.style.letterSpacing = '1px';
        rotulo.style.marginBottom = '2px';
        num.appendChild(rotulo);
    }
    const textoValor = document.createElement('div');
    textoValor.textContent = valor;
    num.appendChild(textoValor);
    
    num.style.position = 'absolute';
    num.style.zIndex = '999';
    num.style.pointerEvents = 'none';
    num.style.fontFamily = "'Cinzel', 'Impact', sans-serif"; 
    num.style.fontWeight = '900';
    
    num.style.fontSize = critico ? '38px' : tipo ? '20px' : '24px'; 
    const ehCuraVisual = String(valor).trim().startsWith('+');
    num.style.color = tipo === 'esquiva' ? '#cbd5e1'
        : tipo === 'bloqueio' ? '#7dd3fc'
        : ehCuraVisual ? '#4ade80' : critico ? (alvoId === 'sprite-player' ? '#ff6b6b' : '#f1c40f')
        : (elemento && CORES_ELEMENTO[elemento]) ? CORES_ELEMENTO[elemento]
        : (alvoId === 'sprite-player' ? '#ff4757' : '#ffffff');
    num.style.textShadow = '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 6px 10px rgba(0,0,0,0.8)';
    
    const alvoRect = alvo.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    // O número sobe para dentro da arena e fica a 40 px das bordas (nunca é cortado).
    const margem = 40;
    const direcao = alvoId === 'sprite-player' ? 1 : -1;
    const desvioX = (Math.random() * 50 + 20) * direcao;
    const desvioY = - (Math.random() * 40 + 60);
    const limitar = (v, min, max) => Math.min(Math.max(v, min), Math.max(min, max));
    const posX = limitar((alvoRect.left - containerRect.left) + (alvoRect.width / 2),
        margem - Math.min(desvioX, 0), containerRect.width - margem - Math.max(desvioX, 0));
    const posY = limitar((alvoRect.top - containerRect.top) + (alvoRect.height / 2),
        margem - desvioY + 15, containerRect.height - margem);
    
    num.style.left = posX + 'px';
    num.style.top = posY + 'px';
    
    container.appendChild(num);

    num.animate([
        { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0, offset: 0 },
        { transform: `translate(calc(-50% + ${desvioX * 0.2}px), calc(-50% - 20px)) scale(${critico ? 1.5 : 1.2})`, opacity: 1, offset: 0.15 },
        { transform: `translate(calc(-50% + ${desvioX}px), calc(-50% + ${desvioY}px)) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translate(calc(-50% + ${desvioX}px), calc(-50% + ${desvioY - 15}px)) scale(0.9)`, opacity: 0, offset: 1 }
    ], {
        duration: critico ? 1100 : 900, 
        easing: 'cubic-bezier(0.25, 1, 0.5, 1)', 
        fill: 'forwards'
    });

    setTimeout(() => num.remove(), critico ? 1100 : 900);
}

// ==========================================
// AVISO DE VIDA BAIXA (borda vermelha pulsando e selo no HUD do herói)
// ==========================================
function eldoraEstiloBarrasCombate() {
    if (document.getElementById('estilo-barras-combate')) return;
    const estilo = document.createElement('style');
    estilo.id = 'estilo-barras-combate';
    estilo.textContent = `
#aviso-vida-baixa{position:absolute;inset:0;pointer-events:none;z-index:19;opacity:0;transition:opacity .35s ease;
  background:radial-gradient(ellipse at center,rgba(127,29,29,0) 55%,rgba(185,28,28,.55) 85%,rgba(220,38,38,.85) 100%);}
#arena-box.vida-baixa #aviso-vida-baixa{opacity:.6;animation:eldoraPulsoVida 1.8s ease-in-out infinite;}
#arena-box.vida-critica #aviso-vida-baixa{animation-duration:.95s;}
@keyframes eldoraPulsoVida{0%,100%{opacity:.35}50%{opacity:.85}}
#tela-combate-global #arena-box.vida-baixa #bar-hp-player{background:linear-gradient(90deg,#991b1b,#f87171) !important;box-shadow:0 0 9px rgba(248,113,113,.65) !important;animation:eldoraPulsoBarra 1.2s ease-in-out infinite;}
@keyframes eldoraPulsoBarra{0%,100%{filter:brightness(1)}50%{filter:brightness(1.45)}}
#tela-combate-global #arena-box.vida-baixa #hud-jogador::after{content:'VIDA BAIXA';position:absolute;top:-21px;right:2px;padding:2px 7px;border:1px solid #f87171;border-radius:6px;
  background:rgba(127,29,29,.88);color:#fee2e2;font:800 9px/1.3 'Segoe UI',Arial,sans-serif;letter-spacing:1px;text-shadow:0 1px 2px #000;pointer-events:none;}
#tela-combate-global #arena-box.vida-critica #hud-jogador::after{content:'VIDA CRÍTICA';background:rgba(185,28,28,.95);}
#tela-combate-global #bar-hp-mob.barra-desconhecida{background:linear-gradient(90deg,#475569,#94a3b8) !important;}
#tela-combate-global #hud-nome-mob.nome-longo{letter-spacing:.2px !important;font-size:9px !important;}
@media (prefers-reduced-motion: reduce){
  #arena-box.vida-baixa #aviso-vida-baixa{animation:none;opacity:.55;}
  #tela-combate-global #arena-box.vida-baixa #bar-hp-player{animation:none;}
}`;
    document.head.appendChild(estilo);
}

function eldoraAvisoVidaBaixa(porcentagem) {
    const arena = document.getElementById('arena-box');
    if (!arena) return;
    eldoraEstiloBarrasCombate();
    if (!document.getElementById('aviso-vida-baixa')) {
        const aviso = document.createElement('div');
        aviso.id = 'aviso-vida-baixa';
        aviso.setAttribute('aria-hidden', 'true');
        arena.appendChild(aviso);
    }
    const pct = Math.max(0, Math.min(100, Number(porcentagem) || 0));
    arena.classList.toggle('vida-baixa', pct > 0 && pct <= 30);
    arena.classList.toggle('vida-critica', pct > 0 && pct <= 15);
}

function atualizarVisualBarra(elementId, atual, maximo, isMana = false) {
    const barra = document.getElementById(elementId);
    if (!barra) return;

    let vAtual = Number(atual) || 0;
    let vMaximo = Number(maximo); 
    
    let porcentagem = vMaximo > 0 ? (vAtual / vMaximo) * 100 : 0;
    
    // ==========================================
    // 🔒 MISTÉRIO DO BESTIÁRIO: CENSURAR BARRA
    // ==========================================
    let isMobNivelZero = (elementId === 'bar-hp-mob' && window.dadosCombateAtual && window.dadosCombateAtual.nivelConhecimento === 0);
    
    if (isMobNivelZero) {
        // Criatura desconhecida: a barra desce (só a proporção), os números continuam ocultos.
        barra.style.width = Math.max(0, Math.min(100, porcentagem)) + '%';
        barra.style.backgroundColor = '#64748b'; // Cor neutra
        barra.classList.add('barra-desconhecida');
    } else {
        barra.style.width = Math.min(100, porcentagem) + '%';
        if (elementId === 'bar-hp-mob') { barra.style.backgroundColor = ''; barra.classList.remove('barra-desconhecida'); } // Restaura a cor vermelha original
    }

    if (elementId === 'bar-hp-player' && !isMana && vMaximo > 0) eldoraAvisoVidaBaixa(porcentagem);

    // Rastro branco: a parte perdida fica clara e some devagar (só vida, não mana).
    if (!isMana && (elementId === 'bar-hp-mob' || elementId === 'bar-hp-player')) {
        eldoraRastroBarra(barra, Math.max(0, Math.min(100, porcentagem)));
    }

    const textId = elementId.replace('bar-', 'val-');
    const textoElemento = document.getElementById(textId);
    if (textoElemento) {
        if (isMobNivelZero) {
            textoElemento.innerText = `??? / ???`;
        } else {
            textoElemento.innerText = `${Math.floor(vAtual)}/${vMaximo}`;
        }
    }
}

function eldoraRastroBarra(barra, novaLargura) {
    const trilho = barra.parentElement;
    if (!trilho) return;
    let rastro = null;
    for (const filho of trilho.children) { if (filho.classList && filho.classList.contains('barra-rastro')) { rastro = filho; break; } }
    if (!rastro) {
        rastro = document.createElement('div');
        rastro.className = 'barra-rastro';
        rastro.style.width = novaLargura + '%';
        trilho.insertBefore(rastro, barra);
        barra.__eldoraLarguraAnterior = novaLargura;
        return;
    }
    const anterior = typeof barra.__eldoraLarguraAnterior === 'number' ? barra.__eldoraLarguraAnterior : novaLargura;
    barra.__eldoraLarguraAnterior = novaLargura;
    if (novaLargura >= anterior) {
        // Cura ou nova luta: o rastro acompanha na hora.
        rastro.style.transition = 'none';
        rastro.style.width = novaLargura + '%';
        void rastro.offsetWidth;
        rastro.style.transition = '';
        return;
    }
    // Dano: o rastro fica no valor antigo e desce depois de ~400 ms (transição no CSS).
    rastro.style.width = novaLargura + '%';
}

async function avisarProntoCombateGrupo() {
    if (!window.salaCombateGrupoAtual || !window.dadosCombateAtual) return;

    const charId = localStorage.getItem("jogadorEldoraID");
    if (!charId) return;

    try {
        const res = await fetch('/api/combate/grupo/pronto', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: charId,
                sala_id: window.salaCombateGrupoAtual
            })
        });

        const dados = await res.json();

        if (dados && dados.sala) {
            aplicarEstadoCombateGrupo(dados, "grupoPronto");
        }

    } catch (e) {
        console.warn("Erro ao avisar pronto no combate de grupo:", e);
    }
}

// ==========================================
// INICIAR COMBATE (DOM MANIPULATION) 
// ==========================================
const imagensMobEmPreload = new Map();

function preloadImagemCombate(url) {
    if (!url) return Promise.reject(new Error("URL de imagem ausente."));
    if (imagensMobEmPreload.has(url)) return imagensMobEmPreload.get(url);

    const carregamento = new Promise((resolve, reject) => {
        const imagem = new Image();
        const timeout = setTimeout(() => {
            imagem.src = "";
            reject(new Error("Tempo limite ao carregar a imagem do mob."));
        }, 15000);

        imagem.onload = () => {
            clearTimeout(timeout);
            if (imagem.naturalWidth > 0) resolve(true);
            else reject(new Error("A imagem carregada está vazia."));
        };
        imagem.onerror = () => {
            clearTimeout(timeout);
            reject(new Error("Falha ao carregar a imagem do mob."));
        };
        imagem.src = url;
    });

    imagensMobEmPreload.set(url, carregamento);
    carregamento.catch(() => imagensMobEmPreload.delete(url));
    return carregamento;
}
window.preloadImagemCombate = preloadImagemCombate;

window.iniciarCacadaApp = async function(spawnId, opcoesGrupo = {}) {
    const inicioCombateMs = performance.now();
    await window.fecharOficinaRunasParaCombate?.();
    // ==========================================
    // 🛡️ TRAVA ANTI-CLIQUE FANTASMA 🛡️
    // ==========================================
    const telaGlobal = document.getElementById('tela-combate-global');

    if (
        telaGlobal &&
        telaGlobal.style.display === 'flex'
    ) {
        console.warn(
            "⛔ Clique fantasma bloqueado! " +
            "A arena já está em uso."
        );

        return;
    }


    // =====================================================
    // ⚔️ NOVA BATALHA SOLO = ESTADO DE TURNO LIMPO
    // =====================================================

    const ehCombateGrupo =
        opcoesGrupo.modoGrupo === true ||
        !!opcoesGrupo.salaId;

    if (!ehCombateGrupo) {

        window.bloqueioDeTurno = false;

        // Segurança contra qualquer resíduo de uma sala anterior.
        window.salaCombateGrupoAtual = null;
        window.estadoCombateGrupoAtual = null;


        // Segurança visual:
        // caso algum botão tenha sido desativado anteriormente.
        const menuBotoes =
            document.getElementById(
                'menu-botoes'
            );

        if (menuBotoes) {

            menuBotoes
                .querySelectorAll('button')
                .forEach(btn => {

                    btn.disabled = false;

                    btn.style.pointerEvents =
                        'auto';

                    btn.style.opacity =
                        '1';
                });
        }
    }


    try {
        if (musicaDeFundoAtual) {
            musicaDeFundoAtual.pause(); 
            musicaDeFundoAtual.currentTime = 0; 
            musicaDeFundoAtual = null;
        }

        if (!telaGlobal) {
            window.avisoEldora("ERRO HTML: A tela 'tela-combate-global' sumiu do index.html!");
            return;
        }
        
        telaGlobal.style.display = 'flex';
        telaGlobal.style.position = 'fixed';
        telaGlobal.style.top = '0';   
        telaGlobal.style.left = '0';  
        telaGlobal.style.zIndex = '99999';
        telaGlobal.style.backgroundColor = 'rgba(2, 6, 23, 0.95)';
        // Blindagem total da tela de combate
        telaGlobal.style.right = '0';
        telaGlobal.style.bottom = '0';
        telaGlobal.style.width = '100vw';
        telaGlobal.style.height = '100vh';
        telaGlobal.style.pointerEvents = 'auto';
        telaGlobal.style.overflow = 'hidden';
        // Esconde menu global, passe, chat, online e HUD enquanto luta
        ocultarUiMapaDuranteCombate();

        // Impede o mapa por baixo de receber clique enquanto o combate está aberto
        travarMapaDuranteCombate(true);

        // Impede o mapa por baixo de receber clique enquanto o combate está aberto
        travarMapaDuranteCombate(true);
        
        const hudMapa = document.getElementById('hud-moderno');
        if (hudMapa) hudMapa.style.display = 'none';

        document.getElementById('combate-loading').style.display = 'flex';
        const btnMute = document.getElementById('btn-mute-global');
        if (btnMute) btnMute.style.display = 'none';
        
        const partyHud = document.getElementById('eldora-party-hud');
        if (partyHud) partyHud.style.display = 'none';

        document.getElementById('combate-arena').style.display = 'none';

        const mobInicial = opcoesGrupo.mobData || {};
        const ehCaravana = mobInicial.quest_event_id === 'q3_varek_provacao';
        if (ehCaravana) {
            const idMob = mobInicial.monster_id || 'goblin_batedor';
            const pastaMob = mobInicial.asset_region || 'floresta';
            const imagemEvento = `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/combate/${pastaMob}/${idMob}.png`;
            try {
                await preloadImagemCombate(imagemEvento);
            } catch (erroImagem) {
                console.warn("Não foi possível preparar a imagem do evento da caravana:", erroImagem);
                window.avisoEldora("A imagem do Goblin Batedor não carregou. O combate não foi iniciado; tente novamente quando a conexão estiver estável.");
                if (typeof sairDaArena === 'function') sairDaArena(true);
                return;
            }
        }
        
        const charId = localStorage.getItem("jogadorEldoraID");
        if (!charId) {
            window.avisoEldora("ERRO: ID do jogador não encontrado na memória!");
            return;
        }

        // O perfil já foi carregado antes de abrir o mapa. A resposta do
        // combate traz o loadout atualizado para evitar uma segunda chamada
        // completa de perfil e outro cálculo de atributos antes da arena.
        const inicioRequisicaoMs = performance.now();
        const res = await fetch('/api/combate/iniciar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: charId,
                spawn_id: spawnId,
                sala_id: opcoesGrupo.salaId || null,
                modo_grupo: opcoesGrupo.modoGrupo || false,
                auto_cacada: opcoesGrupo.autoCacada === true
            })
        });
        const tempoInicioApiMs = Math.round(performance.now() - inicioRequisicaoMs);
        const tempoInicioServidorMs = Number(res.headers.get("Server-Timing")?.match(/dur=([\d.]+)/)?.[1]);
        console.info(
            `[COMBATE] iniciar API: ${tempoInicioApiMs} ms de resposta` +
            (Number.isFinite(tempoInicioServidorMs) ? `; servidor ${Math.round(tempoInicioServidorMs)} ms.` : ".")
        );
        
        if (!res.ok) throw new Error(`Servidor recusou a conexão (Erro HTTP ${res.status}).`);
        const dados = await res.json();
        console.info(`[COMBATE] arena pronta em ${Math.round(performance.now() - inicioCombateMs)} ms desde o clique.`);

        if (dados.erro) {
            window.avisoEldora("AVISO DO SERVIDOR: " + dados.erro);
            if(typeof sairDaArena === 'function') sairDaArena(true);
            return;
        }

        if (window.AudioManager) {
            window.AudioManager.tocarMusica('bgm_batalha');
        }

        const est = dados.estado;
        const perfilAnterior = window.perfilDadosGlobais || {};
        const skillsDesbloqueadas =
            est.skills_desbloqueadas ??
            est.skills ??
            perfilAnterior.skills_desbloqueadas ??
            perfilAnterior.skills ??
            {};
        const skillsEquipadas =
            est.skills_equipadas ??
            est.equipped_skills ??
            perfilAnterior.skills_equipadas ??
            perfilAnterior.equipped_skills ??
            {};
        window.perfilDadosGlobais = {
            ...perfilAnterior,
            skills: skillsDesbloqueadas,
            skills_desbloqueadas: skillsDesbloqueadas,
            skills_equipadas: skillsEquipadas,
            equipped_skills: skillsEquipadas,
            database_skills:
                est.database_skills ??
                perfilAnterior.database_skills ??
                perfilAnterior.skills_database ??
                {},
            cooldowns: {}
        };

        const bgArena = (typeof FUNDOS_ARENAS !== 'undefined' && FUNDOS_ARENAS[est.regiao]) ? FUNDOS_ARENAS[est.regiao] : "https://placehold.co/600x400/111/222?text=Arena+Desconhecida";
        
        // ==========================================
        // 1. DEFINIÇÃO DA SKIN DO JOGADOR
        // ==========================================
        const LINK_BASE_GITHUB = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/";
        const urlSpritePlayer = urlHeroiCombate();

        // ==========================================
        // 2. PREENCHENDO OS DADOS DO COMBATE E BESTIÁRIO
        // ==========================================
        window.dadosCombateAtual = {
            spawnId: spawnId,
            mobNome: est.mob_nome,
            playerHpMax: est.player_stats.max_hp, 
            playerMpMax: est.player_stats.max_mana, 
            mobHpMax: est.monster_stats.max_hp,
            mobHpAtual: est.monster_hp,
            playerHpAtual: est.player_hp, 
            playerMpAtual: est.player_mp,
            
            // 👉 VARIÁVEIS DO BESTIÁRIO:
            nivelConhecimento: est.nivel_conhecimento,
            abatesBestiario: est.abates_bestiario,
            monsterStats: est.monster_stats
        };
        limparHistoricoLogCombate(String(spawnId || "cacada"));
        registrarEventoLogCombate({
            actor: "Sistema",
            title: "Combate iniciado",
            detail: `Encontro contra ${est.mob_nome || "um inimigo"}.`,
            tone: "event"
        });

        // ==========================================
        // 📖 INJETANDO O HUD DO BESTIÁRIO (CORRIGIDO)
        // ==========================================
        let hudBestiario = document.getElementById('bestiario-mob-hud');
        if (hudBestiario) {
            hudBestiario.remove(); // Limpa o antigo para não bugar a tela
        }
        
        hudBestiario = document.createElement('div');
        hudBestiario.id = 'bestiario-mob-hud';
        hudBestiario.className = "bestiario-mob-hud";
        
        const caixaVidaMob = document.getElementById('val-hp-mob');
        if (caixaVidaMob && caixaVidaMob.parentElement) {
            // Garante que o contêiner da barra seja a "âncora" do posicionamento
            caixaVidaMob.parentElement.style.position = 'relative';
            caixaVidaMob.parentElement.appendChild(hudBestiario);
        }

        const nivelC = est.nivel_conhecimento || 0;
        const abates = est.abates_bestiario || 0;
        
        if (nivelC === 0) {
            hudBestiario.innerHTML = `<span class="bestiario-mob-note">Atributos ocultos</span>`;
        } else if (nivelC === 1) {
            const faltam = Math.max(0, 10 - abates);
            hudBestiario.innerHTML = `<span class="bestiario-mob-note">${faltam} abates para revelar atributos</span>`;
        } else if (nivelC >= 2) {
            const maestriaHtml = nivelC === 3
                ? `<span class="bestiario-mob-mastered" title="Alvo dominado: +5% de dano">♛ +5% dano</span>`
                : '';
            hudBestiario.innerHTML = `
                ${maestriaHtml}
                <div class="bestiario-mob-stats" aria-label="Atributos do inimigo">
                    <span title="Ataque">⚔ ${est.monster_stats.attack}</span>
                    <span title="Defesa">🛡 ${est.monster_stats.defense}</span>
                    <span title="Agilidade">🏃 ${est.monster_stats.initiative}</span>
                    <span title="Sorte">🍀 ${est.monster_stats.luck}</span>
                </div>
            `;
        }

        if (typeof atualizarVisualBarra === 'function') {
            atualizarVisualBarra('bar-mp-player', est.player_mp, est.player_stats.max_mana, true);
            atualizarVisualBarra('bar-hp-mob', est.monster_hp, est.monster_stats.max_hp);
            atualizarVisualBarra('bar-hp-player', est.player_hp, est.player_stats.max_hp);
        }
        // ==========================================
        // 3. ATUALIZANDO O VISUAL DA TELA E EMBOSCADA
        // ==========================================
        const promessaFundoArena = aplicarFundoLeveCombate(document.getElementById('arena-box'), bgArena);
        document.getElementById('arena-box').style.backgroundSize = 'contain';
        document.getElementById('arena-box').style.backgroundPosition = 'center';
        document.getElementById('arena-box').style.backgroundRepeat = 'no-repeat';
        // Bosque depois da muralha: usar novo PNG na Pradaria Inicial quando disponível.
        // Até o arquivo ser publicado em static-img, manter o cenário antigo (sem tela vazia).
        const arenaBoxElemento = document.getElementById('arena-box');
        const requisicaoFundo = (window.__eldoraRequisicaoFundo = (window.__eldoraRequisicaoFundo || 0) + 1);
        arenaBoxElemento.classList.remove('arena-bosque-muralha');
        if (est.regiao === 'pradaria_inicial') {
            const urlBosque = `${LINK_FUNDOS}bosque_depois_muralha.png`;
            const imagemBosque = new Image();
            imagemBosque.onload = () => {
                if (window.__eldoraRequisicaoFundo !== requisicaoFundo) return;
                arenaBoxElemento.style.backgroundImage = `url('${urlBosque}')`;
                arenaBoxElemento.classList.add('arena-bosque-muralha');
            };
            imagemBosque.onerror = () => {
                if (window.__eldoraRequisicaoFundo === requisicaoFundo) {
                    console.info('[COMBATE] Fundo novo do bosque ainda não encontrado; usando pradaria.png.');
                }
            };
            imagemBosque.src = urlBosque;
        }
        document.getElementById('hud-nome-mob').innerText = est.mob_nome;
        document.getElementById('hud-nome-mob').classList.toggle('nome-longo', String(est.mob_nome || '').length > 16);
        document.getElementById('hud-lvl-mob').innerText = `LV.${est.monster_level || '??'}`;
        document.getElementById('hud-lvl-player').innerText = `LV.${est.player_level || '??'}`;
        
        const promessaHeroiArena = aplicarImagemLeveCombate(document.getElementById('sprite-player'), urlSpritePlayer);
        // Cada luta começa sem legião; a do Necromante já baixa a arte dos esqueletos.
        if (window.LegiaoNecro) {
            if (window.LegiaoNecro.usarPalco) window.LegiaoNecro.usarPalco(null);
            window.LegiaoNecro.limpar();
            if (CLASSES_LINHA_NECROMANTE.includes(String(est.classe_player || '').toLowerCase())) {
                window.LegiaoNecro.preparar();
                // Legião permanente: os esqueletos salvos entram na luta já de pé.
                const legiaoSalva = Array.isArray(est.legiao_necro) ? est.legiao_necro : [];
                if (legiaoSalva.length) {
                    promessaHeroiArena.catch(() => null).then(async () => {
                        await window.LegiaoNecro.invocar(legiaoSalva.length, false);
                        if (window.LegiaoNecro.vidas) window.LegiaoNecro.vidas(legiaoSalva);
                    });
                }
            }
        }
        pararAnimacaoMobCombate();
        const promessaMobArena = aplicarImagemLeveCombate(document.getElementById('sprite-mob'), est.mob_img);
        promessaMobArena.then(src => animarMobCombate(document.getElementById('sprite-mob'), est.mob_img, src)).catch(() => {});
        travarComandosAteArteCarregar([promessaFundoArena, promessaHeroiArena, promessaMobArena]);
        document.getElementById('sprite-mob').classList.toggle('mob-corrompido', est.is_corrupted === true);
        
        if (window.__eldoraAnimMorteMob) { window.__eldoraAnimMorteMob.cancel(); window.__eldoraAnimMorteMob = null; }
        document.getElementById('sprite-mob').style.opacity = "1";
        document.getElementById('sprite-player').style.opacity = "1";
        document.getElementById('sprite-mob').style.transform = "translate(0, 0)";
        document.getElementById('sprite-player').style.transform = "translate(0, 0)";
        document.querySelectorAll('#arena-box .painel-vitoria, .vitoria-overlay').forEach(e => e.remove());
        aplicarAuraTierCombate(est.classe_player);
        try {
            const pSk = window.perfilDadosGlobais || {};
            const dbSk = pSk.database_skills || {};
            const equipadas = Array.isArray(pSk.equipped_skills) ? pSk.equipped_skills : Object.keys(dbSk);
            window.__eldoraFolhasCarregadas = window.__eldoraFolhasCarregadas || {};
            equipadas.slice(0, 12).forEach(id => {
                const efeito = dbSk[id] && dbSk[id].anim_effect;
                if (efeito && !window.__eldoraFolhasCarregadas[efeito]) {
                    const pre = new Image();
                    pre.src = `https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/efeitos/${efeito}.png`;
                    window.__eldoraFolhasCarregadas[efeito] = pre;
                }
            });
        } catch (e) {}
        const nomeHeroiEl = document.getElementById('hud-nome-heroi');
        if (nomeHeroiEl) {
            const pNome = window.perfilDadosGlobais || {};
            nomeHeroiEl.textContent = String(pNome.nome || pNome.character_name || pNome.name || 'Herói');
        }
        animarEntradaCombate();
        document.getElementById('arena-box').dataset.inimigoEspecial = (est.boss || est.dungeon_boss || est.is_elite) ? '1' : '';
        if (est.boss || est.dungeon_boss || est.is_elite || est.is_corrupted) {
            mostrarCartaoChefe(est.mob_nome, est.boss || est.dungeon_boss ? 'CHEFE' : est.is_elite ? 'ELITE' : 'CORROMPIDO', est.monster_level);
        }

        // 💥 LÓGICA DE EMBOSCADA (TREMER TELA E LOG VERMELHO)
        if (est.ambush_log) {
            registrarEventoLogCombate({
                actor: "Sistema",
                title: "Emboscada",
                detail: `${est.ambush_log} Você foi pego de surpresa!`,
                tone: "warning"
            });
            
            // Injeta o CSS do tremor mágico se não existir
            if (!document.getElementById('shake-style')) {
                const style = document.createElement('style');
                style.id = 'shake-style';
                style.innerHTML = `@keyframes shake-hard { 0% { transform: translate(1px, 1px) rotate(0deg); } 10% { transform: translate(-1px, -2px) rotate(-1deg); } 20% { transform: translate(-3px, 0px) rotate(1deg); } 30% { transform: translate(3px, 2px) rotate(0deg); } 40% { transform: translate(1px, -1px) rotate(1deg); } 50% { transform: translate(-1px, 2px) rotate(-1deg); } 60% { transform: translate(-3px, 1px) rotate(0deg); } 70% { transform: translate(3px, 1px) rotate(-1deg); } 80% { transform: translate(-1px, -1px) rotate(1deg); } 90% { transform: translate(1px, 2px) rotate(0deg); } 100% { transform: translate(1px, -2px) rotate(-1deg); } } .shake-hard { animation: shake-hard 0.4s; border: 2px solid #ef4444 !important; box-shadow: inset 0 0 40px rgba(239, 68, 68, 0.8) !important; }`;
                document.head.appendChild(style);
            }
            
            // Faz a arena toda tremer violentamente por meio segundo
            const arena = document.getElementById('arena-box');
            arena.classList.add('shake-hard');
            setTimeout(() => arena.classList.remove('shake-hard'), 450);
            
        } else {
            registrarEventoLogCombate({
                actor: "Sistema",
                title: "Inimigo apareceu",
                detail: `${est.mob_nome || "Um inimigo"} apareceu. O que você vai fazer?`,
                tone: "event"
            });
        }

        document.getElementById('botoes-fim-batalha').style.display = 'none';
        document.getElementById('menu-botoes').style.display = 'grid'; document.getElementById('menu-botoes').classList.remove('cmd-resolvendo');
        if (!dados.grupo) definirFaseLogCombate("Sua vez");
    
        document.getElementById('combate-loading').style.display = 'none';
        document.getElementById('combate-arena').style.display = 'flex';
        
        document.getElementById('combate-loading').style.display = 'none';
        document.getElementById('combate-arena').style.display = 'flex';

        if (dados.grupo && dados.sala_id) {
            window.salaCombateGrupoAtual = dados.sala_id;
            window.estadoCombateGrupoAtual = dados.sala || null;
            renderizarGrupoCombate(window.estadoCombateGrupoAtual);
            atualizarControleTurnoGrupo(window.estadoCombateGrupoAtual);

            // Só marca pronto depois que a arena já carregou na tela.
            avisarProntoCombateGrupo();
        }

        // 🤖 AUTO COMBATE
        // Só liga quando a batalha veio da Auto Caçada e não é grupo.
        if (
            opcoesGrupo.autoCacada === true &&
            !opcoesGrupo.modoGrupo &&
            !dados.grupo &&
            typeof window.iniciarAutoCombateCacada === "function"
        ) {
            window.iniciarAutoCombateCacada();
        }

    } catch(e) {

        window.avisoEldora("🚨 CRASH NO JAVASCRIPT: " + e.message);
        if(typeof sairDaArena === 'function') sairDaArena(true);
    }
}

// ==========================================
// EXECUTAR TURNO E LOGS
// ==========================================
window.bloqueioDeTurno = false;

// ==========================================
// 🤖 AUTO COMBATE DA AUTO CAÇADA
// Etapa 1: apenas ataque básico.
// Não usa skill e ainda não usa poção.
// ==========================================
window.autoCombateCacadaAtivo = false;
window.autoCombateCacadaTimer = null;

function autoCacadaMapaAindaLigada() {
    try {
        if (!window.jogoEldora) return false;

        const cenaMapa = window.jogoEldora.scene.getScene("MapaScene");

        return !!(
            cenaMapa &&
            cenaMapa.motorCacada &&
            cenaMapa.motorCacada.autoCacadaAtiva
        );
    } catch (e) {
        return false;
    }
}

function combateAutoCacadaAberto() {
    const tela = document.getElementById("tela-combate-global");
    const arena = document.getElementById("combate-arena");

    const telaAberta =
        tela &&
        tela.style.display !== "none" &&
        getComputedStyle(tela).display !== "none";

    const arenaAberta =
        arena &&
        arena.style.display !== "none" &&
        getComputedStyle(arena).display !== "none";

    return !!(telaAberta && arenaAberta);
}

function escolherPocaoCuraAutoCacada() {
    const p = window.perfilDadosGlobais || {};
    let inventarioBruto = p.inventory || p.inventario || {};

    if (typeof inventarioBruto === "string") {
        try {
            inventarioBruto = JSON.parse(inventarioBruto);
        } catch (e) {
            inventarioBruto = {};
        }
    }

    let itensArray = [];

    if (Array.isArray(inventarioBruto)) {
        itensArray = inventarioBruto;
    } else {
        itensArray = Object.entries(inventarioBruto).map(([id, valor]) => {
            if (valor && typeof valor === "object") {
                return { id, ...valor };
            }

            return {
                id,
                quantity: valor
            };
        });
    }

    const pocoes = itensArray
        .map(item => {
            const itemId = String(item.id || item.item_id || item.base_id || "").trim();

            const qtd = Number(
                item.quantity ??
                item.qtd ??
                item.quantidade ??
                item.amount ??
                0
            );

            if (!itemId.startsWith("pocao_cura")) return null;
            if (qtd <= 0) return null;

            let prioridade = 1;

            const idLower = itemId.toLowerCase();

            if (idLower.includes("suprema") || idLower.includes("lendaria")) prioridade = 6;
            else if (idLower.includes("maior") || idLower.includes("grande")) prioridade = 5;
            else if (idLower.includes("media") || idLower.includes("média")) prioridade = 4;
            else if (idLower.includes("pequena") || idLower.includes("menor")) prioridade = 3;

            const nomeExibicao = item.nome || item.name ||
                itemId
                    .replace(/_/g, " ")
                    .replace(/\b\w/g, letra => letra.toUpperCase())
                    .replace("Pocao", "Poção")
                    .replace("Media", "Média");

            return {
                id: itemId,
                nome: nomeExibicao,
                qtd,
                prioridade
            };
        })
        .filter(Boolean)
        .sort((a, b) => b.prioridade - a.prioridade);

    return pocoes.length > 0 ? pocoes[0] : null;
}

function pararAutoFarmPorFaltaDePocao() {
    window.pararAutoCombateCacada("sem poção de cura");

    try {
        if (window.jogoEldora) {
            const cenaMapa = window.jogoEldora.scene.getScene("MapaScene");

            if (
                cenaMapa &&
                cenaMapa.motorCacada &&
                typeof cenaMapa.motorCacada.pararAutoCacada === "function"
            ) {
                cenaMapa.motorCacada.pararAutoCacada("sem poção de cura", false);
            }
        }
    } catch (e) {
        console.warn("Erro ao parar Auto Caçada por falta de poção:", e);
    }

    const log1 = document.getElementById("log-texto-1");
    const log2 = document.getElementById("log-texto-2");

    if (log1) {
        log1.innerHTML = `<span style="color:#ef4444;">🧪 Auto Farm pausado: sem poção de cura.</span>`;
    }

    if (log2) {
        log2.innerText = "Seu HP está crítico. Assuma o controle manualmente.";
    }
}

window.pararAutoCombateCacada = function(motivo = "cancelado") {

    window.autoCombateCacadaAtivo = false;

    if (window.autoCombateCacadaTimer) {
        clearTimeout(window.autoCombateCacadaTimer);
        window.autoCombateCacadaTimer = null;
    }

    console.log("🛑 [AUTO COMBATE] Parado:", motivo);
};

window.agendarAutoCombateCacada = function(origem = "agendado") {
    if (window.autoCombateCacadaTimer) {
        clearTimeout(window.autoCombateCacadaTimer);
        window.autoCombateCacadaTimer = null;
    }

    window.autoCombateCacadaTimer = setTimeout(() => {
        if (!window.autoCombateCacadaAtivo) return;

        if (!autoCacadaMapaAindaLigada()) {
            window.pararAutoCombateCacada("Auto Caçada desligada no mapa");
            return;
        }

        // Segurança: não roda em grupo, raid ou invasão.
        if (window.salaCombateGrupoAtual || window.estadoCombateGrupoAtual || window.raidInvasaoAtual) {
            window.pararAutoCombateCacada("modo incompatível com Auto Combate");
            return;
        }

        if (!combateAutoCacadaAberto()) {
            window.agendarAutoCombateCacada("aguardando arena abrir");
            return;
        }

        if (!window.dadosCombateAtual) {
            window.agendarAutoCombateCacada("aguardando dados do combate");
            return;
        }

        const hpPlayer = Number(window.dadosCombateAtual.playerHpAtual || 0);
        const hpMob = Number(window.dadosCombateAtual.mobHpAtual || 0);

        if (hpPlayer <= 0) {
            window.pararAutoCombateCacada("jogador derrotado");
            return;
        }

        if (hpMob <= 0) {
            window.pararAutoCombateCacada("mob derrotado");
            return;
        }

        const botoesFim = document.getElementById("botoes-fim-batalha");
        const telaFimAberta =
            botoesFim &&
            botoesFim.style.display !== "none" &&
            getComputedStyle(botoesFim).display !== "none";

        if (telaFimAberta) {
            window.pararAutoCombateCacada("fim da batalha");
            return;
        }

        if (window.bloqueioDeTurno) {
            window.agendarAutoCombateCacada("aguardando turno liberar");
            return;
        }

        const menu = document.getElementById("menu-botoes");
        const menuAberto =
            menu &&
            menu.style.display !== "none" &&
            getComputedStyle(menu).display !== "none";

        if (!menuAberto) {
            window.agendarAutoCombateCacada("aguardando menu de ações");
            return;
        }

        const hpMaxPlayer = Number(window.dadosCombateAtual.playerHpMax || 0);
        const porcentagemHp = hpMaxPlayer > 0 ? (hpPlayer / hpMaxPlayer) * 100 : 100;

        // 🧪 AUTO POÇÃO
        // Regra pedida: usar poção apenas quando HP estiver abaixo ou igual a 5%.
        if (porcentagemHp <= 20) {
            const pocao = escolherPocaoCuraAutoCacada();

            if (!pocao) {
                console.warn("🧪 [AUTO COMBATE] HP crítico, mas não há poção de cura.");
                pararAutoFarmPorFaltaDePocao();
                return;
            }

            console.log("🧪 [AUTO COMBATE] Usando poção automaticamente:", {
                item_id: pocao.id,
                nome: pocao.nome,
                hp_atual: hpPlayer,
                hp_max: hpMaxPlayer,
                porcentagem: Math.round(porcentagemHp)
            });

            window.executarAcaoTurno("usar_item", pocao.id, pocao.nome);
            return;
        }

        console.log("⚔️ [AUTO COMBATE] Atacando automaticamente:", origem);

        window.executarAcaoTurno("atacar");
    }, 850);
};

window.iniciarAutoCombateCacada = function() {
    if (!autoCacadaMapaAindaLigada()) return;

    if (window.salaCombateGrupoAtual || window.estadoCombateGrupoAtual || window.raidInvasaoAtual) {
        return;
    }

    window.pararAutoCombateCacada("reiniciando");
    window.autoCombateCacadaAtivo = true;

    console.log("🤖 [AUTO COMBATE] Iniciado.");
    window.agendarAutoCombateCacada("início do combate");
};

window.executarAcaoTurno = async function(tipoAcao, skillId = null, skillNome = null, targetId = null) {
    const salaDaAcao = window.salaCombateGrupoAtual;

    // Segurança extra: em combate de grupo, só deixa agir se for sua vez
    if (window.estadoCombateGrupoAtual && window.estadoCombateGrupoAtual.turno_atual) {
        const meuIdTurno = String(localStorage.getItem("jogadorEldoraID") || "");
        const turnoAtual = String(window.estadoCombateGrupoAtual.turno_atual || "");

        if (turnoAtual !== meuIdTurno) {
            atualizarControleTurnoGrupo(window.estadoCombateGrupoAtual);
            return;
        }
    }

    if (window.bloqueioDeTurno) return;
    const combateDaAcao = window.dadosCombateAtual;
    combateDaAcao.rodadaVisualPendente = true;
    window.bloqueioDeTurno = true;

    // Mantém o espaço dos botões durante o turno (esmaecidos), para a tela não "pular".
    document.getElementById('menu-botoes').classList.add('cmd-resolvendo');

    const menuMagias = document.getElementById('menu-magias');
    if (menuMagias) menuMagias.style.display = 'none';

    const menuSkills = document.getElementById('menu-skills-combate');
    if (menuSkills) menuSkills.style.display = 'none';

    const faseAcao = tipoAcao === "atacar"
        ? "Ataque em andamento"
        : tipoAcao === "magia"
            ? "Conjurando habilidade"
            : tipoAcao === "usar_item"
                ? "Usando item"
                : "Calculando turno";
    definirFaseLogCombate(faseAcao);
    if (tipoAcao === "magia" && skillId) {
        try { anunciarHabilidade(skillId, skillNome || window.perfilDadosGlobais?.database_skills?.[skillId]?.display_name); } catch (e) {}
    }
    const logTitulo = document.getElementById('log-texto-1');
    const logDetalhe = document.getElementById('log-texto-2');
    if (logTitulo) logTitulo.textContent = `${faseAcao}...`;
    if (logDetalhe) {
        logDetalhe.textContent = tipoAcao === "atacar"
            ? "Sua investida começou. Confirmando o resultado..."
            : "Confirmando sua ação...";
    }

    // A investida começa no clique. O servidor continua sendo a autoridade
    // para confirmar dano, esquiva, ataque duplo e o contra-ataque do mob.
    if (tipoAcao === "atacar" && typeof window.animarInvestidaSprite === "function") {
        combateDaAcao.ataqueAntecipado = window.animarInvestidaSprite("sprite-player");
    }

    const charId = localStorage.getItem("jogadorEldoraID");
    const spawnIdAtual = window.dadosCombateAtual.spawnId;

    // Baixa a animação de magia junto com o cálculo no servidor, evitando
    // acrescentar o tempo do GitHub depois que o turno já foi calculado.
    if (tipoAcao === "magia" && skillId && typeof window.preloadImagemCombate === "function") {
        const skill = window.perfilDadosGlobais?.database_skills?.[skillId] || {};
        const efeito = skill.anim_effect || "corte_perfurante_anim";
        const urlEfeito = `https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/efeitos/${efeito}.png`;
        window.preloadImagemCombate(urlEfeito).catch(erro => {
            console.warn("[COMBATE] Pré-carregamento do efeito falhou; será usada a animação alternativa.", erro);
        });
    }

    if (window.salaCombateGrupoAtual) {
        window.__ultimoEnvioCombateGrupo = {
            sala_id: String(window.salaCombateGrupoAtual || ""),
            atacante_id: String(charId || ""),
            skill_id: skillId || null,
            acao: tipoAcao,
            ms: Date.now()
        };
    }

    try {
        const inicioAcaoMs = performance.now();
        const res = await fetch('/api/combate/acao', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: charId,
                spawn_id: spawnIdAtual,
                acao: tipoAcao,
                skill_id: skillId,
                target_id: targetId || null,

                // ESSENCIAL PARA COMBATE EM GRUPO
                sala_id: window.salaCombateGrupoAtual || null,
                modo_grupo: !!window.salaCombateGrupoAtual,

                mob_hp_atual: window.dadosCombateAtual.mobHpAtual,
                player_hp_atual: window.dadosCombateAtual.playerHpAtual
            })
        });
        const tempoApiMs = Math.round(performance.now() - inicioAcaoMs);
        const tempoServidorMs = Number(res.headers.get("Server-Timing")?.match(/dur=([\d.]+)/)?.[1]);
        console.info(
            `[COMBATE] API da ação (${tipoAcao}): ${tempoApiMs} ms de resposta` +
            (Number.isFinite(tempoServidorMs) ? `; servidor ${Math.round(tempoServidorMs)} ms.` : ".")
        );

        if (!res.ok) throw new Error(`Crash no Servidor (Status ${res.status})`);

        const turno = await res.json();
        if (window.dadosCombateAtual !== combateDaAcao || combateDaAcao.rodadaVisualCancelada) return;
        if (salaDaAcao && (String(window.salaCombateGrupoAtual) !== String(salaDaAcao) || salasGrupoDevolvidas.has(String(salaDaAcao)))) return;

        if (turno.erro) {
            delete combateDaAcao.ataqueAntecipado;
            combateDaAcao.rodadaVisualPendente = false;
            window.bloqueioDeTurno = false;

            if (turno.sala) {
                window.estadoCombateGrupoAtual = turno.sala;
                renderizarGrupoCombate(turno.sala);
                atualizarControleTurnoGrupo(turno.sala);
            }

            registrarEventoLogCombate({ actor: "Sistema", title: "Ação não concluída", detail: turno.erro, tone: "warning" });

            return;
        }

        if (turno.fugiu) {
            delete combateDaAcao.ataqueAntecipado;
            combateDaAcao.rodadaVisualPendente = false;
            registrarEventoLogCombate({ actor: "Você", title: "Fuga", detail: turno.log?.[0]?.texto || "Você fugiu do combate.", tone: "event" });

            setTimeout(() => {
                window.bloqueioDeTurno = false;
                sairDaArena(true);
            }, 1500);

            return;
        }

        animarAcoesDaRodada(turno, tipoAcao, skillId, skillNome);

    } catch(e) {
        delete combateDaAcao.ataqueAntecipado;
        combateDaAcao.rodadaVisualPendente = false;
        window.bloqueioDeTurno = false;
        console.error(e);
        if (salaDaAcao && String(window.salaCombateGrupoAtual) !== String(salaDaAcao)) return;
        window.avisoEldora("🚨 Erro Crítico de Conexão: " + e.message);
        sairDaArena(true);
    }
}

function animarInvestidaAtacar(atacanteId, alvoId, callbackHit) {
    const atacante = document.getElementById(atacanteId);
    
    atacante.style.transition = "transform 0.15s cubic-bezier(0.25, 0.46, 0.45, 0.94)";
    
    if (atacanteId === 'sprite-player') {
        atacante.style.transform = "translate(120px, -60px) scale(1.1)"; 
    } else {
        atacante.style.transform = "translate(-120px, 60px) scale(1.1)"; 
    }

    setTimeout(() => {
        if(callbackHit) callbackHit();
        
        const alvo = document.getElementById(alvoId);
        alvo.style.transform = "translate(10px, -10px)";
        setTimeout(() => alvo.style.transform = "translate(0, 0)", 100);

        setTimeout(() => {
            atacante.style.transition = "transform 0.3s ease-out";
            atacante.style.transform = "translate(0, 0) scale(1)";
        }, 200);

    }, 150); 
}

function combateMeuIdAtual() {
    return String(localStorage.getItem("jogadorEldoraID") || "");
}

function combateExtrairAtacanteId(turnoInfo = {}, acao = {}) {
    const candidatos = [
        acao.autor_id,
        acao.player_id,
        acao.char_id,
        acao.user_id,
        acao.atacante_id,
        turnoInfo.atacante_id,
        turnoInfo.player_id,
        turnoInfo.char_id,
        turnoInfo.user_id,
        turnoInfo.autor_id
    ];

    for (const valor of candidatos) {
        if (valor !== undefined && valor !== null && String(valor) !== "") {
            return String(valor);
        }
    }

    return "";
}

function combatePacotePertenceAMim(turnoInfo = {}) {
    const meuId = combateMeuIdAtual();
    const atacanteId = combateExtrairAtacanteId(turnoInfo, {});

    if (!window.salaCombateGrupoAtual) {
        return true;
    }

    if (atacanteId) {
        return atacanteId === meuId;
    }

    const ultimoEnvio = window.__ultimoEnvioCombateGrupo || null;

    if (
        ultimoEnvio &&
        ultimoEnvio.atacante_id === meuId &&
        String(ultimoEnvio.sala_id || "") === String(window.salaCombateGrupoAtual || "") &&
        Date.now() - Number(ultimoEnvio.ms || 0) < 8000
    ) {
        return true;
    }

    return false;
}

function combateLogPertenceAMim(turnoInfo = {}, acao = {}) {
    if (!window.salaCombateGrupoAtual) {
        return true;
    }

    const meuId = combateMeuIdAtual();
    const atacanteId = combateExtrairAtacanteId(turnoInfo, acao);

    if (atacanteId) {
        return atacanteId === meuId;
    }

    return !!turnoInfo.__pacoteDoMeuTurno;
}

function definirFaseLogCombate(texto) {
    if (window.EldoraCombatLog?.setPhase) {
        window.EldoraCombatLog.setPhase("combat-log-box", texto);
        return;
    }
    const elements = montarEstruturaFallbackLogCombate();
    elements?.root.querySelectorAll("[data-log-phase]").forEach((node) => {
        node.textContent = String(texto || "");
    });
}

function limparHistoricoLogCombate(sessao = null) {
    if (window.EldoraCombatLog?.clear) {
        window.EldoraCombatLog.clear("combat-log-box", {
            sessionKey: sessao,
            title: "Combate iniciado",
            detail: "Aguardando sua primeira ação."
        });
        return;
    }

    const elements = montarEstruturaFallbackLogCombate();
    if (!elements) return;
    elements.feed.replaceChildren();
    elements.count.textContent = "0/5 ações";
    const empty = document.createElement("div");
    empty.className = "eldora-log-empty";
    empty.textContent = "Os acontecimentos da batalha aparecerão aqui.";
    elements.feed.appendChild(empty);
}

function registrarEventoLogCombate(evento) {
    if (window.EldoraCombatLog?.push) {
        window.EldoraCombatLog.push("combat-log-box", evento);
        return;
    }

    const elements = montarEstruturaFallbackLogCombate();
    if (!elements) return;
    elements.feed.querySelector(".eldora-log-empty")?.remove();

    const entry = document.createElement("div");
    entry.className = "eldora-log-entry";
    entry.dataset.tone = evento?.tone || "event";
    const copy = document.createElement("div");
    copy.className = "eldora-log-entry-copy";
    const actor = document.createElement("span");
    actor.className = "eldora-log-entry-actor";
    actor.textContent = evento?.actor || "Sistema";
    const title = document.createElement("strong");
    title.className = "eldora-log-entry-title";
    title.textContent = evento?.title || "Acontecimento";
    const detail = document.createElement("span");
    detail.className = "eldora-log-entry-detail";
    detail.textContent = evento?.detail || evento?.text || "O combate avançou.";
    copy.append(actor, title, detail);
    entry.appendChild(copy);
    if (evento?.value !== null && evento?.value !== undefined && evento?.value !== "") {
        const value = document.createElement("span");
        value.className = "eldora-log-entry-value";
        value.textContent = `${evento.value}${evento.unit ? ` ${evento.unit}` : ""}`;
        entry.appendChild(value);
    }
    elements.feed.appendChild(entry);
    const entries = elements.feed.querySelectorAll(".eldora-log-entry");
    if (entries.length > 5) entries[0].remove();
    elements.count.textContent = `${Math.min(5, entries.length)}/5 ações`;
}

function montarEstruturaFallbackLogCombate() {
    const root = document.getElementById("combat-log-box");
    if (!root) return null;
    root.classList.add("eldora-combat-log");

    let heading = root.querySelector(".eldora-log-history-heading");
    let feed = root.querySelector(".eldora-log-history");
    if (!heading || !feed) {
        root.replaceChildren();
        heading = document.createElement("div");
        heading.className = "eldora-log-history-heading";
        const label = document.createElement("span");
        label.textContent = "Registro do combate";
        const phase = document.createElement("span");
        phase.className = "eldora-log-phase";
        phase.dataset.logPhase = "";
        phase.textContent = "Sua vez";
        const count = document.createElement("span");
        count.dataset.logCount = "";
        count.textContent = "0/5 ações";
        heading.append(label, phase, count);

        feed = document.createElement("div");
        feed.className = "eldora-log-history";
        feed.setAttribute("role", "log");
        feed.setAttribute("aria-live", "polite");
        feed.setAttribute("aria-label", "Ações da batalha");
        feed.tabIndex = 0;
        root.append(heading, feed);
    }

    const count = heading.querySelector("[data-log-count]");
    if (!count) {
        const countNode = document.createElement("span");
        countNode.dataset.logCount = "";
        countNode.textContent = "0/5 ações";
        heading.appendChild(countNode);
    }
    return { root, heading, feed, count: heading.querySelector("[data-log-count]") };
}

function registrarEventoSistemaCombate(acao) {
    registrarEventoLogCombate({
        actor: "Sistema",
        text: String((acao && acao.texto) || "O combate avançou."),
        tone: acao && acao.tipo === "durabilidade" ? "warning" : "event",
        title: acao && acao.tipo === "durabilidade" ? "Equipamento" : "Acontecimento"
    });
}

function obterMovimentoAtaqueJogador(db) {
    const antecipado = db?.ataqueAntecipado;
    if (antecipado) {
        delete db.ataqueAntecipado;
        return antecipado;
    }
    return window.animarInvestidaSprite("sprite-player");
}

function animarAcoesDaRodada(turnoInfo, tipoAcao, skillId, skillNome) {
    const elemSpriteMob = document.getElementById('sprite-mob');
    const elemSpritePlayer = document.getElementById('sprite-player');
    const flash = document.getElementById('damage-flash');
    
    let db = window.dadosCombateAtual;
    const inicioAnimacaoMs = performance.now();
    let indexAcao = 0;
    
    const logsDaRodada = Array.isArray(turnoInfo.log) ? turnoInfo.log : [];
    const totalGolpesJogador = logsDaRodada.reduce((maior, log) => Math.max(maior, Number(log?.golpe) || 0), 0);
    
    if (turnoInfo.sala) {
        window.estadoCombateGrupoAtual = turnoInfo.sala;
        renderizarGrupoCombate(turnoInfo.sala);
        atualizarControleTurnoGrupo(turnoInfo.sala);
    }

    const pacoteDoMeuTurno = combatePacotePertenceAMim(turnoInfo);
    turnoInfo.__pacoteDoMeuTurno = pacoteDoMeuTurno;

    // ✅ Em grupo, cooldown recebido só pode atualizar o dono da ação.
    // Se outro jogador usou skill, o meu grimório não deve entrar em recarga.
    if (pacoteDoMeuTurno && turnoInfo.cooldowns !== undefined && window.perfilDadosGlobais) {
        window.perfilDadosGlobais.cooldowns = turnoInfo.cooldowns;
    }
    if (pacoteDoMeuTurno && Number.isFinite(Number(turnoInfo.ectoplasma)) && turnoInfo.ectoplasma !== null && window.perfilDadosGlobais) {
        window.perfilDadosGlobais.ectoplasma_qtd = Number(turnoInfo.ectoplasma);
    }

    // ✅ Em grupo, MP recebido só pode alterar o MP do dono da ação.
    if (pacoteDoMeuTurno && turnoInfo.player_mp !== undefined) {
        db.playerMpAtual = turnoInfo.player_mp;
        atualizarVisualBarra('bar-mp-player', db.playerMpAtual, db.playerMpMax, true);
    }

    const salaDaAnimacao = window.salaCombateGrupoAtual;
    db.rodadaVisualPendente = true;
    window.bloqueioDeTurno = true;
    async function lerProximoLog() {
        if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
        if (salaDaAnimacao && (String(window.salaCombateGrupoAtual) !== String(salaDaAnimacao) || salasGrupoDevolvidas.has(String(salaDaAnimacao)))) return;
        if (indexAcao >= logsDaRodada.length) {
            delete db.ataqueAntecipado;
            console.info(`[COMBATE] animação da rodada concluída em ${Math.round(performance.now() - inicioAnimacaoMs)} ms.`);
            window.bloqueioDeTurno = !!(turnoInfo.vitoria || turnoInfo.derrota);

            if (turnoInfo.mob_hp_atual !== undefined) {
                db.mobHpAtual = Math.max(0, turnoInfo.mob_hp_atual);
                atualizarVisualBarra('bar-hp-mob', db.mobHpAtual, db.mobHpMax);
            }
            if (turnoInfo.player_hp !== undefined) {
                db.playerHpAtual = Math.max(0, turnoInfo.player_hp);
                atualizarVisualBarra('bar-hp-player', db.playerHpAtual, db.playerHpMax);
            }

            if (turnoInfo.vitoria || turnoInfo.derrota) {
                // A legião é permanente: os esqueletos não desmoronam no fim da luta.
                if (turnoInfo.vitoria) {
                    if (musicaDeFundoAtual) musicaDeFundoAtual.pause(); 
                    db.morteMonstroAnimada = true;
                    animarMorteMonstro();
                    if (window.AudioManager) window.AudioManager.tocarSFX('som_vitoria');
                } else {
                    animarQuedaHeroi();
                }
                setTimeout(() => {
                    if (window.dadosCombateAtual === db && !db.rodadaVisualCancelada) finalizarAnimacaoCombate(turnoInfo);
                }, 1000);

            } else {
                db.rodadaVisualPendente = false;
                document.getElementById('menu-botoes').style.display = 'grid'; document.getElementById('menu-botoes').classList.remove('cmd-resolvendo');
                definirFaseLogCombate("Sua vez");
                if (turnoInfo.sala) {
                    window.estadoCombateGrupoAtual = turnoInfo.sala;
                    renderizarGrupoCombate(turnoInfo.sala);
                    atualizarControleTurnoGrupo(turnoInfo.sala);
                } else if (window.estadoCombateGrupoAtual) {
                    atualizarControleTurnoGrupo(window.estadoCombateGrupoAtual);
                }
                
                const pendente = db.estadoGrupoAposAnimacao;
                delete db.estadoGrupoAposAnimacao;
                if (pendente) aplicarEstadoCombateGrupo(pendente.dados, pendente.origem);

                // 🤖 AUTO COMBATE
                // Quando a animação do turno termina e o menu volta,
                // agenda o próximo ataque básico.
                if (
                    window.autoCombateCacadaAtivo &&
                    typeof window.agendarAutoCombateCacada === "function"
                ) {
                    window.agendarAutoCombateCacada("turno finalizado");
                }
            }
            return;
        }

        const acao = logsDaRodada[indexAcao];

        const souAutorDestaAcao = combateLogPertenceAMim(turnoInfo, acao);

        // 💀 Maldição da Decadência e Armadura de Ossos (sem dano direto).
        if (acao.tipo === "necro_efeito") {
            const TITULOS_NECRO = {
                maldicao: "Maldição da Decadência", armadura: "Armadura de Ossos", praga: "Praga Necrótica",
                vampirico: "Toque Vampírico", filacteria: "Filactéria", colheita: "Colheita de Almas"
            };
            const tipoNecro = TITULOS_NECRO[acao.necro] ? acao.necro : "armadura";
            const valorNecro = tipoNecro === "armadura" ? acao.escudo : (acao.cura || null);
            registrarEventoLogCombate({
                actor: souAutorDestaAcao ? "Você" : (acao.autor_nome || "Aliado"),
                title: TITULOS_NECRO[tipoNecro],
                detail: acao.texto || "",
                value: valorNecro || null,
                unit: tipoNecro === "armadura" ? "ESCUDO" : "HP",
                tone: "player"
            });
            if (souAutorDestaAcao && window.LegiaoNecro && window.LegiaoNecro.efeito) {
                await window.LegiaoNecro.efeito(tipoNecro, { escudo: acao.escudo, cura: acao.cura });
                if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
            }
            indexAcao++;
            setTimeout(lerProximoLog, 220);
            return;
        }

        // 🦠 Dano da Praga Necrótica a cada turno.
        if (acao.tipo === "necro_dano") {
            const danoPraga = Math.max(0, Number(acao.dano) || 0);
            registrarEventoLogCombate({
                actor: souAutorDestaAcao ? "Você" : (acao.autor_nome || "Aliado"),
                title: "Praga Necrótica",
                detail: acao.texto || "",
                value: danoPraga,
                unit: "DANO",
                tone: "player"
            });
            db.mobHpAtual = Math.max(0, db.mobHpAtual - danoPraga);
            atualizarVisualBarra('bar-hp-mob', db.mobHpAtual, db.mobHpMax);
            if (danoPraga > 0) {
                mostrarNumeroDano('sprite-mob', `-${danoPraga}`, false, null, 'veneno');
                if (souAutorDestaAcao && window.LegiaoNecro && window.LegiaoNecro.efeito) {
                    await window.LegiaoNecro.efeito("praga", {});
                    if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
                }
            }
            indexAcao++;
            setTimeout(lerProximoLog, 220);
            return;
        }

        // 💥 Explosão de Cadáver: os esqueletos detonados estouram na arena.
        if (acao.tipo === "invocacao" && acao.legiao === "detonar") {
            registrarEventoLogCombate({
                actor: souAutorDestaAcao ? "Você" : (acao.autor_nome || "Aliado"),
                title: "Explosão de Cadáver",
                detail: acao.texto || "",
                value: null,
                unit: "DANO",
                tone: "player",
                flag: `💥 ${Number(acao.detonados) || 0}`
            });
            if (souAutorDestaAcao && window.LegiaoNecro && window.LegiaoNecro.detonar) {
                await window.LegiaoNecro.detonar(Number(acao.esqueletos) || 0, Number(acao.detonados) || 0);
                if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
            }
            indexAcao++;
            setTimeout(lerProximoLog, 220);
            return;
        }

        // 🦴 Legião permanente: o esqueleto da frente aparou o golpe, ou a derrota levou metade.
        if (acao.tipo === "invocacao" && (acao.legiao === "aparar" || acao.legiao === "perda")) {
            const aparou = acao.legiao === "aparar";
            if (souAutorDestaAcao || acao.autor === "sistema") {
                registrarEventoLogCombate({
                    actor: "Você",
                    title: aparou ? (acao.caiu ? "Esqueleto caiu" : "Esqueleto aparou") : "Legião desfeita",
                    detail: acao.texto || "",
                    value: aparou ? (Number(acao.aparado) || 0) : null,
                    unit: aparou ? "APARADO" : "",
                    tone: "player",
                    flag: `💀 ${Number(acao.esqueletos) || 0}`
                });
                if (window.LegiaoNecro) {
                    if (aparou && window.LegiaoNecro.aparar) await window.LegiaoNecro.aparar(acao);
                    else if (!aparou && window.LegiaoNecro.perder) await window.LegiaoNecro.perder(Number(acao.esqueletos) || 0);
                    if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
                }
            }
            indexAcao++;
            setTimeout(lerProximoLog, 220);
            return;
        }

        // 💀 Levantar Esqueletos sem Ectoplasma: avisa no registro e na arena.
        if (acao.tipo === "invocacao" && acao.legiao === "sem_ecto" && souAutorDestaAcao) {
            registrarEventoLogCombate({
                actor: "Você",
                title: "Nenhum esqueleto",
                detail: acao.texto || "Sem Ectoplasma: nenhum esqueleto se ergueu.",
                value: null,
                unit: "",
                tone: "player",
                flag: "👻 0"
            });
            if (window.LegiaoNecro && window.LegiaoNecro.efeito) await window.LegiaoNecro.efeito('sem_ecto');
            if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
            indexAcao++;
            setTimeout(lerProximoLog, 220);
            return;
        }

        // 💀 Legião do Necromante: invocação e ataque dos esqueletos na arena.
        if (acao.tipo === "invocacao" && acao.autor === "player" && souAutorDestaAcao && window.LegiaoNecro) {
            const danoLegiao = Math.max(0, Number(acao.dano) || 0);
            const qtdLegiao = Number.isFinite(Number(acao.esqueletos)) && acao.esqueletos !== undefined ? Number(acao.esqueletos) : null;
            const ehAtaqueLegiao = acao.legiao === "ataque" || danoLegiao > 0;
            registrarEventoLogCombate({
                actor: "Você",
                title: ehAtaqueLegiao ? "Ataque da legião" : "Invocação",
                detail: acao.texto || (ehAtaqueLegiao ? `A legião causou ${danoLegiao} de dano.` : "Um esqueleto se ergueu."),
                value: ehAtaqueLegiao ? danoLegiao : null,
                unit: "DANO",
                tone: "player",
                flag: qtdLegiao ? `💀 ${qtdLegiao}` : ""
            });
            if (ehAtaqueLegiao) {
                await window.LegiaoNecro.atacar(qtdLegiao, danoLegiao);
                if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
                db.mobHpAtual = Math.max(0, db.mobHpAtual - danoLegiao);
                atualizarVisualBarra('bar-hp-mob', db.mobHpAtual, db.mobHpMax);
                if (danoLegiao > 0) window.animarDanoSprite('sprite-mob');
            } else {
                await window.LegiaoNecro.invocar(qtdLegiao);
                if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
            }
            indexAcao++;
            setTimeout(lerProximoLog, 220);
            return;
        }

        // ✅ Combate em grupo:
        // Se outro jogador atacou, NÃO anima o meu personagem e NÃO altera meus cooldowns.
        if (acao.autor === "player" && !souAutorDestaAcao) {
            const nomeAliado = acao.autor_nome || acao.nome || "Aliado";
            let danoAliado = Number(acao.dano) || Number(acao.valor) || 0;

            if (danoAliado === 0 && acao.texto) {
                const matchRegex = String(acao.texto).match(/(?:DANO|CRÍTICO|CRITICO)\D*(\d+)/i);
                if (matchRegex && matchRegex[1]) {
                    danoAliado = parseInt(matchRegex[1]);
                }
            }

            danoAliado = Math.max(0, danoAliado);

            if (danoAliado > 0) {
                db.mobHpAtual = Math.max(0, db.mobHpAtual - danoAliado);
                atualizarVisualBarra('bar-hp-mob', db.mobHpAtual, db.mobHpMax);

                mostrarNumeroDano('sprite-mob', `-${danoAliado}`, false);
                setTimeout(() => window.animarDanoSprite('sprite-mob'), 100);
            }

            registrarEventoLogCombate({
                actor: nomeAliado,
                title: Number(acao.golpe) ? `Golpe ${Number(acao.golpe)}/${totalGolpesJogador}` : "Ataque de aliado",
                detail: acao.texto || `Causou ${danoAliado} de dano.`,
                value: danoAliado,
                unit: "DANO",
                tone: "ally",
                golpe: acao.golpe,
                total_hits: totalGolpesJogador
            });

            indexAcao++;
            setTimeout(lerProximoLog, 900);
            return;
        }

        if (acao.autor === "player") {

            let txtAcao = (acao.texto || "").toUpperCase();
            const ehInfo = acao.is_attack_event === false || acao.tipo_skill === "info";
            if (ehInfo) {
                const ehAtaqueDuplo = txtAcao.includes("ATAQUE DUPLO");
                registrarEventoLogCombate({
                    actor: ehAtaqueDuplo ? "Você" : "Sistema",
                    title: ehAtaqueDuplo ? "Ataque duplo" : "Efeito de combate",
                    detail: acao.texto || "O combate avançou.",
                    tone: ehAtaqueDuplo ? "player" : "event",
                    flag: ehAtaqueDuplo ? `${totalGolpesJogador || 2} golpes` : ""
                });
                indexAcao++;
                setTimeout(lerProximoLog, 260);
                return;
            }
            let ehFalha = (txtAcao.includes("MANA") && txtAcao.includes("INSUFICIENTE")) || txtAcao.includes("FALHOU") || txtAcao.includes("ESQUIVOU") || !!acao.esquivou;
            let ehCura = acao.tipo_skill === "support" || txtAcao.includes("CUROU") || txtAcao.includes("🧪");
            let ehCritico = !!acao.critico || txtAcao.includes("CRÍTICO");

            let danoCausado = Number(acao.dano) || Number(acao.valor) || 0;
            
            if (acao.dano == null && !ehFalha && !ehCura && danoCausado === 0 && acao.texto) {
                // 👇 CORREÇÃO: Só pega o número DEPOIS da palavra DANO ou CRÍTICO
                let matchRegex = acao.texto.match(/(?:DANO|CRÍTICO)\D*(\d+)/i);
                if (matchRegex && matchRegex[1]) {
                    danoCausado = parseInt(matchRegex[1]);
                }
            }

            danoCausado = Math.max(0, danoCausado); 

            // Ignora registros sem dano que não representam esquiva, defesa ou suporte.
            if (danoCausado === 0 && !ehFalha && !ehCura && !acao.golpe && !acao.defendeu && !txtAcao.includes("DEFENDEU") && !txtAcao.includes("BLOQUEOU")) {
                registrarEventoLogCombate({ actor: "Sistema", title: "Efeito de combate", detail: acao.texto || "O combate avançou.", tone: "event" });
                indexAcao++;
                setTimeout(lerProximoLog, 260);
                return;
            }

            const totalGolpes = Number(acao.total_hits || acao.num_hits || totalGolpesJogador || 1);
            const textoGolpe = acao.texto || (ehCura ? "Recuperou recursos." : `Causou ${danoCausado} de dano.`);
            const alvoEsquivou = !!acao.esquivou || txtAcao.includes("ESQUIVOU");
            const alvoDefendeu = !!acao.defendeu || txtAcao.includes("DEFENDEU") || txtAcao.includes("BLOQUEOU");
            const tituloGolpe = Number(acao.golpe) > 0
                ? `Golpe ${Number(acao.golpe)}/${totalGolpes}`
                : alvoEsquivou ? "Alvo esquivou" : alvoDefendeu ? "Alvo defendeu" : ehFalha ? "Ação falhou" : ehCura ? "Suporte" : ehCritico ? "Ataque crítico" : tipoAcao === "magia" ? (skillNome || "Habilidade") : "Ataque";
            const runaRouboVidaAtiva = acao.runa_roubo_vida_ativa === true;
            const mostrarRouboVida = acao.mostrar_roubo_vida && Number(acao.roubo_vida) > 0;
            const rouboVida = mostrarRouboVida ? Number(acao.roubo_vida) : 0;
            const detalheGolpe = mostrarRouboVida && !/\broubou\b|\broubo de vida\b/i.test(textoGolpe)
                ? `${textoGolpe} Roubo de vida: ${rouboVida} HP.`
                : textoGolpe;
            registrarEventoLogCombate({
                actor: "Você",
                title: tituloGolpe,
                detail: detalheGolpe,
                value: ehCura || ehFalha || alvoEsquivou || alvoDefendeu ? null : danoCausado,
                unit: ehCura ? "HP" : "DANO",
                tone: alvoEsquivou ? "dodge" : alvoDefendeu ? "defense" : ehFalha ? "warning" : ehCura ? "support" : ehCritico ? "critical" : "player",
                critico: ehCritico,
                golpe: acao.golpe,
                total_hits: totalGolpes,
                flag: mostrarRouboVida ? `🩸 +${rouboVida} HP` : runaRouboVidaAtiva ? "🩸 Runa ativada" : (ehCritico ? "Crítico" : "")
            });
            if (ehCura) {
                let ehMana = txtAcao.includes("MANA");
                animarEfeitoVisual('sprite-player', 'cura', ehMana ? '#3b82f6' : '#2ecc71');
                if (window.AudioManager) AudioManager.tocarSFX('som_cura'); 
                
                if (turnoInfo.player_hp !== undefined) {
                    db.playerHpAtual = turnoInfo.player_hp;
                    atualizarVisualBarra('bar-hp-player', db.playerHpAtual, db.playerHpMax);
                }
                if (turnoInfo.player_mp !== undefined) {
                    db.playerMpAtual = turnoInfo.player_mp;
                    atualizarVisualBarra('bar-mp-player', db.playerMpAtual, db.playerMpMax, true);
                }
            } else if (ehFalha || !!acao.defendeu || txtAcao.includes("DEFENDEU") || txtAcao.includes("BLOQUEOU")) {
                const alvoDefendeu = !!acao.defendeu || txtAcao.includes("DEFENDEU") || txtAcao.includes("BLOQUEOU");
                if (alvoEsquivou || alvoDefendeu) {
                    // Um golpe esquivado ou defendido ainda mostra a investida
                    // correspondente, inclusive em cada tentativa de ataque duplo.
                    mostrarNumeroDano('sprite-mob', alvoEsquivou ? 'Esquivou' : 'Bloqueou', false, alvoEsquivou ? 'esquiva' : 'bloqueio');
                    const reacaoAlvo = alvoEsquivou ? animarEsquivaCombate("sprite-mob") : animarDefesaCombate("sprite-mob");
                    await Promise.all([obterMovimentoAtaqueJogador(db), reacaoAlvo]);
                    if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
                } else {
                    const playerEl = document.getElementById('sprite-player');
                    if (playerEl) {
                    await playerEl.animate([
                        { transform: 'translate(0, 0)' },
                        { transform: 'translate(-5px, 0)' },
                        { transform: 'translate(5px, 0)' },
                        { transform: 'translate(0, 0)' }
                    ], { duration: 300 }).finished.catch(() => undefined);
                    }
                }
            } else {
                // Cada registro de golpe executa e conclui sua própria investida;
                // isso deixa o ataque duplo visível como dois movimentos distintos.
                const movimentoInvestida = obterMovimentoAtaqueJogador(db);
                
                if (window.AudioManager) AudioManager.tocarSFX(ehCritico ? 'som_critico' : 'som_espada');

                let corEfeito = ehCritico ? '#FFD700' : '#8B0000';
                let tipoVisual = 'corte'; 
                let elementoAtaque = null;

                if (tipoAcao === 'magia') {
                    let nomeSprite = acao.anim_effect;
                    if (!nomeSprite && skillId && window.perfilDadosGlobais && window.perfilDadosGlobais.database_skills) {
                        const skillDb = window.perfilDadosGlobais.database_skills[skillId];
                        if (skillDb && skillDb.anim_effect) { nomeSprite = skillDb.anim_effect; }
                    }

                    let isSuporte = acao.tipo_skill === 'support';
                    let alvoDaAnimacao = isSuporte ? 'sprite-player' : 'sprite-mob';
                    // A folha própria da habilidade tem prioridade; sem folha, o efeito do elemento.
                    const tocouFolha = nomeSprite
                        ? await window.animarMagiaSpriteGrid(alvoDaAnimacao, nomeSprite, { semFallback: true })
                        : false;
                    await movimentoInvestida;
                    if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
                    if (!isSuporte) {
                        elementoAtaque = elementoDaHabilidade(skillId, skillNome, nomeSprite);
                        if (!tocouFolha) {
                            // Golpe em área (ex.: Redemoinho de Aço): anéis girando em volta do alvo.
                            if (categoriaHabilidade(skillId, skillNome) === 'redemoinho') animarRedemoinho('sprite-mob');
                            else animarElemento('sprite-mob', elementoAtaque);
                        }
                    }
                } else {
                    await movimentoInvestida;
                    if (window.dadosCombateAtual !== db || db.rodadaVisualCancelada) return;
                    animarEfeitoVisual('sprite-mob', tipoVisual, corEfeito);
                }
                if (acao.player_hp_apos_golpe !== undefined) {
                    db.playerHpAtual = Number(acao.player_hp_apos_golpe);
                    atualizarVisualBarra('bar-hp-player', db.playerHpAtual, db.playerHpMax);
                    if (runaRouboVidaAtiva) {
                        animarEfeitoVisual('sprite-player', 'cura', '#c026d3');
                        if (Number(acao.roubo_vida) > 0) mostrarNumeroDano('sprite-player', `+${acao.roubo_vida} HP`, false);
                    }
                }
                db.mobHpAtual = Math.max(0, db.mobHpAtual - danoCausado);
                atualizarVisualBarra('bar-hp-mob', db.mobHpAtual, db.mobHpMax);
                if (danoCausado > 0) {
                    mostrarNumeroDano('sprite-mob', `-${danoCausado}`, ehCritico, null, elementoAtaque);
                    window.animarDanoSprite('sprite-mob', ehCritico);
                }
            }
         
        } else if (acao.autor === "mob") {
            if (Number(acao.escudo_absorveu) > 0 && window.LegiaoNecro && window.LegiaoNecro.efeito) {
                window.LegiaoNecro.efeito("absorver", { escudo_absorveu: Number(acao.escudo_absorveu) });
            }
            let danoTomado = Number(acao.dano) || Number(acao.valor) || 0;
            if (danoTomado === 0 && acao.texto) {
                // 👇 CORREÇÃO NO MOB: Impede que o "Golpe 2" te dê 2 de dano
                let matchRegex = acao.texto.match(/(?:DANO|CRÍTICO)\D*(\d+)/i);
                if (matchRegex && matchRegex[1]) {
                    danoTomado = parseInt(matchRegex[1]);
                }
            }

            danoTomado = Math.max(0, danoTomado);
            const textoMob = String(acao.texto || "");
            const textoMobLower = textoMob.toLocaleLowerCase("pt-BR");
            const esquivou = !!acao.esquivou || textoMobLower.includes("esquivou");
            const defendeu = !!acao.defendeu || textoMobLower.includes("defendeu") || textoMobLower.includes("bloqueou");
            // Crítico do monstro: o servidor marca "critico" ou escreve "Crítico!" no texto.
            const criticoMob = !esquivou && !defendeu && (!!acao.critico || /cr[ií]tico/i.test(textoMob));
            registrarEventoLogCombate({
                actor: db.mobNome || "Inimigo",
                title: esquivou ? "Você esquivou" : defendeu ? "Você defendeu" : "Ataque inimigo",
                detail: textoMob || (esquivou ? "Você evitou o golpe." : defendeu ? "Você bloqueou o golpe." : `Causou ${danoTomado} de dano.`),
                value: esquivou || defendeu ? null : danoTomado,
                unit: "DANO",
                tone: esquivou ? "dodge" : defendeu ? "defense" : "enemy"
            });
            
            db.playerHpAtual -= danoTomado;
            
            if (danoTomado > 0) {
                mostrarNumeroDano('sprite-player', `-${danoTomado}`, criticoMob);
            } else if (esquivou || defendeu) {
                mostrarNumeroDano('sprite-player', esquivou ? 'Esquivou' : 'Bloqueou', false, esquivou ? 'esquiva' : 'bloqueio');
            }
            
            if (db.playerHpAtual <= 0) db.playerHpAtual = 0;
            
            atualizarVisualBarra('bar-hp-player', db.playerHpAtual, db.playerHpMax);

            if (window.AudioManager) AudioManager.tocarSFX(criticoMob && danoTomado > 0 ? 'som_critico' : 'som_monstro');
            animarEfeitoVisual('sprite-player', 'corte', '#9b59b6');
            
            await window.animarInvestidaSprite('sprite-mob');
            if (danoTomado > 0) {
                setTimeout(() => window.animarDanoSprite('sprite-player', criticoMob), 100);
            }
            
            // Flash vermelho do tamanho do golpe: arranhão quase não pisca, golpe forte e crítico pintam a tela.
            if (flash && danoTomado > 0) {
                const fracao = db.playerHpMax > 0 ? danoTomado / db.playerHpMax : 0.25;
                let intensidade = Math.min(1, Math.max(0.2, fracao * 4));
                if (criticoMob) intensidade = Math.max(intensidade, 0.9);
                flash.style.opacity = String(intensidade);
                setTimeout(() => { flash.style.opacity = "0"; }, criticoMob ? 220 : 150);
            }
        } else {
            registrarEventoSistemaCombate(acao);
        }

        indexAcao++;
        const ehGolpeSeparado = Number(acao.golpe) > 0;
        const ehLinhaInformativa = acao.autor === "player" && !ehGolpeSeparado && !Number(acao.dano || acao.valor || 0) && !acao.esquivou;
        setTimeout(lerProximoLog, ehGolpeSeparado ? 100 : ehLinhaInformativa ? 260 : 320);
    }
    lerProximoLog();
}

// ==========================================
// FUNÇÕES DE FIM DE COMBATE
// ==========================================
function rodarAnimacaoLevelUp(novoNivel) {
    const containerAlvo = document.getElementById('arena-box') || document.body;
    const oldOverlay = containerAlvo.querySelector('.level-up-overlay');
    if (oldOverlay) oldOverlay.remove();

    const overlay = document.createElement('div');
    overlay.className = 'level-up-overlay';
    
    overlay.style.position = "absolute"; overlay.style.top = "0"; overlay.style.left = "0";
    overlay.style.width = "100%"; overlay.style.height = "100%";
    overlay.style.background = "rgba(255, 215, 0, 0.4)"; overlay.style.zIndex = "100";
    overlay.style.display = "flex"; overlay.style.alignItems = "center"; overlay.style.justifyContent = "center";
    
    overlay.innerHTML = `
        <div style="text-align: center; background: #000; border: 2px solid #ffd700; padding: 20px; border-radius: 10px;">
            <h2 style="color: #ffd700; margin: 0; font-size: 2em;">LEVEL UP!</h2>
            <div style="font-size: 3em; font-weight: bold; color: #fff;">${novoNivel}</div>
        </div>
    `;

    containerAlvo.appendChild(overlay);
    document.getElementById('hud-lvl-player').innerText = `LV.${novoNivel}`;

    setTimeout(() => {
        overlay.style.transition = "opacity 0.4s ease";
        overlay.style.opacity = "0";
        setTimeout(() => overlay.remove(), 400);
    }, 3500);
}

// ==========================================
// PAINEL DE VITÓRIA: faixa "VITÓRIA!", barra de XP enchendo, ouro e itens com raridade,
// e festa quando sobe de nível. Só exibe o que o servidor já entregou na vitória.
// ==========================================
function infoItemVitoria(id) {
    const inv = (window.perfilDadosGlobais && window.perfilDadosGlobais.inventario) || [];
    const achado = Array.isArray(inv) ? inv.find(i => [i.base_id, i.item_id, i.id].map(String).includes(String(id))) : null;
    const nome = (achado && (achado.nome || achado.display_name || achado.name)) ||
        String(id).replace(/^work_/, '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
    const raridade = String((achado && (achado.raridade || achado.rarity)) || 'comum').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const cores = { comum: '#cbd5e1', incomum: '#22c55e', raro: '#3b82f6', epico: '#a855f7', lendario: '#eab308', mitico: '#06b6d4' };
    return { nome, cor: cores[raridade] || '#f0d796', item: achado || { base_id: id, item_id: id } };
}

function mostrarPainelVitoria(gold, xpGanho, itens, subiuNivel, novoNivel, treino) {
    const tela = document.getElementById('tela-combate-global');
    if (!tela) return;
    document.querySelectorAll('.vitoria-overlay').forEach(e => e.remove());
    const reduz = combateReduzMovimento();
    const p = window.perfilDadosGlobais || {};
    const xpAntes = Math.max(0, Number(p.xp) || 0);
    const xpMax = Math.max(0, Number(p.xp_max) || 0);
    const textoLv = (document.getElementById('hud-lvl-player')?.innerText || '').replace(/\D+/g, '');
    const nivelAtual = Number(p.level || p.nivel || textoLv) || 0;
    const nomeMob = window.dadosCombateAtual?.mobNome || document.getElementById('hud-nome-mob')?.innerText || 'Inimigo';
    const lvMob = (document.getElementById('hud-lvl-mob')?.innerText || '').replace(/^LV\.?/i, '').trim();
    const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };

    const overlay = el('div', 'vitoria-overlay' + (reduz ? ' sem-movimento' : '') + (subiuNivel ? ' com-nivel' : ''));
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Vitória');
    const cartao = el('div', 'vitoria-cartao');
    const topo = el('div', 'vitoria-topo');
    topo.append(el('div', 'vitoria-raios'), el('h2', 'vitoria-titulo', 'VITÓRIA!'));
    cartao.appendChild(topo);
    cartao.appendChild(el('div', 'vitoria-sub vit-linha-anim', `Inimigo vencido: ${nomeMob}${lvMob && lvMob !== '??' ? ' · Nv ' + lvMob : ''}`));

    // XP
    const blocoXp = el('div', 'vitoria-bloco vit-linha-anim');
    const cab = el('div', 'vitoria-bloco-cab');
    const rotNivel = subiuNivel && novoNivel ? `Nv ${nivelAtual || Number(novoNivel) - 1} → ${novoNivel}` : (nivelAtual ? `Nv ${nivelAtual}` : 'Experiência');
    const avatarSrc = document.getElementById('hud-img-avatar')?.src || '';
    const esquerda = el('span', 'vitoria-nivel-grupo');
    if (avatarSrc && !/placehold/i.test(avatarSrc)) {
        const av = el('img', 'vitoria-avatar');
        av.src = avatarSrc;
        av.alt = '';
        av.onerror = () => av.remove();
        esquerda.appendChild(av);
    }
    esquerda.appendChild(el('span', 'vitoria-nivel', rotNivel));
    cab.append(esquerda, el('b', 'vitoria-xp-ganho', `+${Number(xpGanho || 0).toLocaleString('pt-BR')} XP`));
    const barra = el('div', 'vitoria-barra');
    const enche = el('i');
    barra.appendChild(enche);
    blocoXp.append(cab, barra);
    cartao.appendChild(blocoXp);
    const inicio = xpMax ? Math.min(100, (xpAntes / xpMax) * 100) : 0;
    const fimXp = subiuNivel ? 100 : (xpMax ? Math.min(100, ((xpAntes + Number(xpGanho || 0)) / xpMax) * 100) : 100);
    enche.style.width = inicio + '%';

    // Ouro
    const blocoOuro = el('div', 'vitoria-bloco vitoria-ouro vit-linha-anim');
    const moeda = el('span', 'vitoria-moeda');
    moeda.setAttribute('aria-hidden', 'true');
    blocoOuro.append(moeda, el('b', '', `+${Number(gold || 0).toLocaleString('pt-BR')}`), el('span', 'vitoria-rotulo', 'ouro'));
    cartao.appendChild(blocoOuro);

    // Treino: só aparece quando há uma habilidade em treino.
    if (treino && treino.habilidade) {
        const blocoTreino = el('div', 'vitoria-bloco vitoria-treino vit-linha-anim');
        const subiu = Number(treino.nivel_depois) > Number(treino.nivel_antes);
        const linha = el('span', 'vitoria-rotulo', `Treino · ${treino.nome}`);
        const ganho = el('b', '', `+${Number(treino.ganho || 0)} tentativas`);
        const info = el('span', 'vitoria-rotulo', `hoje ${Number(treino.usos_hoje || 0)}/${Number(treino.teto || 0)}${subiu ? ` · subiu para nível ${treino.nivel_depois}!` : ''}`);
        blocoTreino.append(linha, ganho, info);
        cartao.appendChild(blocoTreino);
    }

    // Itens
    const lista = (Array.isArray(itens) ? itens : [])
        .map(it => typeof it === 'string' ? it : (it && (it.item_id || it.base_id || it.id)))
        .filter(Boolean);
    if (lista.length) {
        const grade = el('div', 'vitoria-loot vit-linha-anim');
        const contagem = {};
        lista.forEach(id => { contagem[id] = (contagem[id] || 0) + 1; });
        Object.keys(contagem).slice(0, 8).forEach(id => {
            const info = infoItemVitoria(id);
            const tile = el('div', 'vitoria-item');
            tile.style.setProperty('--cor', info.cor);
            tile.title = info.nome;
            const quadro = el('div', 'vitoria-item-quadro');
            const img = el('img');
            img.alt = '';
            img.hidden = true;
            const reserva = el('span', 'vitoria-item-reserva', '📦');
            img.addEventListener('load', () => { img.hidden = false; reserva.remove(); });
            quadro.append(img, reserva);
            if (contagem[id] > 1) quadro.appendChild(el('span', 'vitoria-item-qtd', `x${contagem[id]}`));
            tile.append(quadro, el('span', 'vitoria-item-nome', info.nome));
            if (typeof window.aplicarImagemPerfilEldora === 'function') window.aplicarImagemPerfilEldora(img, info.item);
            grade.appendChild(tile);
        });
        cartao.appendChild(grade);
    }

    if (subiuNivel) {
        setTimeout(() => window.AudioManager?.tocarSFX('som_level_up'), 1300);
        const nivel = el('div', 'vitoria-levelup vit-linha-anim', `NOVO NÍVEL${novoNivel ? ' ' + novoNivel : ''}!`);
        cartao.appendChild(nivel);
        const hudNivel = document.getElementById('hud-lvl-player');
        if (hudNivel && novoNivel) hudNivel.innerText = `LV.${novoNivel}`;
    }

    const botao = el('button', 'vitoria-botao vit-linha-anim', 'Continuar');
    botao.type = 'button';
    botao.addEventListener('click', () => {
        overlay.remove();
        if (typeof sairDaArena === 'function') sairDaArena();
    });
    cartao.appendChild(botao);

    // Entrada em sequência das linhas.
    [...cartao.querySelectorAll('.vit-linha-anim')].forEach((n, i) => { n.style.animationDelay = (reduz ? 0 : 0.25 + i * 0.12) + 's'; });
    overlay.appendChild(cartao);
    tela.appendChild(overlay);
    setTimeout(() => { enche.style.width = fimXp + '%'; }, reduz ? 0 : 650);
}

// ==========================================
// DERROTA: o herói cai e aparece um painel com a penalidade inteira.
// ==========================================
function animarQuedaHeroi() {
    const el = document.getElementById('sprite-player');
    if (!el) return;
    const reduz = combateReduzMovimento();
    if (typeof el.animate === 'function') {
        const quadros = reduz ? [
            { opacity: 1, filter: 'grayscale(0)' },
            { opacity: 0, filter: 'grayscale(1)' }
        ] : [
            { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, filter: 'brightness(1) grayscale(0)' },
            { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, filter: 'brightness(2.2) grayscale(0)', offset: 0.12 },
            { transform: 'translate(-6%, 6%) rotate(-12deg)', opacity: 0.85, filter: 'brightness(0.8) grayscale(0.7)', offset: 0.55 },
            { transform: 'translate(-12%, 16%) rotate(-24deg)', opacity: 0, filter: 'brightness(0.5) grayscale(1)' }
        ];
        try { el.animate(quadros, { duration: reduz ? 600 : 1000, easing: 'ease-in' }); } catch (e) {}
    }
    el.style.opacity = '0';
}

function eldoraEstiloDerrota() {
    if (document.getElementById('estilo-derrota-combate')) return;
    const estilo = document.createElement('style');
    estilo.id = 'estilo-derrota-combate';
    estilo.textContent = `
.vitoria-overlay.derrota-overlay{background:radial-gradient(ellipse at 50% 40%,rgba(69,10,10,.55),rgba(2,6,23,.92));}
.derrota-overlay .vitoria-cartao{border-color:rgba(248,113,113,.7);box-shadow:0 20px 50px rgba(0,0,0,.7),0 0 40px rgba(220,38,38,.25),inset 0 1px rgba(254,202,202,.08);}
.derrota-overlay .vitoria-raios{background:repeating-conic-gradient(from 0deg,rgba(220,38,38,.18) 0deg 8deg,rgba(220,38,38,0) 8deg 22deg);}
.derrota-overlay .vitoria-titulo{background:linear-gradient(180deg,#fee2e2 0%,#f87171 40%,#b91c1c 75%,#7f1d1d 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 2px 0 #3b0a0a) drop-shadow(0 0 14px rgba(220,38,38,.5));}
.derrota-perdas{display:flex;gap:8px;margin:0 0 12px;}
.derrota-perda{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:10px 6px;border:1px solid rgba(248,113,113,.3);border-radius:12px;background:rgba(40,8,8,.55);}
.derrota-perda b{color:#fca5a5;font:900 20px/1 'Segoe UI',Arial,sans-serif;}
.derrota-perda span{color:#cbd5e1;font:700 11px/1.2 'Segoe UI',Arial,sans-serif;letter-spacing:.6px;text-transform:uppercase;}
.derrota-dica{margin:0 0 12px;color:#94a3b8;font-size:12px;}
.derrota-overlay .vitoria-botao{background:linear-gradient(110deg,#e2e8f0,#94a3b8);border-color:#cbd5e1;color:#0f172a;}`;
    document.head.appendChild(estilo);
}

function mostrarPainelDerrota(ouroPerdido, xpPerdido) {
    const tela = document.getElementById('tela-combate-global');
    if (!tela) return;
    eldoraEstiloDerrota();
    document.querySelectorAll('.vitoria-overlay').forEach(e => e.remove());
    const reduz = combateReduzMovimento();
    const nomeMob = window.dadosCombateAtual?.mobNome || document.getElementById('hud-nome-mob')?.innerText || 'o inimigo';
    const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };

    const overlay = el('div', 'vitoria-overlay derrota-overlay' + (reduz ? ' sem-movimento' : ''));
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Derrota');
    const cartao = el('div', 'vitoria-cartao');
    const topo = el('div', 'vitoria-topo');
    topo.append(el('div', 'vitoria-raios'), el('h2', 'vitoria-titulo', 'DERROTA'));
    cartao.appendChild(topo);
    cartao.appendChild(el('div', 'vitoria-sub vit-linha-anim', `Você desmaiou diante de ${nomeMob}.`));

    const ouro = Math.max(0, Number(ouroPerdido) || 0);
    const xp = Math.max(0, Number(xpPerdido) || 0);
    if (ouro > 0 || xp > 0) {
        const perdas = el('div', 'derrota-perdas vit-linha-anim');
        const bloco = (valor, rotulo) => { const b = el('div', 'derrota-perda'); b.append(el('b', '', `-${valor.toLocaleString('pt-BR')}`), el('span', '', rotulo)); return b; };
        perdas.append(bloco(ouro, 'Ouro'), bloco(xp, 'XP'));
        cartao.appendChild(perdas);
    } else {
        cartao.appendChild(el('div', 'derrota-dica vit-linha-anim', 'Nenhuma perda desta vez.'));
    }
    cartao.appendChild(el('div', 'derrota-dica vit-linha-anim', 'Recupere a vida e tente de novo.'));

    const botao = el('button', 'vitoria-botao vit-linha-anim', 'Voltar');
    botao.type = 'button';
    botao.addEventListener('click', () => {
        overlay.remove();
        if (typeof sairDaArena === 'function') sairDaArena();
    });
    cartao.appendChild(botao);
    [...cartao.querySelectorAll('.vit-linha-anim')].forEach((n, i) => { n.style.animationDelay = (reduz ? 0 : 0.25 + i * 0.12) + 's'; });
    overlay.appendChild(cartao);
    tela.appendChild(overlay);
}

function finalizarAnimacaoCombate(dados) {
    if (window.dadosCombateAtual) {
        window.dadosCombateAtual.rodadaVisualPendente = false;
        delete window.dadosCombateAtual.estadoGrupoAposAnimacao;
    }
    if (window.salaCombateGrupoAtual && window.estadoCombateGrupoAtual) {
        window.estadoCombateGrupoAtual.estado = dados.vitoria ? 'vitoria' : 'derrota';
    }
    const log1 = document.getElementById('log-texto-1');
    const log2 = document.getElementById('log-texto-2');

    const autoCombateEstavaAtivo = !!window.autoCombateCacadaAtivo;

    if (typeof window.pararAutoCombateCacada === "function") {
        window.pararAutoCombateCacada("fim da batalha");
    }
    
    if (dados.vitoria) {
        registrarEventoLogCombate({ actor: "Sistema", title: "Vitória", detail: `Vitória sobre ${window.dadosCombateAtual.mobNome || "o inimigo"}.`, tone: "support", flag: "Combate encerrado" });
        
        let barraHpMob = document.getElementById('bar-hp-mob');
        if (barraHpMob) barraHpMob.style.width = '0%';
        
        const valMob = document.getElementById('val-hp-mob');
        // Criatura desconhecida: os números continuam ocultos também na vitória.
        if (valMob) valMob.innerText = window.dadosCombateAtual.nivelConhecimento === 0 ? '??? / ???' : `0/${window.dadosCombateAtual.mobHpMax}`;

        const mobSprite = document.getElementById('sprite-mob');
        if (mobSprite && !(window.dadosCombateAtual && window.dadosCombateAtual.morteMonstroAnimada)) animarMorteMonstro();
        definirFaseLogCombate("Vitória");

        // Gatilho de Level Up vindo do Python
        if (dados.recompensas && dados.recompensas.lv_up) {
            window.subiuDeNivelNestaLuta = true;
            window.dadosCombateAtual.novoNivelConfirmado = dados.recompensas.new_level;
        }

    } else {
        const ouro = dados.ouro_perdido || 0; 
        const xp = dados.xp_perdido || 0;
        registrarEventoLogCombate({ actor: "Sistema", title: "Derrota", detail: `Você desmaiou. Penalidade: -${ouro} Ouro e -${xp} XP.`, tone: "enemy", flag: "Combate encerrado" });

        definirFaseLogCombate("Derrota");
        if (!autoCombateEstavaAtivo) {
            setTimeout(() => {
                try { mostrarPainelDerrota(ouro, xp); } catch (e) { console.warn('[COMBATE] Painel de derrota:', e); }
            }, combateReduzMovimento() ? 0 : 400);
        }
    }
    
    document.getElementById('menu-botoes').style.display = "none";
    document.getElementById('botoes-fim-batalha').style.display = "flex";
    atualizarBotaoRetornoGrupo();

    // 🤖 AUTO FARM
    // Se a batalha veio da Auto Caçada, volta ao mapa sozinho.
    if (autoCombateEstavaAtivo) {
        setTimeout(() => {
            const telaCombate = document.getElementById("tela-combate-global");
            const botoesFim = document.getElementById("botoes-fim-batalha");

            const combateAberto =
                telaCombate &&
                telaCombate.style.display !== "none" &&
                getComputedStyle(telaCombate).display !== "none";

            const fimAberto =
                botoesFim &&
                botoesFim.style.display !== "none" &&
                getComputedStyle(botoesFim).display !== "none";

            if (combateAberto && fimAberto && typeof sairDaArena === "function") {
                sairDaArena();
            }
        }, 2200);
    }

    if (dados.vitoria) {

        const gold = dados.recompensas?.gold || 0;
        const xpGanho = dados.recompensas?.xp || 0;
        
        // ==========================================
        // 📦 LOGICA DE ITENS (COM AVISO DE VAZIO) 📦
        // ==========================================
        const itensDropados = dados.recompensas?.itens || dados.recompensas?.drops || dados.recompensas?.loot || [];
        // Guardado para o mapa mostrar os itens no chão ao voltar (só visual; já estão na mochila).
        window.__eldoraUltimoLoot = Array.isArray(itensDropados) ? itensDropados.slice() : [];
        window.__eldoraUltimoOuro = Number(gold) || 0;
        // Painel de vitória depois da morte do monstro (~0,7 s).
        setTimeout(() => {
            try {
                mostrarPainelVitoria(gold, xpGanho, itensDropados, !!(dados.recompensas && dados.recompensas.lv_up), dados.recompensas && dados.recompensas.new_level, dados.treino);
            } catch (e) { console.warn('[COMBATE] Painel de vitória:', e); }
        }, combateReduzMovimento() ? 0 : 1150);
        const nomesItens = itensDropados.map(item => typeof item === "string" ? item : (item.nome || item.name || item.item_id || "Item"));
        registrarEventoLogCombate({
            actor: "Recompensas",
            title: "Vitória concluída",
            detail: `+${gold} Ouro • +${xpGanho} XP • ${nomesItens.length ? nomesItens.join(", ") : "nenhum item encontrado"}.`,
            value: `+${gold}`,
            unit: "OURO",
            tone: "support"
        });
    }
}

function tremerArena() {
    const arena = document.getElementById('arena-box');
    if (!arena || combateReduzMovimento()) return;
    arena.classList.remove('shake-animation');
    void arena.offsetWidth;
    arena.classList.add('shake-animation');
    setTimeout(() => arena.classList.remove('shake-animation'), 300);
}

function sairDaArena(retornoConfirmado = false) {
    document.querySelectorAll('.vitoria-overlay').forEach(e => e.remove());

    // =====================================================
    // 🔓 LIBERA A TRAVA DO TURNO AO ENCERRAR A BATALHA
    // =====================================================
    //
    // Vitória/derrota deixa bloqueioDeTurno = true para
    // impedir novas ações enquanto a tela final está aberta.
    //
    // Ao voltar para o mapa essa trava precisa ser zerada,
    // senão a próxima batalha abre mas nenhum botão responde.
    // =====================================================

    window.bloqueioDeTurno = false;

    const sala = window.estadoCombateGrupoAtual;
    if (!retornoConfirmado && window.salaCombateGrupoAtual && sala?.tipo === 'cacada') {
        if (String(sala.lider_id) !== String(localStorage.getItem('jogadorEldoraID')) || retornoGrupoPendente) return;
        const socket = window.eldoraSocket || window.socket;
        if (!socket?.connected) { window.alertaEldora?.('Grupo', 'Aguarde a conexão voltar para retornar com o grupo.', 'erro'); return; }
        const salaId = window.salaCombateGrupoAtual;
        retornoGrupoPendente = true;
        atualizarBotaoRetornoGrupo();
        socket.timeout(8000).emit('retornarGrupoMapa', {sala_id:salaId}, (erro, resposta) => {
            if (String(window.salaCombateGrupoAtual) !== String(salaId)) return;
            retornoGrupoPendente = false;
            if (!erro && resposta?.success) receberRetornoGrupo(resposta.sala);
            else {
                atualizarBotaoRetornoGrupo();
                window.alertaEldora?.('Grupo', resposta?.error || 'Não foi possível confirmar o retorno. Tente novamente.', 'erro');
            }
        });
        return;
    }
    fecharSeletorAlvoGrupo();
    if (window.AudioManager) {
        window.AudioManager.pararTudo();
        const regAtual = localStorage.getItem("eldora_lastRegiao") || "capital_eldora";
        if (regAtual === 'capital_eldora') window.AudioManager.tocarMusica('bgm_capital');
    }
    
    const btnMute = document.getElementById('btn-mute-global');
    if (btnMute) btnMute.style.display = 'block';
    
    if (window.dadosCombateAtual) window.dadosCombateAtual.rodadaVisualCancelada = true;
    document.getElementById('tela-combate-global').style.display = 'none';

    // Restaura menu, passe, chat, online e HUD depois da luta
    restaurarUiMapaDepoisCombate();

    const hudMapa = document.getElementById('hud-moderno');
    if (hudMapa) hudMapa.style.display = 'flex';

    const partyHud = document.getElementById('eldora-party-hud');
    if (partyHud) partyHud.style.display = 'block';

    if (window.dadosCombateAtual && window.subiuDeNivelNestaLuta) {
        const nivelNovo = window.dadosCombateAtual.novoNivelConfirmado || "";
        if (typeof window.animarLevelUpNoMapa === 'function') {
            window.animarLevelUpNoMapa(nivelNovo);
        }
        window.subiuDeNivelNestaLuta = false;
    }

    if (window.dadosCombateAtual && window.dadosCombateAtual.mobHpAtual <= 0) {
        // Itens da vitória caem no chão onde o monstro estava (antes de removê-lo do mapa).
        if (window.EldoraLootMapa && window.__eldoraUltimoLoot) {
            try { window.EldoraLootMapa.soltarDaVitoria(window.__eldoraUltimoLoot, window.dadosCombateAtual.spawnId, window.__eldoraUltimoOuro); } catch (e) {}
        }
        window.__eldoraUltimoLoot = null;
        window.__eldoraUltimoOuro = 0;
        // Tenta apagar pelo Phaser (Caminho antigo)
        if (window.jogoEldora) {
            let cenaMapa = window.jogoEldora.scene.getScene('MapaScene');
            if (cenaMapa && cenaMapa.motorCacada) {
                cenaMapa.motorCacada.removerMob(window.dadosCombateAtual.spawnId);
            }
        }
        
        // 📡 ROTA INFALÍVEL: Dispara um grito global para o mapa_cacada.js ouvir!
        document.dispatchEvent(new CustomEvent('mobZumbiDerrubado', { 
            detail: { spawn_id: window.dadosCombateAtual.spawnId } 
        }));
    }

    if (window.dadosCombateAtual && window.dadosCombateAtual.playerHpAtual <= 0) {
        if (window.jogoEldora) {
            let cenaMapa = window.jogoEldora.scene.getScene('MapaScene');
            if (cenaMapa) {
                cenaMapa.iniciarFuneralNoLocal(); 
            }
        }
    } else {
        if (typeof carregarReino === 'function') carregarReino();
    }

    window.salaCombateGrupoAtual = null;
    window.estadoCombateGrupoAtual = null;

    const grupoContainer = document.getElementById('grupo-combate-container');
    if (grupoContainer) {
        grupoContainer.style.display = 'none';
        grupoContainer.innerHTML = '';
    }
    
    travarMapaDuranteCombate(false);

    // 🤖 AUTO CAÇADA CONTÍNUA
    // Se a Auto Caçada estava ligada antes do combate,
    // ela retoma a busca pelo próximo mob ao voltar para o mapa.
    try {
        const morreuNaBatalha =
            window.dadosCombateAtual &&
            Number(window.dadosCombateAtual.playerHpAtual || 0) <= 0;

        if (window.jogoEldora) {
            const cenaMapa = window.jogoEldora.scene.getScene("MapaScene");

            if (cenaMapa && cenaMapa.motorCacada) {
                if (morreuNaBatalha) {
                    cenaMapa.motorCacada.pararAutoCacada("jogador morreu na batalha", true);
                } else if (
                    cenaMapa.motorCacada.autoCacadaAtiva &&
                    typeof cenaMapa.motorCacada.retomarAutoCacadaDepoisCombate === "function"
                ) {
                    cenaMapa.motorCacada.retomarAutoCacadaDepoisCombate();
                }
            }
        }
    } catch (e) {
        console.warn("⚠️ Erro ao retomar Auto Caçada depois do combate:", e);
    }
}

window.animarInvestidaSprite = function(alvoId) {
    const el = document.getElementById(alvoId);
    if (!el) return Promise.resolve();
    
    const isPlayer = alvoId === 'sprite-player';
    if (combateReduzMovimento()) {
        return el.animate([
            { filter: 'brightness(1)' }, { filter: 'brightness(1.6)' }, { filter: 'brightness(1)' }
        ], { duration: 300 }).finished.catch(() => undefined);
    }
    // Avança ~18% da largura da arena (acompanha o tamanho dos bonecos) e recua um pouco ao voltar.
    const largura = larguraArenaCombate(el);
    const sentido = isPlayer ? 1 : -1;
    const moveX = `${Math.round(largura * 0.18) * sentido}px`;
    // Diagonal: o monstro fica mais alto (ao fundo), então a investida sobe/desce na direção do alvo.
    const arenaInvestida = el.closest && el.closest('#arena-box');
    const alturaArena = arenaInvestida ? arenaInvestida.getBoundingClientRect().height : largura * 0.75;
    const moveY = `${Math.round(alturaArena * -0.14) * sentido}px`;
    const recuoX = `${Math.round(largura * -0.015) * sentido}px`;
    const rot = isPlayer ? '5deg' : '-5deg';

    const movimento = el.animate([
        { transform: 'translate(0, 0) rotate(0) scale(1)', offset: 0 },
        { transform: `translate(${moveX}, ${moveY}) rotate(${rot}) scale(1.06)`, offset: 0.35 },
        { transform: `translate(${moveX}, ${moveY}) rotate(${rot}) scale(1.02)`, offset: 0.52 },
        { transform: `translate(${recuoX}, 0) rotate(0) scale(1)`, offset: 0.85 },
        { transform: 'translate(0, 0) rotate(0) scale(1)', offset: 1 }
    ], { duration: 560, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' });
    return movimento.finished.catch(() => undefined);
}

function animarEsquivaCombate(alvoId) {
    const el = document.getElementById(alvoId);
    if (!el) return Promise.resolve();
    const recuo = alvoId === "sprite-mob" ? "18px" : "-18px";
    const movimento = el.animate([
        { transform: "translate(0, 0)", opacity: 1 },
        { transform: `translate(${recuo}, 0)`, opacity: 0.58, offset: 0.45 },
        { transform: "translate(0, 0)", opacity: 1 }
    ], { duration: 420, easing: "ease-out" });
    return movimento.finished.catch(() => undefined);
}

function animarDefesaCombate(alvoId) {
    const el = document.getElementById(alvoId);
    if (!el) return Promise.resolve();
    const animacao = el.animate([
        { transform: "translate(0,0)", filter: "brightness(1)" },
        { transform: "translate(0,-5px)", filter: "brightness(1.7) saturate(1.35)" },
        { transform: "translate(0,0)", filter: "brightness(1)" }
    ], { duration: 360, easing: "ease-out" });
    return animacao.finished.catch(() => undefined);
}

window.animarDanoSprite = function(alvoId, critico = false) {
    const el = document.getElementById(alvoId);
    if (!el) return;
    const reduz = combateReduzMovimento();
    // Crítico: pequena pausa (~60 ms) no impacto antes do recuo.
    const atraso = critico ? 60 : 0;

    if (!reduz) {
        const sentido = alvoId === 'sprite-player' ? -1 : 1;
        const recuo = Math.round(larguraArenaCombate(el) * (critico ? 0.06 : 0.04)) * sentido;
        el.animate([
            { transform: 'translate(0, 0)' },
            { transform: `translate(${recuo}px, 0)`, offset: 0.3 },
            { transform: 'translate(0, 0)' }
        ], { duration: 320, delay: atraso, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
    }

    el.animate([
        { filter: 'brightness(1) saturate(1)' },
        { filter: 'brightness(3) saturate(0)', offset: 0.15 },
        { filter: 'brightness(1) saturate(1)' }
    ], { duration: 260, delay: atraso });

    if (critico) {
        tremerArena();
        socoCamera();
    }
}

// ==========================================
// EFEITOS POR ELEMENTO (só visual). O elemento vem do nome/id da habilidade,
// porque o banco de habilidades só diz "physical" ou "magic".
// ==========================================
const ELEMENTOS_COMBATE = [
    // Sagrado primeiro: "Chama Sagrada" é fogo sagrado, deve sair dourado.
    ['sagrado', /sagrad|divin|holy|luz|celest|santo|bencao|aegis|egide|anjo/],
    ['fogo', /fogo|fire|chama|flame|meteor|magma|inferno|brasa|queim|ignea|fenix/],
    ['gelo', /gelo|ice|frost|congel|nevasca|glacial|frio|cristal de gelo/],
    ['raio', /raio|trov|lightning|thunder|eletri|choque|relampag|tempest|storm/],
    ['sombra', /sombr|trevas|shadow|dark|morte|ceifador|reaper|necro|esquelet|alma|void|abismo|noite/],
    ['veneno', /venen|poison|tox|praga|acido|peste/]
];
const CORES_ELEMENTO = { fogo: '#ff8a3d', gelo: '#7dd3fc', raio: '#fde047', sagrado: '#fcd34d', sombra: '#c084fc', veneno: '#86efac', arcano: '#a5b4fc' };

function elementoDaHabilidade(skillId, skillNome, animEffect) {
    const skillDb = skillId && window.perfilDadosGlobais && window.perfilDadosGlobais.database_skills ? window.perfilDadosGlobais.database_skills[skillId] : null;
    const texto = [skillId, skillNome, animEffect, skillDb && (skillDb.display_name || skillDb.name || skillDb.nome), skillDb && skillDb.element]
        .filter(Boolean).join(' ').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const [elemento, padrao] of ELEMENTOS_COMBATE) if (padrao.test(texto)) return elemento;
    return 'arcano';
}

function animarElemento(alvoId, elemento) {
    const alvo = document.getElementById(alvoId);
    const arena = alvo && alvo.parentElement;
    if (!alvo || !arena) return;
    const reduz = combateReduzMovimento();
    const cor = CORES_ELEMENTO[elemento] || CORES_ELEMENTO.arcano;
    const cx = alvo.offsetLeft + alvo.offsetWidth / 2;
    const cy = alvo.offsetTop + alvo.offsetHeight * 0.55;
    const tam = Math.max(60, alvo.offsetHeight);
    const fx = document.createElement('div');
    fx.className = `fx-elem fx-${elemento}`;
    fx.style.left = cx + 'px';
    fx.style.top = cy + 'px';
    fx.style.setProperty('--tam', tam + 'px');
    fx.style.setProperty('--cor', cor);
    fx.style.setProperty('--topo', (-cy) + 'px');
    if (!reduz) {
        const qtd = { fogo: 8, gelo: 7, veneno: 8, sombra: 1, sagrado: 1, raio: 1, arcano: 6 }[elemento] || 6;
        for (let i = 0; i < qtd; i++) {
            const p = document.createElement('i');
            const ang = (i / qtd) * 360 + Math.random() * 25;
            p.style.setProperty('--ang', ang + 'deg');
            p.style.setProperty('--dx', (Math.random() * 2 - 1).toFixed(2));
            p.style.animationDelay = (Math.random() * 0.12).toFixed(2) + 's';
            fx.appendChild(p);
        }
    }
    arena.appendChild(fx);
    setTimeout(() => fx.remove(), 900);
    // Clarão de tela na cor do elemento e tom no alvo.
    const flash = document.createElement('div');
    flash.className = 'fx-elem-flash';
    flash.style.setProperty('--cor', cor);
    arena.appendChild(flash);
    setTimeout(() => flash.remove(), 450);
    const tons = { fogo: 'sepia(1) saturate(4) hue-rotate(-20deg) brightness(1.2)', gelo: 'saturate(.6) hue-rotate(160deg) brightness(1.25)', raio: 'brightness(2.2) saturate(.3)', sagrado: 'sepia(.8) saturate(3) brightness(1.5)', sombra: 'brightness(.55) saturate(1.6) hue-rotate(230deg)', veneno: 'sepia(1) saturate(3) hue-rotate(60deg)' };
    if (tons[elemento]) alvo.animate([{ filter: 'none' }, { filter: tons[elemento], offset: .3 }, { filter: 'none' }], { duration: 520 });
}

// ==========================================
// "CÂMERA": soco no crítico, câmera lenta no golpe final e cartão de chefe/elite.
// Usa a propriedade scale (separada do transform do tremor). Desligado com "reduzir movimento".
// ==========================================
function socoCamera() {
    const arena = document.getElementById('arena-box');
    if (!arena || combateReduzMovimento() || typeof arena.animate !== 'function') return;
    try { arena.animate([{ scale: '1' }, { scale: '1.045', offset: 0.3 }, { scale: '1' }], { duration: 320, easing: 'ease-out' }); } catch (e) {}
}

function golpeFinalCamera() {
    const arena = document.getElementById('arena-box');
    if (!arena) return;
    const flash = document.createElement('div');
    flash.className = 'fx-golpe-final';
    arena.appendChild(flash);
    setTimeout(() => flash.remove(), 700);
    if (combateReduzMovimento() || typeof arena.animate !== 'function') return;
    try {
        arena.animate([{ scale: '1', filter: 'none' }, { scale: '1.07', filter: 'saturate(1.25) contrast(1.06)', offset: 0.45 }, { scale: '1', filter: 'none' }],
            { duration: 1150, easing: 'cubic-bezier(.2,.8,.3,1)' });
    } catch (e) {}
}

function mostrarCartaoChefe(nome, tipo, nivel) {
    const arena = document.getElementById('arena-box');
    if (!arena) return;
    arena.querySelectorAll('.cartao-chefe').forEach(e => e.remove());
    const cartao = document.createElement('div');
    cartao.className = 'cartao-chefe cartao-' + String(tipo || '').toLowerCase() + (combateReduzMovimento() ? ' sem-movimento' : '');
    const rotulo = document.createElement('span');
    rotulo.className = 'cartao-chefe-tipo';
    rotulo.textContent = tipo || 'CHEFE';
    const titulo = document.createElement('strong');
    titulo.textContent = nome || 'Inimigo';
    cartao.append(rotulo, titulo);
    if (nivel) {
        const nv = document.createElement('small');
        nv.textContent = `Nível ${nivel}`;
        cartao.appendChild(nv);
    }
    arena.appendChild(cartao);
    setTimeout(() => cartao.remove(), 2300);
}

// Morte do monstro: flash, tomba para trás, afunda e some numa fumaça.
function animarMorteMonstro() {
    const el = document.getElementById('sprite-mob');
    if (!el) return;
    if (window.__eldoraAnimMorteMob) window.__eldoraAnimMorteMob.cancel();
    const reduz = combateReduzMovimento();
    const quadros = reduz ? [
        { opacity: 1, filter: 'brightness(1)' },
        { opacity: 1, filter: 'brightness(3) saturate(0)', offset: 0.2 },
        { opacity: 0, filter: 'brightness(1)' }
    ] : [
        { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, filter: 'brightness(1)' },
        { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, filter: 'brightness(3) saturate(0)', offset: 0.15 },
        { transform: 'translate(6%, 4%) rotate(14deg)', opacity: 0.9, filter: 'brightness(1.3) saturate(0.4)', offset: 0.5 },
        { transform: 'translate(10%, 18%) rotate(22deg)', opacity: 0, filter: 'brightness(0.6) saturate(0)' }
    ];
    // Golpe final: clarão branco e morte em câmera lenta, com a câmera chegando perto.
    golpeFinalCamera();
    const anim = el.animate(quadros, { duration: reduz ? 700 : 1150, easing: 'ease-in' });
    window.__eldoraAnimMorteMob = anim;
    // Ao terminar, o estilo fixo mantém o monstro escondido (a próxima luta volta para 1).
    el.style.opacity = '0';
    anim.finished.then(() => { if (window.__eldoraAnimMorteMob === anim) window.__eldoraAnimMorteMob = null; }).catch(() => undefined);

    if (!reduz && el.parentElement) {
        const fumaca = document.createElement('div');
        fumaca.className = 'combate-fumaca';
        fumaca.style.left = (el.offsetLeft + el.offsetWidth / 2) + 'px';
        fumaca.style.top = (el.offsetTop + el.offsetHeight * 0.75) + 'px';
        fumaca.style.animationDelay = '0.3s';
        el.parentElement.appendChild(fumaca);
        setTimeout(() => fumaca.remove(), 1300);
    }
}

// Adicione ao final do seu combate.js

window.abrirMenuItens = function() {
    const p = window.perfilDadosGlobais || {}; 
    let container = document.getElementById('menu-itens-combate');
    
    if (!container) {
        container = document.createElement('div');
        container.id = 'menu-itens-combate';
        // Fundo escuro elegante com bordas vermelhas (Tema de Sangue/Cura)
        container.style = "display:none; position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); background: linear-gradient(180deg, rgba(15,23,42,0.98) 0%, rgba(2,6,23,0.98) 100%); backdrop-filter: blur(10px); padding:20px; border:1px solid #334155; border-top: 3px solid #ef4444; border-bottom: 3px solid #ef4444; border-radius:8px; z-index:10000; width: 290px; box-shadow: 0 10px 40px rgba(0,0,0,0.9); text-align: center;";
        document.getElementById('combate-arena').appendChild(container);
    }
    
    let inventarioBruto = p.inventory || p.inventario || {};
    if (typeof inventarioBruto === 'string') {
        try { inventarioBruto = JSON.parse(inventarioBruto); } catch(e) { inventarioBruto = {}; }
    }

    let itensArray = [];
    if (Array.isArray(inventarioBruto)) {
        itensArray = inventarioBruto; 
    } else {
        itensArray = Object.entries(inventarioBruto).map(([k, v]) => {
            return typeof v === 'object' ? { id: k, ...v } : { id: k, quantity: v };
        });
    }

    container.style.display = 'block';
    // Título Centralizado com Ícone
    container.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 15px; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 10px;">
            <span style="font-size: 20px; filter: drop-shadow(0 0 5px #ef4444);">🧪</span>
            <h3 style="margin:0; color:#f87171; font-family:'Cinzel', serif; font-size:18px; text-shadow:0 0 10px rgba(239, 68, 68, 0.4); letter-spacing: 1px;">Cinto de Poções</h3>
        </div>
    `;

    // Grid Perfeito com 3 colunas
    const grid = document.createElement('div');
    grid.style = "display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; justify-items: center; max-height: 250px; overflow-y: auto; padding: 5px 0; scrollbar-width: thin; scrollbar-color: #ef4444 transparent;";

    let encontrouPocao = false;

    for (const item of itensArray) {
        const itemId = item.id || item.base_id || "";
        
        // Filtro de Ferro
        if (itemId.startsWith('pocao_cura') || itemId.startsWith('pocao_mana')) {
            
            const qtd = Number(item.quantity || item.qtd || item.quantidade || 0);
            if (qtd <= 0) continue;

            encontrouPocao = true;
            
            // Corrige o nome chato para o português correto ("Pocao" -> "Poção")
            let nomeExibicao = itemId.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
            nomeExibicao = nomeExibicao.replace('Pocao', 'Poção').replace('Media', 'Média').replace('Magica', 'Mágica');

            // Magia das Cores: Poção de Mana brilha em azul, Poção de Cura em vermelho!
            const isMana = itemId.includes('mana');
            const corTema = isMana ? '#3b82f6' : '#ef4444';
            const corTemaFundo = isMana ? 'rgba(59, 130, 246, 0.1)' : 'rgba(239, 68, 68, 0.1)';

            const imgUrl = `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/itens/consumiveis/${itemId}.png?v=${new Date().getTime()}`;
            const fallbackIcon = `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/itens/consumiveis/${isMana ? 'pocao_mana_leve' : 'pocao_cura_leve'}.png`;

            const btn = document.createElement('div');
            btn.style = "display:flex; flex-direction:column; align-items:center; cursor:pointer; width: 100%; position: relative;";
            
            btn.onclick = () => {
                container.style.display = 'none';
                window.executarAcaoTurno('usar_item', itemId, nomeExibicao);
            };

            // O Slot do Item (Formato Quadrado Profundo)
            btn.innerHTML = `
                <div class="pocao-slot" style="position:relative; width: 60px; height: 60px; background: ${corTemaFundo}; border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; box-shadow: inset 0 0 15px rgba(0,0,0,0.9); transition: 0.2s; display: flex; align-items: center; justify-content: center;">
                    <img src="${imgUrl}" onerror="this.onerror=null; this.src='${fallbackIcon}'" style="width: 75%; height: 75%; object-fit: contain; filter: drop-shadow(0 5px 5px rgba(0,0,0,0.8)); transition: 0.2s;" class="pocao-img">
                    
                    <div style="position: absolute; bottom: -8px; right: -8px; background: ${corTema}; color: #fff; font-size: 11px; font-weight: 900; border-radius: 6px; padding: 2px 6px; border: 2px solid #0f172a; box-shadow: 0 3px 5px rgba(0,0,0,0.8); font-family: 'Arial', sans-serif; letter-spacing: 0.5px;">x${qtd}</div>
                </div>
                <div style="margin-top: 12px; font-size: 11px; color: #cbd5e1; font-weight: bold; text-shadow: 1px 1px 2px #000; line-height: 1.1; font-family: 'Cinzel', serif;">${nomeExibicao}</div>
            `;

            // Animação Hover focada no Slot Quadrado
            btn.onmouseover = () => {
                const slot = btn.querySelector('.pocao-slot');
                const img = btn.querySelector('.pocao-img');
                if(slot) { slot.style.borderColor = corTema; slot.style.boxShadow = `0 0 15px ${corTema}88, inset 0 0 10px ${corTema}22`; }
                if(img) { img.style.transform = 'scale(1.15) translateY(-2px)'; }
            };
            btn.onmouseout = () => {
                const slot = btn.querySelector('.pocao-slot');
                const img = btn.querySelector('.pocao-img');
                if(slot) { slot.style.borderColor = 'rgba(255,255,255,0.05)'; slot.style.boxShadow = 'inset 0 0 15px rgba(0,0,0,0.9)'; }
                if(img) { img.style.transform = 'scale(1) translateY(0)'; }
            };

            grid.appendChild(btn);
        }
    }

    if (!encontrouPocao) {
        grid.innerHTML = `<div style="grid-column: 1 / -1; color: #64748b; font-size: 13px; font-style: italic; padding: 20px 0;">O teu cinto de poções está vazio.</div>`;
    }

    container.appendChild(grid);

    // Botão Fechar Minimalista
    const fecharBtn = document.createElement('button');
    fecharBtn.innerText = "Fechar Cinto";
    fecharBtn.style = "margin-top: 15px; background: transparent; color: #94a3b8; border: 1px solid #475569; padding: 8px 0; border-radius: 8px; cursor: pointer; font-family: 'Cinzel', serif; font-weight: bold; transition: 0.2s; width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.3);";
    fecharBtn.onmouseover = () => { fecharBtn.style.color = "#fff"; fecharBtn.style.borderColor = "#94a3b8"; fecharBtn.style.background = "rgba(255,255,255,0.05)"; };
    fecharBtn.onmouseout = () => { fecharBtn.style.color = "#94a3b8"; fecharBtn.style.borderColor = "#475569"; fecharBtn.style.background = "transparent"; };
    fecharBtn.onclick = () => container.style.display = 'none';

    container.appendChild(fecharBtn);
};
// ==========================================
// SUPORTE DE GRUPO: ESCOLHER ALVO / DETECTAR CURA
// ==========================================
function obterDadosSkillCombate(skillId) {
    const p = window.perfilDadosGlobais || {};
    const dbSkills = p.database_skills || {};
    const baseSkill = dbSkills[skillId] || {};

    const minhasSkills = p.skills_desbloqueadas || p.skills || {};
    const instancia = minhasSkills[skillId] || {};
    const raridade = instancia.rarity || "comum";

    const rarityData = baseSkill.rarity_effects?.[raridade] ||
                       baseSkill.rarity_effects?.comum ||
                       {};

    return {
        ...baseSkill,
        ...rarityData,
        effects: rarityData.effects || baseSkill.effects || {},
        rarity: raridade
    };
}

function skillEhSuporteGrupo(skillId) {
    const skill = obterDadosSkillCombate(skillId);
    const effects = skill.effects || {};

    return (
        skill.type === "support" ||
        effects.party_heal ||
        effects.party_mana ||
        effects.party_buff ||
        effects.self_heal_percent ||
        effects.target === "ally" ||
        effects.target === "party"
    );
}

function skillPrecisaEscolherAliado(skillId) {
    const skill = obterDadosSkillCombate(skillId);
    const effects = skill.effects || {};

    return effects.target === "ally";
}

function fecharSeletorAlvoGrupo() {
    const seletor = document.getElementById("seletor-alvo-grupo-combate");
    if (seletor) seletor.remove();
}

function abrirSeletorAlvoGrupo(skillId, nomeMagia) {
    fecharSeletorAlvoGrupo();

    const sala = window.estadoCombateGrupoAtual;
    if (!sala || !Array.isArray(sala.herois)) {
        window.executarAcaoTurno("magia", skillId, nomeMagia);
        return;
    }

    const arena = document.getElementById("combate-arena") || document.body;
    const meuId = String(localStorage.getItem("jogadorEldoraID") || "");

    const overlay = document.createElement("div");
    overlay.id = "seletor-alvo-grupo-combate";
    overlay.style.cssText = `
        position:absolute;
        inset:0;
        z-index:10050;
        background:rgba(2,6,23,0.70);
        backdrop-filter:blur(4px);
        display:flex;
        align-items:center;
        justify-content:center;
        pointer-events:auto;
    `;

    const caixa = document.createElement("div");
    caixa.style.cssText = `
        width:320px;
        max-width:92vw;
        background:linear-gradient(180deg, rgba(15,23,42,.98), rgba(2,6,23,.98));
        border:1px solid #38bdf8;
        border-top:3px solid #22c55e;
        border-radius:12px;
        box-shadow:0 15px 45px rgba(0,0,0,.85);
        padding:14px;
        font-family:Arial, sans-serif;
        color:#fff;
        text-align:center;
    `;

    caixa.innerHTML = `
        <div style="font-family:'Cinzel',serif; color:#86efac; font-size:17px; font-weight:900; margin-bottom:4px;">
            Escolha o alvo
        </div>
        <div style="color:#cbd5e1; font-size:12px; margin-bottom:12px;">
            ${nomeMagia || "Magia de Suporte"}
        </div>
    `;

    const lista = document.createElement("div");
    lista.style.cssText = `
        display:flex;
        flex-direction:column;
        gap:8px;
        max-height:260px;
        overflow-y:auto;
    `;

    sala.herois.forEach(h => {
        const idHeroi = String(h.char_id || h.id || h._id || "");
        if (!idHeroi) return;

        const nome = h.nome || h.character_name || "Herói";
        const souEu = idHeroi === meuId;

        const hpAtual = Number(h.current_hp ?? h.hp ?? 0);
        const hpMax = Number(h.max_hp || 100);
        const mpAtual = Number(h.current_mp ?? h.mp ?? 0);
        const mpMax = Number(h.max_mana || h.max_mp || 50);

        const pctHp = hpMax > 0 ? Math.max(0, Math.min(100, (hpAtual / hpMax) * 100)) : 0;
        const pctMp = mpMax > 0 ? Math.max(0, Math.min(100, (mpAtual / mpMax) * 100)) : 0;

        const morto = hpAtual <= 0;

        const btn = document.createElement("button");
        btn.disabled = morto;
        btn.style.cssText = `
            width:100%;
            border:1px solid ${souEu ? "#facc15" : "#334155"};
            background:${morto ? "rgba(69,10,10,.78)" : "rgba(8,15,30,.96)"};
            border-radius:10px;
            padding:8px;
            cursor:${morto ? "not-allowed" : "pointer"};
            opacity:${morto ? ".55" : "1"};
            color:#fff;
            text-align:left;
        `;

        btn.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                <span style="font-weight:900; font-size:13px; color:${souEu ? "#facc15" : "#e2e8f0"};">
                    ${morto ? "💀" : "✨"} ${nome}
                </span>
                <span style="font-size:10px; color:#94a3b8;">
                    ${souEu ? "VOCÊ" : "ALIADO"}
                </span>
            </div>

            <div style="height:7px; background:#020617; border-radius:5px; overflow:hidden; margin-bottom:4px;">
                <div style="height:100%; width:${pctHp}%; background:#22c55e;"></div>
            </div>

            <div style="height:5px; background:#020617; border-radius:5px; overflow:hidden;">
                <div style="height:100%; width:${pctMp}%; background:#3b82f6;"></div>
            </div>

            <div style="display:flex; justify-content:space-between; font-size:10px; color:#94a3b8; margin-top:3px;">
                <span>HP ${Math.floor(hpAtual)}/${hpMax}</span>
                <span>MP ${Math.floor(mpAtual)}/${mpMax}</span>
            </div>
        `;

        btn.onclick = () => {
            if (morto) return;
            fecharSeletorAlvoGrupo();
            window.executarAcaoTurno("magia", skillId, nomeMagia, idHeroi);
        };

        lista.appendChild(btn);
    });

    caixa.appendChild(lista);

    const cancelar = document.createElement("button");
    cancelar.innerText = "Cancelar";
    cancelar.style.cssText = `
        margin-top:12px;
        width:100%;
        background:transparent;
        color:#94a3b8;
        border:1px solid #475569;
        border-radius:8px;
        padding:8px;
        cursor:pointer;
        font-family:'Cinzel',serif;
        font-weight:bold;
    `;
    cancelar.onclick = fecharSeletorAlvoGrupo;

    caixa.appendChild(cancelar);
    overlay.appendChild(caixa);
    arena.appendChild(overlay);
}

function sincronizarMeuHudPelaSala(sala) {
    if (!sala || !Array.isArray(sala.herois) || !window.dadosCombateAtual) return;

    const meuId = String(localStorage.getItem("jogadorEldoraID") || "");
    const eu = sala.herois.find(h => String(h.char_id || h.id || h._id || "") === meuId);

    if (!eu) return;

    const hpAtual = Number(eu.current_hp ?? eu.hp ?? 0);
    const hpMax = Number(eu.max_hp || window.dadosCombateAtual.playerHpMax || 100);
    const mpAtual = Number(eu.current_mp ?? eu.mp ?? 0);
    const mpMax = Number(eu.max_mana || eu.max_mp || window.dadosCombateAtual.playerMpMax || 50);

    window.dadosCombateAtual.playerHpAtual = hpAtual;
    window.dadosCombateAtual.playerHpMax = hpMax;
    window.dadosCombateAtual.playerMpAtual = mpAtual;
    window.dadosCombateAtual.playerMpMax = mpMax;

    atualizarVisualBarra("bar-hp-player", hpAtual, hpMax);
    atualizarVisualBarra("bar-mp-player", mpAtual, mpMax, true);
}

// ==========================================
// HABILIDADES: emblema por tipo/elemento (quando falta a arte), faixa com o nome
// ao usar e redemoinho para golpes em área. Só visual.
// ==========================================
const GLIFOS_HABILIDADE = {
    lamina: '<path fill="#fff" d="M20.5 2.5 22 4l-9.2 9.2 1.6 1.6-1.4 1.4-1.6-1.6-3.1 3.1.7 2.1-1.4 1.4-2.1-2.1-2.8 2.8-1.4-1.4 2.8-2.8-2.1-2.1 1.4-1.4 2.1.7 3.1-3.1-1.6-1.6 1.4-1.4 1.6 1.6z"/>',
    redemoinho: '<g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M12 3.5a8.5 8.5 0 1 1-8.2 10.7"/><path d="M12 7a5 5 0 1 1-4.8 6.4"/><path d="M12 10.3a1.8 1.8 0 1 1-1.7 2.3"/></g><path fill="#fff" d="m2.2 12.6 1.6 3.1 2.9-2z"/>',
    fogo: '<path fill="#fff" d="M12 2c.8 3.6 5.5 5.2 5.5 10.5A5.5 5.5 0 0 1 6.5 12.5c0-2.6 1.4-3.9 2.3-6 .9 1.9 2.1 2.5 2.6 1.4C12 6.6 11.8 4.4 12 2z"/>',
    gelo: '<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="m9.5 4 2.5 2 2.5-2M9.5 20l2.5-2 2.5 2"/></g>',
    raio: '<path fill="#fff" d="M13.5 2 4.5 13.5h6.2L9.8 22l9.7-12.4h-6.3z"/>',
    sombra: '<path fill="#fff" d="M14.8 2.8A9.3 9.3 0 1 0 21.2 16 7.4 7.4 0 0 1 14.8 2.8z"/>',
    veneno: '<path fill="#fff" d="M12 2.2s7 7.8 7 12.8a7 7 0 0 1-14 0c0-5 7-12.8 7-12.8z"/>',
    sagrado: '<path fill="#fff" d="m12 1.8 2.3 6.4 6.6 1.6-5.3 4.1 1.6 6.6L12 16.8l-5.2 3.7 1.6-6.6-5.3-4.1 6.6-1.6z"/>',
    arcano: '<path fill="#fff" d="M11 2l1.9 5.6L18.5 9.5l-5.6 1.9L11 17l-1.9-5.6L3.5 9.5l5.6-1.9z"/><path fill="#fff" d="M18.5 13.5l1 2.6 2.5.9-2.5 1-1 2.5-.9-2.5-2.6-1 2.6-.9z"/>',
    cura: '<path fill="#fff" d="M9.6 3.5h4.8v6.1h6.1v4.8h-6.1v6.1H9.6v-6.1H3.5V9.6h6.1z"/>',
    escudo: '<path fill="#fff" d="M12 2 4 5.2v6.1c0 5 3.4 8.9 8 10.7 4.6-1.8 8-5.7 8-10.7V5.2z"/>'
};
const CORES_HABILIDADE = { lamina: '#e2a94a', redemoinho: '#94a3b8', cura: '#4ade80', escudo: '#60a5fa' };
const CLASSES_FISICAS = /^(guerreiro|berserker|assassino|cacador|monge|samurai|cavaleiro|lanceiro|bardo)/;

function categoriaHabilidade(skillId, nomeMagia) {
    const info = (window.perfilDadosGlobais?.database_skills || {})[skillId] || {};
    const efeitos = [info.effects || {}, ...Object.values(info.rarity_effects || {}).map(r => (r && r.effects) || {})];
    const texto = `${skillId || ''} ${nomeMagia || ''} ${info.display_name || ''}`.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
    let suporte = false;
    try { suporte = typeof skillEhSuporteGrupo === 'function' && skillEhSuporteGrupo(skillId); } catch (e) {}
    if (suporte || info.type === 'support') return /cura|heal|regener|vida|bencao/.test(texto) ? 'cura' : 'escudo';
    if (efeitos.some(e => e && e.aoe) || /redemoinho|giro|whirl|tornado|turbilh/.test(texto)) return 'redemoinho';
    const elemento = elementoDaHabilidade(skillId, nomeMagia, info.anim_effect);
    if (elemento !== 'arcano') return elemento;
    return CLASSES_FISICAS.test(String(skillId || '')) ? 'lamina' : 'arcano';
}

function iconeHabilidadeSvg(categoria) {
    const cor = CORES_HABILIDADE[categoria] || CORES_ELEMENTO[categoria] || CORES_ELEMENTO.arcano;
    const glifo = GLIFOS_HABILIDADE[categoria] || GLIFOS_HABILIDADE.arcano;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><radialGradient id="g" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="${cor}" stop-opacity=".95"/><stop offset=".65" stop-color="${cor}" stop-opacity=".35"/><stop offset="1" stop-color="#0b1220"/></radialGradient></defs>` +
        `<rect x="1.5" y="1.5" width="45" height="45" rx="9" fill="#0b1220"/><rect x="1.5" y="1.5" width="45" height="45" rx="9" fill="url(#g)" stroke="${cor}" stroke-width="2"/>` +
        `<g transform="translate(10 10) scale(1.17)" style="filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.8))">${glifo}</g></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Tenta a arte (pelo nome do ícone e pelo id da habilidade) e, se não houver, usa o emblema.
const iconesHabilidadeAusentes = new Set();
window.eldoraIconeHabilidadeFalhou = function (img) {
    const lista = String(img.dataset.alternativas || '').split('|').filter(Boolean);
    iconesHabilidadeAusentes.add(img.getAttribute('src'));
    while (lista.length && iconesHabilidadeAusentes.has(lista[0])) lista.shift();
    const proxima = lista.shift();
    img.dataset.alternativas = lista.join('|');
    if (proxima) { img.src = proxima; return; }
    img.onerror = null;
    img.src = img.dataset.emblema || '';
    img.style.objectFit = 'contain';
};

function htmlIconeHabilidade(skillId, nomeMagia, nomeIcone, estilo) {
    const base = 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/sprites/skills/';
    const emblema = iconeHabilidadeSvg(categoriaHabilidade(skillId, nomeMagia));
    const urls = [nomeIcone && nomeIcone !== 'default_skill' ? base + nomeIcone + '.png' : '', skillId ? base + skillId + '.png' : '']
        .filter((u, i, a) => u && a.indexOf(u) === i && !iconesHabilidadeAusentes.has(u));
    const primeira = urls.shift() || emblema;
    const sinal = primeira === emblema ? '' : ' onerror="eldoraIconeHabilidadeFalhou(this)"';
    return `<img src="${primeira}" data-alternativas="${urls.join('|')}" data-emblema="${emblema}"${sinal} alt="" style="${estilo}">`;
}

function eldoraEstiloHabilidades() {
    if (document.getElementById('estilo-habilidades-combate')) return;
    const estilo = document.createElement('style');
    estilo.id = 'estilo-habilidades-combate';
    estilo.textContent = `
.faixa-habilidade{position:absolute;left:0;right:0;top:21%;z-index:60;display:flex;justify-content:center;pointer-events:none;}
.faixa-habilidade > div{display:flex;align-items:center;gap:10px;max-width:88%;padding:7px 18px 7px 8px;border:1px solid var(--cor);border-radius:999px;
  background:linear-gradient(90deg,rgba(5,10,20,.92),rgba(15,23,42,.88));box-shadow:0 0 18px color-mix(in srgb,var(--cor) 45%,transparent),0 6px 16px rgba(0,0,0,.6);
  animation:faixaHab 1.25s cubic-bezier(.2,.8,.3,1) both;}
.faixa-habilidade img{width:34px;height:34px;flex:none;border-radius:8px;object-fit:cover;}
.faixa-habilidade b{overflow:hidden;color:#fff7e0;font:800 16px/1.15 Cinzel,Georgia,serif;letter-spacing:1px;text-overflow:ellipsis;white-space:nowrap;
  text-shadow:0 0 10px var(--cor),0 2px 3px #000;}
@keyframes faixaHab{0%{opacity:0;transform:scaleX(.6)}14%{opacity:1;transform:scaleX(1.04)}22%{transform:scaleX(1)}80%{opacity:1}100%{opacity:0;transform:scale(1.03)}}
.fx-redemoinho{position:absolute;z-index:12;pointer-events:none;width:var(--tam);height:var(--tam);margin:calc(var(--tam) / -2) 0 0 calc(var(--tam) / -2);border-radius:50%;
  background:repeating-conic-gradient(from 0deg,rgba(125,211,252,0) 0deg,rgba(186,230,253,.35) 40deg,rgba(255,255,255,1) 84deg,rgba(255,255,255,0) 90deg);
  -webkit-mask:radial-gradient(circle,transparent 36%,#000 42%,#000 66%,transparent 71%);mask:radial-gradient(circle,transparent 36%,#000 42%,#000 66%,transparent 71%);
  filter:drop-shadow(0 0 2px rgba(15,23,42,.95)) drop-shadow(0 0 12px rgba(125,211,252,.9));animation:fxRedemoinho 1.1s cubic-bezier(.25,.6,.35,1) both;}
@keyframes fxRedemoinho{0%{opacity:0;transform:rotate(0deg) scale(.4)}15%{opacity:1;transform:rotate(-160deg) scale(.9)}70%{opacity:1;transform:rotate(-720deg) scale(1.05)}100%{opacity:0;transform:rotate(-960deg) scale(1.3)}}
.fx-redemoinho-chao{position:absolute;z-index:11;pointer-events:none;width:var(--tam);height:calc(var(--tam) * .32);margin:calc(var(--tam) * -.16) 0 0 calc(var(--tam) / -2);border-radius:50%;
  border:3px solid rgba(224,242,254,.9);box-shadow:0 0 14px rgba(125,211,252,.85),inset 0 0 12px rgba(125,211,252,.6);animation:fxRedemoinhoChao 1s ease-out both;}
@keyframes fxRedemoinhoChao{0%{opacity:0;transform:scale(.3)}25%{opacity:1}100%{opacity:0;transform:scale(1.5)}}
@media (prefers-reduced-motion: reduce){.faixa-habilidade > div{animation:faixaHabFade 1.2s both}.fx-redemoinho,.fx-redemoinho-chao{animation:none;opacity:.7}}
@keyframes faixaHabFade{0%,100%{opacity:0}15%,80%{opacity:1}}`;
    document.head.appendChild(estilo);
}

function anunciarHabilidade(skillId, nomeMagia) {
    const arena = document.getElementById('arena-box');
    if (!arena || !nomeMagia) return;
    eldoraEstiloHabilidades();
    arena.querySelectorAll('.faixa-habilidade').forEach(f => f.remove());
    const info = (window.perfilDadosGlobais?.database_skills || {})[skillId] || {};
    const categoria = categoriaHabilidade(skillId, nomeMagia);
    const faixa = document.createElement('div');
    faixa.className = 'faixa-habilidade';
    faixa.style.setProperty('--cor', CORES_HABILIDADE[categoria] || CORES_ELEMENTO[categoria] || CORES_ELEMENTO.arcano);
    const caixa = document.createElement('div');
    caixa.innerHTML = htmlIconeHabilidade(skillId, nomeMagia, info.icon, '');
    const nome = document.createElement('b');
    nome.textContent = nomeMagia;
    caixa.appendChild(nome);
    faixa.appendChild(caixa);
    arena.appendChild(faixa);
    setTimeout(() => faixa.remove(), 1350);
}

function animarRedemoinho(alvoId) {
    const alvo = document.getElementById(alvoId);
    const arena = alvo && alvo.parentElement;
    if (!alvo || !arena) return;
    eldoraEstiloHabilidades();
    const tam = Math.round(Math.max(150, alvo.offsetHeight * 1.9));
    const cx = alvo.offsetLeft + alvo.offsetWidth / 2;
    const cy = alvo.offsetTop + alvo.offsetHeight * 0.55;
    [0, 1].forEach(i => {
        const anel = document.createElement('div');
        anel.className = 'fx-redemoinho';
        anel.style.left = cx + 'px';
        anel.style.top = cy + 'px';
        anel.style.setProperty('--tam', Math.round(tam * (i ? 0.7 : 1)) + 'px');
        if (i) anel.style.animationDelay = '.15s';
        arena.appendChild(anel);
        setTimeout(() => anel.remove(), 1400);
    });
    const chao = document.createElement('div');
    chao.className = 'fx-redemoinho-chao';
    chao.style.left = cx + 'px';
    chao.style.top = (alvo.offsetTop + alvo.offsetHeight * 0.92) + 'px';
    chao.style.setProperty('--tam', Math.round(tam * 1.1) + 'px');
    arena.appendChild(chao);
    setTimeout(() => chao.remove(), 1200);
    // Brilho do aço no alvo a cada volta (Web Animations, sem mexer na respiração do boneco).
    if (typeof alvo.animate === 'function' && !combateReduzMovimento()) {
        const claro = 'brightness(2.1) drop-shadow(0 0 8px #e0f2fe)', normal = 'brightness(1) drop-shadow(0 0 0 rgba(0,0,0,0))';
        try { alvo.animate([{ filter: normal }, { filter: claro, offset: .15 }, { filter: normal, offset: .3 }, { filter: claro, offset: .45 }, { filter: normal, offset: .6 }, { filter: claro, offset: .75 }, { filter: normal }], { duration: 900, easing: 'ease-out' }); } catch (e) {}
    }
    // Três cortes seguidos acompanhando o giro.
    [0, 260, 520].forEach(atraso => setTimeout(() => animarEfeitoVisual(alvoId, 'corte', '#bae6fd'), atraso));
    tremerArena();
}

// 👻 Ectoplasma do Necromante: quanto o herói tem agora, para o botão da magia.
function skillGastaEctoplasma(skillId, info) {
    if (String(skillId) === "necromante_levantar_esqueletos") return true;
    const efeitos = (info && info.effects) || {};
    return !!efeitos.summon_skeletons;
}

function contarEctoplasmaPerfil() {
    const p = window.perfilDadosGlobais || {};
    if (Number.isFinite(Number(p.ectoplasma_qtd)) && p.ectoplasma_qtd !== null && p.ectoplasma_qtd !== undefined) {
        return Math.max(0, Number(p.ectoplasma_qtd));
    }
    let inv = p.inventory || p.inventario || {};
    if (typeof inv === "string") { try { inv = JSON.parse(inv); } catch (e) { inv = {}; } }
    let total = 0;
    const somar = (id, valor) => {
        if (String(id || "").trim() !== "ectoplasma") return;
        const qtd = valor && typeof valor === "object"
            ? Number(valor.quantity ?? valor.qtd ?? valor.quantidade ?? valor.amount ?? 0)
            : Number(valor || 0);
        if (Number.isFinite(qtd)) total += qtd;
    };
    if (Array.isArray(inv)) inv.forEach(item => somar(item && (item.id || item.item_id || item.base_id), item));
    else Object.entries(inv || {}).forEach(([id, valor]) => somar(id, valor));
    return Math.max(0, total);
}

window.abrirMenuMagias = function() {
    const p = window.perfilDadosGlobais; 
    let container = document.getElementById('menu-skills-combate');
    
    if (!container) {
        container = document.createElement('div');
        container.id = 'menu-skills-combate';
        container.style = "display:none; position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); background:rgba(15, 23, 42, 0.95); backdrop-filter: blur(8px); padding:20px; border:2px solid #8b5cf6; border-radius:12px; z-index:10000; width: 340px; box-shadow: 0 10px 30px rgba(0,0,0,0.9), inset 0 0 20px rgba(139, 92, 246, 0.15); text-align: center;";
        document.getElementById('combate-arena').appendChild(container);
    }
    
    const skillsEquipadas = p.skills_equipadas || {};
    const dbSkills = p.database_skills || {};
    const cooldownsAtivos = p.cooldowns || {}; // 👈 LÊ A CONTAGEM DE TURNOS

    container.style.display = 'block';
    if (window.ExplicaMagia) window.ExplicaMagia.estilos();
    container.innerHTML = `<h3 style="margin-top:0; margin-bottom:15px; color:#facc15; font-family:'Cinzel', serif; font-size:18px; text-shadow:0 0 10px rgba(250, 204, 21, 0.4); border-bottom:1px solid #334155; padding-bottom:10px;">Magias Preparadas</h3>`;

    const grid = document.createElement('div');
    grid.style = "display: grid; grid-template-columns: repeat(auto-fill, minmax(85px, 1fr)); gap: 12px; justify-items: center;";

    let encontrouSkill = false;
    let manaAtual = p.current_mp || 0;
    if (window.dadosCombateAtual) {
        manaAtual = window.dadosCombateAtual.playerMpAtual;
    } else if (window.dadosPvPAtual) {
        manaAtual = window.dadosPvPAtual.meuMpAtual;
    }

    [1, 2, 3, 4, 5].forEach(slotNum => {
        const skillId = skillsEquipadas[`slot_${slotNum}`];
        if (!skillId) return;

        encontrouSkill = true;
        const infoMagia = dbSkills[skillId] || {};
        const nomeIcone = infoMagia.icon || 'default_skill';
        const nomeMagia = infoMagia.display_name || 'Magia';
        
        let custoMana = infoMagia.mana_cost || infoMagia.mp_cost || 0;
        let turnosCD_Base = infoMagia.cooldown_turns || 0;

        if (window.ExplicaMagia) {
            // Mana e recarga na raridade que o jogador tem.
            const custo = window.ExplicaMagia.custos(infoMagia, window.ExplicaMagia.raridadeDe(skillId, p));
            custoMana = custo.mana;
            turnosCD_Base = custo.recarga;
        } else if (infoMagia.rarity_effects && infoMagia.rarity_effects.comum) {
            custoMana = infoMagia.rarity_effects.comum.mana_cost || infoMagia.rarity_effects.comum.mp_cost || custoMana;
            if (infoMagia.rarity_effects.comum.effects && infoMagia.rarity_effects.comum.effects.cooldown_turns !== undefined) {
                turnosCD_Base = infoMagia.rarity_effects.comum.effects.cooldown_turns;
            }
        }
        
        // 👇 CÁLCULO DE BLOQUEIOS (MANA E TEMPO) 👇
        const cdRestante = parseInt(cooldownsAtivos[skillId] || 0);
        const emCooldown = cdRestante > 0;
        const semMana = manaAtual < custoMana;
        const estaBloqueado = semMana || emCooldown;
        const ehSuporte = skillEhSuporteGrupo(skillId);
        const precisaAlvo = skillPrecisaEscolherAliado(skillId);

        let etiquetaSkill = "";
        if (ehSuporte) {
            etiquetaSkill = precisaAlvo ? "ALVO" : "GRUPO";
        }

        const btn = document.createElement('div');
        btn.style = `display:flex; flex-direction:column; align-items:center; cursor:${estaBloqueado ? 'not-allowed' : 'pointer'}; background:rgba(30, 41, 59, 0.8); border:1px solid ${estaBloqueado ? '#ef4444' : '#475569'}; border-radius:8px; padding:8px; width: 100%; transition: all 0.2s; box-shadow: 0 4px 6px rgba(0,0,0,0.3); opacity: ${estaBloqueado ? '0.6' : '1'};`;
        
        if (!estaBloqueado) {
            btn.onmouseover = () => {
                btn.style.transform = "translateY(-3px)";
                btn.style.borderColor = "#8b5cf6";
                btn.style.boxShadow = "0 6px 12px rgba(139, 92, 246, 0.4)";
                btn.style.background = "rgba(30, 41, 59, 1)";
            };
            btn.onmouseout = () => {
                btn.style.transform = "translateY(0)";
                btn.style.borderColor = "#475569";
                btn.style.boxShadow = "0 4px 6px rgba(0,0,0,0.3)";
                btn.style.background = "rgba(30, 41, 59, 0.8)";
            };
        }

        btn.onclick = (ev) => {
            // ℹ abre a explicação da magia sem lançar.
            if (ev && ev.target && ev.target.closest && ev.target.closest('.explica-magia-info')) {
                ev.stopPropagation();
                container.style.display = 'none';
                window.ExplicaMagia.abrirNoCombate(skillId, infoMagia, {
                    raridade: window.ExplicaMagia.raridadeDe(skillId, p),
                    bloqueio: emCooldown ? `Recarga: ${cdRestante}` : (semMana ? 'Falta Mana' : ''),
                    aoVoltar: () => window.abrirMenuMagias(),
                    aoUsar: () => btn.onclick(),
                });
                return;
            }
            if (estaBloqueado) {
                btn.style.animation = "shake-hard 0.3s";
                setTimeout(() => btn.style.animation = "", 300);
            return;
        }

        container.style.display = 'none';

        if (
            window.salaCombateGrupoAtual &&
            skillEhSuporteGrupo(skillId) &&
            skillPrecisaEscolherAliado(skillId)
        ) {
            abrirSeletorAlvoGrupo(skillId, nomeMagia);
            return;
        }

        window.executarAcaoTurno('magia', skillId, nomeMagia);
    };

        // 👇 A MÁGICA VISUAL DA CONTAGEM REGRESSIVA 👇
        let htmlImagemCentral = `
            ${htmlIconeHabilidade(skillId, nomeMagia, nomeIcone, `width:100%; height:100%; object-fit:cover; border-radius:6px; border: 1px solid #0f172a; background:#000; filter: ${estaBloqueado ? 'grayscale(100%)' : 'none'};`)}
        `;
        
        if (emCooldown) {
            htmlImagemCentral += `
            <div style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.7); border-radius:6px; display:flex; align-items:center; justify-content:center; z-index:5;">
                <span style="color:#ef4444; font-size:26px; font-weight:900; text-shadow: 2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000; font-family:'Impact', sans-serif;">${cdRestante}</span>
            </div>`;
        }

        btn.innerHTML = `
            <div style="position:relative; width:46px; height:46px;">
                ${htmlImagemCentral}
                <span style="position:absolute; top:-6px; right:-6px; background:#8b5cf6; border:1px solid #fff; padding:1px 5px; border-radius:6px; color:#fff; font-size:10px; font-weight:bold; box-shadow:0 0 5px #000; z-index:10;">S${slotNum}</span>
                ${window.ExplicaMagia ? `<span class="explica-magia-info" role="button" aria-label="Explicação de ${nomeMagia}">i</span>` : ''}
                ${etiquetaSkill ? `
                    <span style="
                        position:absolute;
                        bottom:-6px;
                        left:-6px;
                        background:${precisaAlvo ? '#22c55e' : '#0ea5e9'};
                        border:1px solid #fff;
                        padding:1px 5px;
                        border-radius:6px;
                        color:#fff;
                        font-size:8px;
                        font-weight:900;
                        box-shadow:0 0 5px #000;
                        z-index:10;
                    ">${etiquetaSkill}</span>
                ` : ""}
            </div>
            <span style="color:#cbd5e1; font-size:10px; font-weight:bold; margin-top:8px; text-align:center; line-height:1.2; word-wrap:break-word; text-shadow: 1px 1px 2px #000;">${nomeMagia}</span>
            
            <div style="display:flex; gap: 8px; margin-top: 6px; background: rgba(0,0,0,0.6); padding: 3px 6px; border-radius: 4px; border: 1px solid #334155;">
                <span style="color: ${semMana ? '#ef4444' : '#60a5fa'}; font-size: 11px; font-weight: bold;" title="Custo de Mana">💧${custoMana}</span>
                <span style="color: #f87171; font-size: 11px; font-weight: bold;" title="Tempo Base">⏳${turnosCD_Base}</span>
                ${skillGastaEctoplasma(skillId, infoMagia) ? `<span style="color:${contarEctoplasmaPerfil() > 0 ? '#e9d5ff' : '#fca5a5'}; font-size: 11px; font-weight: bold;" title="Ectoplasma na mochila (o 1º esqueleto da luta é grátis)">👻${contarEctoplasmaPerfil()}</span>` : ''}
            </div>
        `;
        grid.appendChild(btn);
    });

    if (!encontrouSkill) {
        grid.innerHTML = `<div style="grid-column: 1 / -1; color: #94a3b8; font-size: 13px; font-style: italic; padding: 20px 0;">O teu grimório de batalha está vazio.</div>`;
    }

    container.appendChild(grid);

    const fecharBtn = document.createElement('button');
    fecharBtn.innerText = "Fechar";
    fecharBtn.style = "margin-top: 20px; background: transparent; color: #94a3b8; border: 1px solid #475569; padding: 6px 20px; border-radius: 6px; cursor: pointer; font-family: 'Cinzel', serif; font-weight: bold; transition: 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.2);";
    fecharBtn.onmouseover = () => { fecharBtn.style.color = "#fff"; fecharBtn.style.borderColor = "#fff"; fecharBtn.style.background = "rgba(255,255,255,0.1)"; };
    fecharBtn.onmouseout = () => { fecharBtn.style.color = "#94a3b8"; fecharBtn.style.borderColor = "#475569"; fecharBtn.style.background = "transparent"; };
    fecharBtn.onclick = () => container.style.display = 'none';

    container.appendChild(fecharBtn);
};

// ==========================================
// MOTOR DE ANIMAÇÃO DE MAGIAS (COM PRELOAD)
// ==========================================
// Folhas de efeito das habilidades: static-img/assets/efeitos/<anim_effect>.png, grade 3x4 de quadros 128 px.
// opcoes.semFallback: se a folha não existir, não desenha o corte genérico (quem chamou mostra o efeito do elemento).
window.animarMagiaSpriteGrid = function(alvoId, nomeEfeito, opcoes = {}) {
    return new Promise(resolve => {
        const alvo = document.getElementById(alvoId);
        if (!alvo) { resolve(false); return; }
        const combate = window.dadosCombateAtual;
        if (!nomeEfeito || nomeEfeito === 'efeito_impacto_padrao') nomeEfeito = 'corte_perfurante';
        const urlImagem = `https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/efeitos/${nomeEfeito}.png`;
        const img = new Image();
        let encerrado = false, anim = null, intervalo = null;
        const alvoValido = () => alvo.isConnected && window.dadosCombateAtual === combate && !combate?.rodadaVisualCancelada;
        const terminar = resultado => {
            if (encerrado) return;
            encerrado = true;
            clearTimeout(limiteCarga);
            clearInterval(intervalo);
            img.onload = img.onerror = null;
            if (anim) anim.remove();
            resolve(resultado);
        };
        const fallback = () => {
            if (encerrado) return;
            clearTimeout(limiteCarga);
            img.onload = img.onerror = null;
            if (!alvoValido() || opcoes.semFallback) { terminar(false); return; }
            animarEfeitoVisual(alvoId, 'corte', '#facc15');
            setTimeout(() => terminar(alvoValido()), 600);
        };
        const limiteCarga = setTimeout(fallback, 2500);
        img.onerror = fallback;
        img.onload = () => {
            if (encerrado) return;
            clearTimeout(limiteCarga);
            if (!alvoValido()) { terminar(false); return; }
            // Quadro do tamanho do alvo (os bonecos são maiores que 128 px na arena atual).
            // Quadro a ~1,5x o maior lado do corpo visível, centralizado no corpo.
            const med = (window.__eldoraPesCache || {})[alvo.currentSrc || alvo.src];
            const cxA = (med && med.caixa) || { x0: 0, x1: 1, y0: 0, y1: 1 };
            const visW = alvo.offsetWidth * (cxA.x1 - cxA.x0), visH = alvo.offsetHeight * (cxA.y1 - cxA.y0);
            const q = Math.round(Math.min(440, Math.max(140, Math.max(visW, visH) * 1.5)));
            const centroX = alvo.offsetLeft + alvo.offsetWidth * (cxA.x0 + cxA.x1) / 2;
            const centroY = alvo.offsetTop + alvo.offsetHeight * (cxA.y0 + cxA.y1) / 2;
            anim = document.createElement('div');
            Object.assign(anim.style, {
                position: 'absolute', width: q + 'px', height: q + 'px',
                backgroundImage: `url('${urlImagem}')`, backgroundRepeat: 'no-repeat',
                backgroundSize: `${q * 3}px ${q * 4}px`, backgroundPosition: '0px 0px',
                pointerEvents: 'none', zIndex: '10000',
                left: `${centroX - q / 2}px`,
                top: `${centroY - q / 2}px`
            });
            alvo.parentElement.appendChild(anim);
            let frame = 0;
            intervalo = setInterval(() => {
                if (!alvoValido()) { terminar(false); return; }
                frame++;
                if (frame >= 12) { terminar(true); return; }
                anim.style.backgroundPosition = `-${(frame % 3) * q}px -${Math.floor(frame / 3) * q}px`;
            }, 1000 / 12);
        };
        // Instala os callbacks antes de iniciar a carga, inclusive quando há cache.
        img.src = urlImagem;
    });
};

function atualizarControleTurnoGrupo(sala) {
    const menu = document.getElementById('menu-botoes');
    if (!menu) return;

    const botoes = menu.querySelectorAll('button');
    const meuId = String(localStorage.getItem("jogadorEldoraID") || "");
    
    if (sala && ['vitoria','derrota','cancelada'].includes(sala.estado)) {
        window.bloqueioDeTurno = true;
        menu.style.display = 'none';
        botoes.forEach(btn => { btn.disabled = true; });
        atualizarBotaoRetornoGrupo();
        return;
    }
    if (sala && sala.estado === "aguardando") {
        window.bloqueioDeTurno = true;
        definirFaseLogCombate("Aguardando grupo");
 
        menu.style.display = 'grid'; menu.classList.remove('cmd-resolvendo');

        botoes.forEach(btn => {
            btn.disabled = true;
            btn.style.opacity = "0.45";
            btn.style.pointerEvents = "none";
        });

        const prontos = sala.membros_prontos || {};
        const total = Array.isArray(sala.membros_ids) ? sala.membros_ids.length : 0;
        const qtdProntos = Object.values(prontos).filter(Boolean).length;

        const log1 = document.getElementById('log-texto-1');
        if (log1) {
            log1.innerHTML = `<span style="color:#facc15;">⏳ Aguardando grupo carregar... ${qtdProntos}/${total}</span>`;
        }

        return;
    }
    if (!sala || !sala.turno_atual) {
        window.bloqueioDeTurno = false;
        definirFaseLogCombate("Sua vez");

        botoes.forEach(btn => {
            btn.disabled = false;
            btn.style.opacity = "1";
            btn.style.pointerEvents = "auto";
        });

        return;
    }

    const turnoAtual = String(sala.turno_atual || "");
    const minhaVez = turnoAtual === meuId;
    
    window.bloqueioDeTurno = !minhaVez;
    definirFaseLogCombate(minhaVez ? "Sua vez" : "Aguardando turno");

    if (minhaVez) {
        menu.style.display = 'grid'; menu.classList.remove('cmd-resolvendo');
    }

    botoes.forEach(btn => {
        btn.disabled = !minhaVez;
        btn.style.opacity = minhaVez ? "1" : "0.45";
        btn.style.pointerEvents = minhaVez ? "auto" : "none";
    });

    const log1 = document.getElementById('log-texto-1');

    if (log1 && !minhaVez) {
        log1.innerHTML = `<span style="color:#94a3b8;">⏳ Aguarde sua vez...</span>`;
    }

    if (log1 && minhaVez) {
        log1.innerHTML = `<span style="color:#22c55e;">✅ Sua vez de agir!</span>`;
    }

    console.log("[TURNO GRUPO]", {
        meuId,
        turnoAtual,
        minhaVez,
        sala_id: sala.sala_id
    });
}

function renderizarGrupoCombate(sala) {
    const container = document.getElementById('grupo-combate-container');
    if (!container) return;

    if (!sala || !Array.isArray(sala.herois) || sala.herois.length <= 1) {
        container.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    const meuId = String(localStorage.getItem("jogadorEldoraID") || "");

    const aliados = sala.herois.filter(h => {
        const idHeroi = String(h.char_id || h.id || h._id || '');
        return idHeroi && idHeroi !== meuId;
    });

    if (aliados.length === 0) {
        container.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    container.style.cssText = `
        position: absolute;
        left: 12px;
        right: 58px;
        top: 82px;
        z-index: 80;
        display: flex;
        gap: 6px;
        align-items: center;
        justify-content: flex-start;
        pointer-events: none;
        overflow: hidden;
        height: 30px;
    `;

    container.innerHTML = '';

    aliados.slice(0, 4).forEach(h => {
        const idHeroi = String(h.char_id || h.id || h._id || '');
        const nome = h.nome || h.character_name || 'Herói';

        const nomeCurto = nome.length > 8 ? nome.slice(0, 8) + '…' : nome;

        const hpAtual = Number(h.current_hp ?? h.hp ?? 0);
        const hpMax = Number(h.max_hp || 100);
        const mpAtual = Number(h.current_mp ?? h.mp ?? 0);
        const mpMax = Number(h.max_mana || h.max_mp || 50);

        const pctHp = hpMax > 0 ? Math.max(0, Math.min(100, (hpAtual / hpMax) * 100)) : 0;
        const pctMp = mpMax > 0 ? Math.max(0, Math.min(100, (mpAtual / mpMax) * 100)) : 0;

        const morto = hpAtual <= 0;
        const ehTurno = String(sala.turno_atual || '') === idHeroi;

        const card = document.createElement('div');

        card.style.cssText = `
            width: 76px;
            height: 26px;
            flex: 0 0 76px;
            position: relative;
            background: ${morto ? 'rgba(69,10,10,.88)' : 'rgba(2,6,23,.72)'};
            border: 1px solid ${ehTurno ? '#facc15' : 'rgba(59,130,246,.55)'};
            border-radius: 9px;
            box-shadow: ${ehTurno ? '0 0 8px rgba(250,204,21,.75)' : '0 3px 8px rgba(0,0,0,.35)'};
            backdrop-filter: blur(3px);
            padding: 3px 5px;
            box-sizing: border-box;
            font-family: Arial, sans-serif;
            overflow: hidden;
        `;

        card.innerHTML = `
            <div style="
                display: flex;
                align-items: center;
                justify-content: space-between;
                height: 10px;
                margin-bottom: 2px;
            ">
                <span style="
                    color: ${ehTurno ? '#facc15' : '#e2e8f0'};
                    font-size: 9px;
                    font-weight: 900;
                    text-shadow: 1px 1px 2px #000;
                    max-width: 54px;
                    overflow: hidden;
                    white-space: nowrap;
                    text-overflow: ellipsis;
                    line-height: 1;
                ">
                    ${morto ? '💀' : '🛡️'} ${nomeCurto}
                </span>

                <span style="
                    color: ${ehTurno ? '#facc15' : '#64748b'};
                    font-size: 8px;
                    font-weight: 900;
                    line-height: 1;
                ">
                    ${ehTurno ? '▶' : ''}
                </span>
            </div>

            <div style="
                height: 5px;
                background: rgba(2,6,23,.95);
                border-radius: 5px;
                overflow: hidden;
                margin-bottom: 2px;
            ">
                <div style="
                    width: ${pctHp}%;
                    height: 100%;
                    background: ${morto ? '#7f1d1d' : '#10b981'};
                    transition: width .25s ease;
                "></div>
            </div>

            <div style="
                height: 4px;
                background: rgba(2,6,23,.95);
                border-radius: 5px;
                overflow: hidden;
            ">
                <div style="
                    width: ${pctMp}%;
                    height: 100%;
                    background: #3b82f6;
                    transition: width .25s ease;
                "></div>
            </div>
        `;

        container.appendChild(card);
    });
}

function normalizarIdCombateGrupo(valor) {
    return valor === undefined || valor === null ? "" : String(valor);
}

function extrairSalaPayloadGrupo(dados) {
    if (!dados) return null;
    if (dados.sala) return dados.sala;
    if (dados.sala_id && dados.membros_ids) return dados;
    return null;
}

function extrairHpMobDaSalaGrupo(sala) {
    if (!sala || !Array.isArray(sala.mobs) || sala.mobs.length === 0) return null;

    const mob = sala.mobs[0];
    const hp = mob.hp_atual ?? mob.hp ?? mob.current_hp;

    return hp === undefined || hp === null ? null : Number(hp);
}

function sincronizarMeuHudPelaSala(sala) {
    if (!sala || !Array.isArray(sala.herois) || !window.dadosCombateAtual) return;

    const meuId = String(localStorage.getItem("jogadorEldoraID") || "");
    const eu = sala.herois.find(h => String(h.char_id || h.id || h._id || "") === meuId);

    if (!eu) return;

    const hpAtual = Number(eu.current_hp ?? eu.hp ?? 0);
    const hpMax = Number(eu.max_hp || window.dadosCombateAtual.playerHpMax || 100);
    const mpAtual = Number(eu.current_mp ?? eu.mp ?? 0);
    const mpMax = Number(eu.max_mana || eu.max_mp || window.dadosCombateAtual.playerMpMax || 50);

    window.dadosCombateAtual.playerHpAtual = hpAtual;
    window.dadosCombateAtual.playerHpMax = hpMax;
    window.dadosCombateAtual.playerMpAtual = mpAtual;
    window.dadosCombateAtual.playerMpMax = mpMax;

    atualizarVisualBarra("bar-hp-player", hpAtual, hpMax);
    atualizarVisualBarra("bar-mp-player", mpAtual, mpMax, true);
}

function aplicarEstadoCombateGrupo(dados, origem = "socket") {
    if (!dados) return false;
    
    const sala = extrairSalaPayloadGrupo(dados);

    const salaIdPayload = normalizarIdCombateGrupo(
        dados.sala_id || dados.salaId || (sala && sala.sala_id) || window.salaCombateGrupoAtual
    );

    if (!salaIdPayload || salasGrupoDevolvidas.has(salaIdPayload)) return false;
    if (!window.salaCombateGrupoAtual) return false;
    if (sala?.retorno_mapa && salaIdPayload === String(window.salaCombateGrupoAtual)) {
        receberRetornoGrupo(sala); return true;
    }

    if (
        window.salaCombateGrupoAtual &&
        normalizarIdCombateGrupo(window.salaCombateGrupoAtual) !== salaIdPayload
    ) {
        console.warn("⚠️ Estado de outra sala ignorado:", {
            origem,
            recebido: salaIdPayload,
            atual: window.salaCombateGrupoAtual
        });

        return false;
    }

    // O resultado do socket pode chegar antes da resposta HTTP da ação.
    // A rodada local apresenta o golpe antes de aplicar o estado final.
    if (window.dadosCombateAtual?.rodadaVisualPendente) {
        window.dadosCombateAtual.estadoGrupoAposAnimacao = { dados, origem };
        return true;
    }

    window.salaCombateGrupoAtual = salaIdPayload;

    if (sala) {
        window.estadoCombateGrupoAtual = sala;
        renderizarGrupoCombate(sala);
        sincronizarMeuHudPelaSala(sala);
        atualizarControleTurnoGrupo(sala);
    }

    let mobHp = dados.mob_hp ?? dados.mobHp ?? dados.mob_hp_atual ?? null;

    if (mobHp === null && sala) {
        mobHp = extrairHpMobDaSalaGrupo(sala);
    }

    if (mobHp !== null && mobHp !== undefined && window.dadosCombateAtual) {
        mobHp = Math.max(0, Number(mobHp) || 0);
        window.dadosCombateAtual.mobHpAtual = mobHp;

        if (typeof atualizarVisualBarra === 'function') {
            const hpMax = window.dadosCombateAtual.mobHpMax || mobHp || 1;
            atualizarVisualBarra('bar-hp-mob', mobHp, hpMax);
        }
    }

    const estado = dados.estado || (sala && sala.estado) || "";
    const finalizado = !!dados.finalizado || estado === "vitoria" || estado === "derrota";

    if (finalizado) {
        window.bloqueioDeTurno = true;

        if (estado === "vitoria" && window.dadosCombateAtual) {
            window.dadosCombateAtual.mobHpAtual = 0;

            if (typeof atualizarVisualBarra === 'function') {
                atualizarVisualBarra('bar-hp-mob', 0, window.dadosCombateAtual.mobHpMax || 1);
            }
        }

        const fimVisivel = document.getElementById('botoes-fim-batalha')?.style.display === 'flex';
        atualizarBotaoRetornoGrupo();
        if (fimVisivel && !dados.recompensas) return true;
        finalizarAnimacaoCombate({
            vitoria: estado === "vitoria" || (window.dadosCombateAtual && window.dadosCombateAtual.mobHpAtual <= 0),
            derrota: estado === "derrota",
            recompensas: dados.recompensas || { gold: 0, xp: 0, itens: [] },
            ouro_perdido: dados.ouro_perdido || 0,
            xp_perdido: dados.xp_perdido || 0
        });

        return true;
    }

    return true;
}

function registrarSocketCombateGrupo(tentativa = 0) {
    const socketCombateGrupo = window.eldoraSocket || window.socket;

    if (!socketCombateGrupo) {
        if (tentativa < 80) {
            setTimeout(() => registrarSocketCombateGrupo(tentativa + 1), 250);
        } else {
            console.warn("⚠️ Nenhum socket encontrado para combate em grupo.");
        }

        return;
    }

    if (socketCombateGrupo.__combateGrupoRegistrado) return;
    socketCombateGrupo.__combateGrupoRegistrado = true;

    socketCombateGrupo.on('grupoRetornouMapa', receberRetornoGrupo);
    const recuperarRetorno = () => {
        if (window.salaCombateGrupoAtual && socketCombateGrupo.connected && ['vitoria','derrota','cancelada'].includes(window.estadoCombateGrupoAtual?.estado)) {
            socketCombateGrupo.emit('solicitarEstadoSala', {sala_id:window.salaCombateGrupoAtual});
        }
    };
    socketCombateGrupo.on('connect', recuperarRetorno);
    setInterval(recuperarRetorno, 3000);
    socketCombateGrupo.off('convocarCombateGrupo');
    socketCombateGrupo.on('convocarCombateGrupo', async function(dados) {
        console.log("🤝 Convocado para combate em grupo:", dados);

        if (!dados || !dados.spawn_id || !dados.sala_id) {
            console.warn("Pacote de combate em grupo inválido:", dados);
            return;
        }

        if (salasGrupoDevolvidas.has(String(dados.sala_id))) return;
        const anterior = window.estadoCombateGrupoAtual;
        if (window.salaCombateGrupoAtual && String(window.salaCombateGrupoAtual) !== String(dados.sala_id)) {
            if (!['vitoria','derrota','cancelada'].includes(anterior?.estado)) return;
            salasGrupoDevolvidas.add(String(window.salaCombateGrupoAtual));
            sairDaArena(true);
        }
        window.salaCombateGrupoAtual = normalizarIdCombateGrupo(dados.sala_id);
        window.estadoCombateGrupoAtual = dados.sala || null;

        if (typeof window.iniciarCacadaApp === 'function') {
            await window.iniciarCacadaApp(dados.spawn_id, {
                salaId: dados.sala_id,
                modoGrupo: true
            });
        }

        aplicarEstadoCombateGrupo(dados, "convocarCombateGrupo");
    });

    socketCombateGrupo.off('grupoMobHpUpdate');
    socketCombateGrupo.on('grupoMobHpUpdate', function(dados) {
        console.log("🤝 grupoMobHpUpdate recebido:", dados);
        aplicarEstadoCombateGrupo(dados, "grupoMobHpUpdate");
    });

    socketCombateGrupo.off('estadoSalaGrupo');
    socketCombateGrupo.on('estadoSalaGrupo', function(dados) {
        console.log("🤝 estadoSalaGrupo recebido:", dados);
        aplicarEstadoCombateGrupo(dados, "estadoSalaGrupo");
    });

    socketCombateGrupo.off('grupoCombateEstado');
    socketCombateGrupo.on('grupoCombateEstado', function(dados) {
        console.log("🤝 grupoCombateEstado recebido:", dados);
        aplicarEstadoCombateGrupo(dados, "grupoCombateEstado");
    });

    console.log("✅ Socket do combate em grupo registrado.");
}

registrarSocketCombateGrupo();

// ==========================================================
// RAID DA INVASÃO DO REINO — INTERFACE VISUAL
// ==========================================================

window.raidInvasaoAtual = null;
window.raidInvasaoAlvoSelecionado = null;
window.bloqueioTurnoRaid = false;

function raidEscapeHtml(txt) {
    return String(txt ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function raidMeuId() {
    return String(localStorage.getItem("jogadorEldoraID") || "");
}

function raidEhMinhaVez() {
    const raid = window.raidInvasaoAtual;
    if (!raid) return false;

    const ordem = raid.ordem_turnos || [];
    const idx = Number(raid.turno_index || 0);
    const turnoAtual = String(ordem[idx] || raid.proximo_turno_id || "");

    return turnoAtual === raidMeuId();
}

function raidCriarTelaSeNaoExiste() {
    let tela = document.getElementById("tela-raid-invasao");

    if (tela) return tela;

    if (!document.getElementById("raid-invasao-style")) {
        const style = document.createElement("style");
        style.id = "raid-invasao-style";
        style.innerHTML = `
            #tela-raid-invasao * {
                box-sizing: border-box;
            }

            .raid-card {
                background: rgba(8, 15, 30, .96);
                border: 1px solid #24334d;
                border-radius: 10px;
                padding: 7px;
                box-shadow: 0 4px 12px rgba(0,0,0,.35);
            }

            .raid-card-turno {
                border-color: #facc15 !important;
                box-shadow: 0 0 12px rgba(250,204,21,.35) !important;
            }

            .raid-card-eu {
                border-color: #38bdf8 !important;
            }

            .raid-card-alvo {
                border-color: #facc15 !important;
                background: rgba(88,18,18,.96) !important;
            }

            .raid-mini-bar {
                height: 7px;
                background: #020617;
                border-radius: 999px;
                overflow: hidden;
                margin-top: 4px;
            }

            .raid-btn {
                border: 1px solid #475569;
                border-radius: 10px;
                padding: 10px 8px;
                font-weight: 900;
                font-family: Cinzel, Arial, sans-serif;
                cursor: pointer;
                color: #fff;
                background: linear-gradient(180deg, rgba(30,41,59,.96), rgba(15,23,42,.96));
                box-shadow: 0 4px 10px rgba(0,0,0,.45);
            }

            .raid-btn:hover {
                filter: brightness(1.14);
            }

            .raid-btn-atacar {
                border-color: #ef4444;
            }

            .raid-btn-skill {
                border-color: #8b5cf6;
            }

            .raid-log-line {
                padding: 4px 6px;
                border-bottom: 1px solid rgba(148,163,184,.10);
            }

            @media (max-width: 430px) {
                #raid-invasao-box {
                    width: 100vw !important;
                    height: calc(100vh - 30px) !important;
                    border-radius: 0 !important;
                    border-left: 0 !important;
                    border-right: 0 !important;
                }

                #raid-palco {
                    min-height: 178px !important;
                }

                #raid-sprite-heroi {
                    height: 92px !important;
                    left: 18px !important;
                    bottom: 14px !important;
                }

                #raid-sprite-mob {
                    height: 118px !important;
                    right: 16px !important;
                    bottom: 12px !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    tela = document.createElement("div");
    tela.id = "tela-raid-invasao";
    tela.style.cssText = `
        display:none;
        position:fixed;
        inset:0;
        z-index:999999;
        background:rgba(2,6,23,.92);
        color:#fff;
        font-family:Arial, sans-serif;
        overflow:hidden;
        pointer-events:auto;
    `;

    tela.innerHTML = `
        <div id="raid-invasao-box" style="
            width:min(100vw, 430px);
            height:calc(100vh - 28px);
            margin:0 auto;
            background:linear-gradient(180deg, #0f172a 0%, #020617 100%);
            border:1px solid #334155;
            border-radius:14px;
            overflow:hidden;
            display:flex;
            flex-direction:column;
            box-shadow:0 20px 60px rgba(0,0,0,.85);
        ">
            <div style="
                padding:8px 10px;
                background:linear-gradient(90deg, rgba(127,29,29,.95), rgba(15,23,42,.98));
                border-bottom:1px solid #ca8a04;
                display:flex;
                align-items:center;
                justify-content:space-between;
                gap:8px;
                flex:0 0 auto;
            ">
                <div style="min-width:0;">
                    <div id="raid-invasao-titulo" style="
                        color:#facc15;
                        font-family:'Cinzel',serif;
                        font-size:15px;
                        font-weight:900;
                        white-space:nowrap;
                        overflow:hidden;
                        text-overflow:ellipsis;
                    ">🛡️ Frente da Invasão</div>

                    <div id="raid-invasao-subtitulo" style="
                        color:#cbd5e1;
                        font-size:11px;
                        margin-top:1px;
                        white-space:nowrap;
                        overflow:hidden;
                        text-overflow:ellipsis;
                    ">Onda — Grupo contra a horda</div>
                </div>

                <button onclick="sairDaRaidInvasao()" style="
                    flex:0 0 auto;
                    background:#1e293b;
                    color:#e2e8f0;
                    border:1px solid #64748b;
                    border-radius:9px;
                    padding:8px 10px;
                    font-weight:900;
                    cursor:pointer;
                ">SAIR</button>
            </div>

            <div id="raid-palco" style="
                position:relative;
                margin:8px;
                min-height:190px;
                flex:0 0 auto;
                border:1px solid #334155;
                border-radius:14px;
                overflow:hidden;
                background-image:url('https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/fundos/capital.png');
                background-size:cover;
                background-position:center;
                box-shadow:inset 0 0 65px rgba(0,0,0,.78);
            ">
                <div style="
                    position:absolute;
                    inset:0;
                    background:
                        radial-gradient(circle at 76% 56%, rgba(239,68,68,.22), transparent 35%),
                        linear-gradient(180deg, rgba(2,6,23,.08), rgba(2,6,23,.72));
                    pointer-events:none;
                "></div>

                <div id="raid-aviso-turno" style="
                    position:absolute;
                    top:8px;
                    left:50%;
                    transform:translateX(-50%);
                    z-index:20;
                    padding:6px 12px;
                    background:rgba(2,6,23,.82);
                    border:1px solid #facc15;
                    border-radius:999px;
                    color:#facc15;
                    font-size:12px;
                    font-weight:900;
                    text-align:center;
                    box-shadow:0 0 15px rgba(0,0,0,.55);
                    white-space:nowrap;
                ">Aguardando...</div>

                <img id="raid-sprite-heroi" src="" style="
                    position:absolute;
                    left:22px;
                    bottom:16px;
                    height:100px;
                    z-index:8;
                    filter:drop-shadow(0 10px 8px rgba(0,0,0,.85));
                ">

                <div style="
                    position:absolute;
                    left:50%;
                    top:50%;
                    transform:translate(-50%, -50%);
                    z-index:7;
                    font-family:'Cinzel',serif;
                    font-weight:900;
                    font-size:26px;
                    color:#facc15;
                    text-shadow:0 3px 5px #000;
                    opacity:.8;
                ">VS</div>

                <img id="raid-sprite-mob" src="" style="
                    position:absolute;
                    right:20px;
                    bottom:14px;
                    height:126px;
                    z-index:8;
                    filter:drop-shadow(0 10px 8px rgba(0,0,0,.9));
                    transform:scaleX(-1);
                ">

                <div id="raid-alvo-nome" style="
                    position:absolute;
                    right:10px;
                    bottom:6px;
                    z-index:12;
                    max-width:190px;
                    background:rgba(2,6,23,.78);
                    border:1px solid rgba(250,204,21,.45);
                    border-radius:8px;
                    padding:4px 7px;
                    color:#facc15;
                    font-size:11px;
                    font-weight:900;
                    text-align:right;
                    white-space:nowrap;
                    overflow:hidden;
                    text-overflow:ellipsis;
                ">Alvo</div>
            </div>

            <div style="
                padding:0 8px;
                display:grid;
                grid-template-columns:1fr 1fr;
                gap:7px;
                flex:0 0 auto;
                min-height:128px;
            ">
                <div style="
                    min-width:0;
                    background:rgba(15,23,42,.72);
                    border:1px solid #24334d;
                    border-radius:12px;
                    padding:7px;
                    overflow:hidden;
                ">
                    <div style="font-family:'Cinzel',serif;color:#60a5fa;font-size:12px;font-weight:900;margin-bottom:5px;">
                        🛡️ Heróis
                    </div>
                    <div id="raid-lista-herois" style="
                        display:flex;
                        flex-direction:column;
                        gap:5px;
                        max-height:96px;
                        overflow-y:auto;
                        padding-right:2px;
                    "></div>
                </div>

                <div style="
                    min-width:0;
                    background:rgba(15,23,42,.72);
                    border:1px solid #24334d;
                    border-radius:12px;
                    padding:7px;
                    overflow:hidden;
                ">
                    <div style="font-family:'Cinzel',serif;color:#f87171;font-size:12px;font-weight:900;margin-bottom:5px;">
                        👹 Inimigos
                    </div>
                    <div id="raid-lista-mobs" style="
                        display:flex;
                        flex-direction:column;
                        gap:5px;
                        max-height:96px;
                        overflow-y:auto;
                        padding-right:2px;
                    "></div>
                </div>
            </div>

            <div id="raid-log" class="eldora-combat-log" data-combat-log role="region" aria-label="Registro da invasão" style="flex:1 1 auto; min-height:110px;"></div>

            <div id="raid-menu-botoes" style="
                display:grid;
                grid-template-columns:1fr 1fr;
                gap:8px;
                padding:0 8px 8px 8px;
                flex:0 0 auto;
            ">
                <button onclick="executarAcaoRaid('atacar')" class="raid-btn raid-btn-atacar">⚔️ Atacar</button>
                <button onclick="abrirMenuSkillsRaid()" class="raid-btn raid-btn-skill">✨ Skill</button>
            </div>

            <div id="raid-botoes-fim" style="
                display:none;
                padding:0 8px 8px 8px;
                flex:0 0 auto;
            ">
                <button onclick="sairDaRaidInvasao()" class="raid-btn" style="width:100%;border-color:#22c55e;">
                    ⬅️ Voltar ao Mapa
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(tela);
    return tela;
}

function raidAdicionarLog(html) {
    const box = document.getElementById("raid-log");
    if (!box) return;
    window.EldoraCombatLog?.pushText(box, html, { actor: "Sistema" });
}
window.raidAdicionarLog = raidAdicionarLog;

function raidPct(atual, max) {
    atual = Number(atual || 0);
    max = Number(max || 1);
    return Math.max(0, Math.min(100, (atual / max) * 100));
}

const RAID_IMAGENS_INVASAO = {
    // ONDA 1 — Slimes
    "ond1_rei_slime": "rei_slime",
    "rei_slime": "rei_slime",

    "ond1_pequeno_slime": "pequeno_slime",
    "ond1_slime_verde": "slime_verde",
    "ond1_slime_azul": "slime_azul",
    "ond1_slime_magma": "slime_magma",
    "ond1_slime_terra": "slime_terra",
    "ond1_slime_venenoso": "slime_venenoso",
    "ond1_slime_eletrico": "slime_eletrico",
    "ond1_slime_brilhante": "slime_brilhante",
    "ond1_slime_escuridao": "slime_escuridao",

    // ONDA 2 — Esqueletos
    "onda2_soldado_esqueletico": "soldado_esqueletico",
    "onda2_lacaio_reanimado": "lacaio_reanimado",
    "onda2_arqueiro_esqueletico": "arqueiro_esqueletico",
    "onda2_bruto_reanimado": "bruto_reanimado",
    "onda2_mago_esqueletico": "mago_esqueletico",
    "onda2_espadachim_ossudo": "espadachim_ossudo",
    "onda2_legionario_caido": "legionario_caido",
    "onda2_lobo_esqueletico": "lobo_esqueletico",
    "onda2_esqueleto_amaldicoado": "esqueleto_amaldicoado",
    "onda2_campeao_do_sepulcro": "campeao_do_sepulcro",

    // ONDA 3 — Goblins
    "onda3_rei_goblin": "rei_goblin",
    "onda3_goblin_catador": "goblin_catador",
    "onda3_goblin_fura_pe": "goblin_fura_pe",
    "onda3_atirador_goblin": "atirador_goblin",
    "onda3_brutamontes_goblin": "brutamontes_goblin",
    "onda3_goblin_xama": "goblin_xama",
    "onda3_goblin_ardilheiro": "goblin_ardilheiro",
    "onda3_montador_de_lobo": "montador_de_lobo",
    "onda3_goblin_bombardeiro": "goblin_bombardeiro",
    "onda3_chefe_goblin": "chefe_goblin",

    // ONDA 4 — dragonoides
    "onda4_prole_de_dragao": "prole_de_dragao",
    "onda4_mineiro_kobold": "mineiro_kobold",
    "onda4_lanceiro_kobold": "lanceiro_kobold",
    "onda4_atirador_de_dardo": "atirador_de_dardo",
    "onda4_batedor_draconiano": "batedor_draconiano",
    "onda4_armadilheiro_kobold": "armadilheiro_kobold",
    "onda4_geomante_kobold": "geomante_kobold",
    "onda4_guarda_da_ninhada": "guarda_da_ninhada",
    "onda4_guerreiro_escamadura": "guerreiro_escamadura",
    "onda4_porta_estandarte_kobold": "porta_estandarte_kobold",

};

function raidNormalizarMobId(mob) {
    let id = String(
        mob?.skin ||
        mob?.monster_id ||
        mob?.base_id ||
        mob?.boss_base_id ||
        mob?.id ||
        ""
    );

    // Remove sufixos criados pela frente da invasão.
    id = id
        .replace(/_(norte|sul|leste|oeste|central)_summon_\d+$/i, "")
        .replace(/_(norte|sul|leste|oeste|central)_\d+$/i, "")
        .replace(/_(norte|sul|leste|oeste|central)$/i, "")
        .replace(/_summon_\d+$/i, "");

    return id;
}

function raidUrlMob(mob) {
    const idBase = raidNormalizarMobId(mob);

    let arquivo =
        RAID_IMAGENS_INVASAO[idBase] ||
        idBase;

    return `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/combate/invasao/${arquivo}.png?v=2`;
}

function raidImagemFallback(nome = "Inimigo") {
    const texto = encodeURIComponent(String(nome || "Inimigo").slice(0, 18));

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`
        <svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
            <rect width="220" height="220" rx="22" fill="#0f172a"/>
            <circle cx="110" cy="82" r="42" fill="#334155"/>
            <path d="M48 182c10-42 36-62 62-62s52 20 62 62" fill="#334155"/>
            <text x="110" y="205" text-anchor="middle" font-size="16" fill="#facc15" font-family="Arial" font-weight="bold">${texto}</text>
            <text x="110" y="92" text-anchor="middle" font-size="42" fill="#94a3b8" font-family="Arial" font-weight="bold">?</text>
        </svg>
    `)}`;
}

function raidNormalizarSkinHeroi(skinBruta) {
    let skin = String(skinBruta || "").trim();

    if (skin.includes("/")) {
        skin = skin.split("/").pop();
    }

    skin = skin.replace(".png", "");

    skin = skin
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, "_")
        .replace("_masculino", "_m")
        .replace("_feminino", "_f");

    if (!skin || skin === "player" || skin === "padrao" || skin === "undefined" || skin === "null") {
        skin = "aventureiro_m";
    }

    return skin;
}

function raidUrlHeroi(jogador = null) {
    const LINK_BASE = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/classes_costa/";

    const meuId = raidMeuId();
    const jogadorId = String(jogador?.id || jogador?._id || jogador?.char_id || "");

    let skinBruta =
        jogador?.skin ||
        jogador?.skinEquipada ||
        jogador?.skin_equipada ||
        jogador?.sprite ||
        jogador?.classe_skin ||
        "";

    // Se for você e o backend não mandou skin, usa a memória local.
    if (!skinBruta && jogadorId === meuId) {
        skinBruta = localStorage.getItem("skinEquipada") || "";
    }

    const skin = raidNormalizarSkinHeroi(skinBruta);

    return `${LINK_BASE}${skin}.png?v=3`;
}

function raidJogadorVisualAtual() {
    const raid = window.raidInvasaoAtual;
    if (!raid) return null;

    // Durante uma animação, mostra o jogador que acabou de agir.
    const atacanteVisualId = String(window.raidInvasaoAtacanteVisualId || "");
    if (atacanteVisualId && raid.jogadores?.[atacanteVisualId]) {
        return raid.jogadores[atacanteVisualId];
    }

    const ordem = raid.ordem_turnos || [];
    const idx = Number(raid.turno_index || 0);
    const turnoAtual = String(raid.proximo_turno_id || ordem[idx] || "");

    if (turnoAtual && raid.jogadores?.[turnoAtual]) {
        return raid.jogadores[turnoAtual];
    }

    const meuId = raidMeuId();
    if (raid.jogadores?.[meuId]) {
        return raid.jogadores[meuId];
    }

    return Object.values(raid.jogadores || {})[0] || null;
}

function raidAtualizarSprites() {
    const raid = window.raidInvasaoAtual;
    if (!raid) return;

    const spriteHeroi = document.getElementById("raid-sprite-heroi");
    const spriteMob = document.getElementById("raid-sprite-mob");
    const alvoNome = document.getElementById("raid-alvo-nome");

    const jogadorVisual = raidJogadorVisualAtual();

    if (window.LegiaoNecro && window.LegiaoNecro.mostrar) {
        // Legião permanente: na primeira vez, os esqueletos salvos já aparecem no palco.
        const minhaLegiao = ((raid.legioes || {})[raidMeuId()] || null);
        if (minhaLegiao && window.__legiaoRaidDesenhada !== raid.raid_id && document.getElementById("raid-sprite-heroi")?.offsetHeight) {
            window.__legiaoRaidDesenhada = raid.raid_id;
            window.LegiaoNecro.usarPalco(LEGIAO_PALCO_RAID);
            const listaRaid = Array.isArray(minhaLegiao.lista) ? minhaLegiao.lista : [];
            window.LegiaoNecro.invocar(Number(minhaLegiao.esqueletos) || 0, false).then(() => window.LegiaoNecro.vidas && window.LegiaoNecro.vidas(listaRaid));
        }
        window.LegiaoNecro.mostrar(!!jogadorVisual && String(jogadorVisual.id || "") === raidMeuId());
    }

    if (spriteHeroi && jogadorVisual) {
        const novaSrcHeroi = raidUrlHeroi(jogadorVisual);

        if (spriteHeroi.getAttribute("data-src-atual") !== novaSrcHeroi) {
            spriteHeroi.src = novaSrcHeroi;
            spriteHeroi.setAttribute("data-src-atual", novaSrcHeroi);
        }

        spriteHeroi.onerror = function() {
            this.onerror = null;
            this.src = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/classes_costa/aventureiro_m.png?v=3";
        };

        let nomeHeroiPalco = document.getElementById("raid-heroi-nome");

        if (!nomeHeroiPalco && spriteHeroi.parentElement) {
            nomeHeroiPalco = document.createElement("div");
            nomeHeroiPalco.id = "raid-heroi-nome";
            nomeHeroiPalco.style.cssText = `
                position:absolute;
                left:10px;
                bottom:6px;
                z-index:12;
                max-width:175px;
                background:rgba(2,6,23,.78);
                border:1px solid rgba(56,189,248,.45);
                border-radius:8px;
                padding:4px 7px;
                color:#38bdf8;
                font-size:11px;
                font-weight:900;
                text-align:left;
                white-space:nowrap;
                overflow:hidden;
                text-overflow:ellipsis;
            `;
            spriteHeroi.parentElement.appendChild(nomeHeroiPalco);
        }

        if (nomeHeroiPalco) {
            const nomeHeroi = jogadorVisual.nome || jogadorVisual.character_name || "Herói";
            nomeHeroiPalco.innerText = `⚔️ ${nomeHeroi}`;
        }
    }

    const alvoId = window.raidInvasaoAlvoSelecionado;
    let mobAlvo = null;

    if (
        alvoId &&
        raid.monstros &&
        raid.monstros[alvoId] &&
        Number(raid.monstros[alvoId].hp || 0) > 0
    ) {
        mobAlvo = raid.monstros[alvoId];
    } else {
        mobAlvo = Object.values(raid.monstros || {}).find(m => Number(m.hp || 0) > 0);
        if (mobAlvo) window.raidInvasaoAlvoSelecionado = mobAlvo.id;
    }

    if (spriteMob && mobAlvo) {
        const novaSrc = raidUrlMob(mobAlvo);

        if (spriteMob.src !== novaSrc) {
            spriteMob.src = novaSrc;
        }

        spriteMob.onerror = function() {
            this.onerror = null;
            this.src = raidImagemFallback(mobAlvo?.nome || mobAlvo?.name || "Inimigo");
        };

        spriteMob.style.opacity = Number(mobAlvo.hp || 0) > 0 ? "1" : ".25";
    }

    if (alvoNome && mobAlvo) {
        alvoNome.innerText = mobAlvo.nome || mobAlvo.name || "Inimigo";
    }
}

function raidInfoSkill(skillId) {
    const perfil = window.perfilDadosGlobais || {};
    const dbSkills = perfil.database_skills || perfil.skills_database || {};

    if (!skillId) return {};

    return dbSkills[skillId] || {};
}

function raidDanoDoLog(log) {
    if (log.dano !== undefined && log.dano !== null) {
        return Math.max(0, Number(log.dano) || 0);
    }

    const texto = String(log.texto || "");
    const match = texto.match(/(?:causou|dano|crítico|critico)\D*(\d+)/i);

    return match ? Number(match[1]) : 0;
}

function raidAnimarNumero(alvoId, valor, critico = false) {
    const alvo = document.getElementById(alvoId);
    const container = alvo ? alvo.parentElement : null;

    if (!alvo || !container || !valor) return;

    const num = document.createElement("div");
    num.innerText = valor;
    num.style.cssText = `
        position:absolute;
        z-index:99999;
        pointer-events:none;
        font-family:'Cinzel', Impact, sans-serif;
        font-weight:900;
        font-size:${critico ? "30px" : "23px"};
        color:${critico ? "#facc15" : "#ffffff"};
        text-shadow:2px 2px 0 #000, -2px -2px 0 #000, 0 6px 12px rgba(0,0,0,.9);
    `;

    const a = alvo.getBoundingClientRect();
    const c = container.getBoundingClientRect();

    num.style.left = `${a.left - c.left + a.width / 2}px`;
    num.style.top = `${a.top - c.top + a.height / 2}px`;

    container.appendChild(num);

    num.animate(
        [
            { transform: "translate(-50%, -50%) scale(.4)", opacity: 0 },
            { transform: "translate(-50%, -80%) scale(1.25)", opacity: 1 },
            { transform: "translate(-50%, -155%) scale(1)", opacity: 0 }
        ],
        {
            duration: critico ? 1000 : 850,
            easing: "cubic-bezier(.2,1,.3,1)",
            fill: "forwards"
        }
    );

    setTimeout(() => num.remove(), critico ? 1050 : 900);
}

function raidTremerSprite(alvoId) {
    const el = document.getElementById(alvoId);
    if (!el) return;

    const baseTransform = alvoId === "raid-sprite-mob" ? "scaleX(-1)" : "translate(0,0)";

    el.animate(
        [
            { transform: `${baseTransform} translate(0,0)` },
            { transform: `${baseTransform} translate(-8px,4px)` },
            { transform: `${baseTransform} translate(8px,-4px)` },
            { transform: `${baseTransform} translate(0,0)` }
        ],
        { duration: 280 }
    );

    el.animate(
        [
            { filter: "brightness(1)" },
            { filter: "brightness(2.4) saturate(2)" },
            { filter: "brightness(1)" }
        ],
        { duration: 280 }
    );
}

function raidAnimarInvestida(atacanteId) {
    const el = document.getElementById(atacanteId);
    if (!el) return;

    if (atacanteId === "raid-sprite-heroi") {
        el.animate(
            [
                { transform: "translate(0,0) scale(1)" },
                { transform: "translate(58px,-24px) scale(1.08)" },
                { transform: "translate(0,0) scale(1)" }
            ],
            { duration: 520, easing: "cubic-bezier(.2,1,.3,1)" }
        );
    } else {
        el.animate(
            [
                { transform: "scaleX(-1) translate(0,0)" },
                { transform: "scaleX(-1) translate(48px,-16px)" },
                { transform: "scaleX(-1) translate(0,0)" }
            ],
            { duration: 520, easing: "cubic-bezier(.2,1,.3,1)" }
        );
    }
}

// Palco da raid para a legião do Necromante: os esqueletos ficam entre o herói e o "VS".
const LEGIAO_PALCO_RAID = {
    arena: "raid-palco", heroi: "raid-sprite-heroi", mob: "raid-sprite-mob", maxX: 0.5,
    lugares: [
        { x: 0.36, sobe: 0.00, tam: 0.50 }, { x: 0.45, sobe: 0.00, tam: 0.50 },
        { x: 0.33, sobe: 0.16, tam: 0.43 }, { x: 0.40, sobe: 0.16, tam: 0.43 },
        { x: 0.47, sobe: 0.16, tam: 0.43 }, { x: 0.37, sobe: 0.30, tam: 0.36 },
        { x: 0.44, sobe: 0.30, tam: 0.36 }, { x: 0.50, sobe: 0.30, tam: 0.36 },
        { x: 0.30, sobe: 0.30, tam: 0.36 }, { x: 0.41, sobe: 0.40, tam: 0.31 }
    ]
};

function raidAnimarLogVisual(log, pacoteTurno) {
    // 💀 Legião do Necromante. A minha aparece no palco (sobe da terra e ataca);
    // a de outro jogador só faz o monstro tremer e mostra o dano.
    if (log?.tipo === "invocacao") {
        const minha = String(log.autor_id || "") === raidMeuId() && window.LegiaoNecro && window.LegiaoNecro.usarPalco;
        const qtd = Number(log.esqueletos || 0);
        if (minha) {
            window.LegiaoNecro.usarPalco(LEGIAO_PALCO_RAID);
            window.LegiaoNecro.mostrar(true);
            if (log.legiao === "invocar") window.LegiaoNecro.invocar(qtd, true);
            else if (log.legiao === "ataque") window.LegiaoNecro.atacar(qtd, raidDanoDoLog(log));
            else if (log.legiao === "detonar" && window.LegiaoNecro.detonar) window.LegiaoNecro.detonar(qtd, Number(log.detonados) || 0);
            else if (log.legiao === "sem_ecto" && window.LegiaoNecro.efeito) window.LegiaoNecro.efeito('sem_ecto');
            else if (log.legiao === "aparar" && window.LegiaoNecro.aparar) window.LegiaoNecro.aparar(log);
            else if (log.legiao === "perda" && window.LegiaoNecro.perder) window.LegiaoNecro.perder(qtd);
        } else if (log.legiao === "invocar" && typeof window.animarMagiaSpriteGrid === "function") {
            window.animarMagiaSpriteGrid("raid-sprite-heroi", "invocacao_sombria");
        } else if (log.legiao === "ataque") {
            raidTremerSprite("raid-sprite-mob");
            raidAnimarNumero("raid-sprite-mob", `💀 -${raidDanoDoLog(log)}`, false);
        }
        return;
    }
    if (log?.is_attack_event === false || (!log?.is_inimigo && !log?.alvo_id)) return;
    const inimigo = !!log.is_inimigo;
    const dano = raidDanoDoLog(log);
    const texto = String(log.texto || "").toLowerCase();
    const critico = texto.includes("crítico") || texto.includes("critico");

    const skillId = log.skill_id || pacoteTurno.skill_id || null;
    const skillInfo = raidInfoSkill(skillId);

    const animEffect =
        log.anim_effect ||
        pacoteTurno.anim_effect ||
        skillInfo.anim_effect ||
        "";

    const tipoSkill =
        log.tipo_skill ||
        pacoteTurno.tipo_skill ||
        skillInfo.type ||
        "";

    if (log.acao === "falha_skill" || tipoSkill === "erro") {
        raidTremerSprite("raid-sprite-heroi");
        return;
    }

    if (inimigo) {
        if (window.AudioManager) {
            window.AudioManager.tocarSFX("som_monstro");
        }

        raidAnimarInvestida("raid-sprite-mob");

        setTimeout(() => {
            raidTremerSprite("raid-sprite-heroi");
            raidAnimarNumero("raid-sprite-heroi", dano ? `-${dano}` : "", false);
        }, 240);

        return;
    }

    if (skillId || log.acao === "magia" || animEffect) {
        if (window.AudioManager) {
            let sfxSkill = "som_magia";

            if (String(animEffect || "").includes("fogo") || String(animEffect || "").includes("bola_de_fogo")) {
                sfxSkill = "som_fogo";
            }

            window.AudioManager.tocarSFX(critico ? "som_critico" : sfxSkill);
        }
        
        const alvoVisual = tipoSkill === "support" ? "raid-sprite-heroi" : "raid-sprite-mob";

        // Cada acerto de uma habilidade multi-hit também mostra a aproximação
        // do herói, sincronizada com o evento individual recebido do servidor.
        if (alvoVisual === "raid-sprite-mob") {
            raidAnimarInvestida("raid-sprite-heroi");
        }

        if (animEffect && typeof window.animarMagiaSpriteGrid === "function") {
            window.animarMagiaSpriteGrid(alvoVisual, animEffect);
        } else if (typeof animarEfeitoVisual === "function") {
            animarEfeitoVisual(
                alvoVisual,
                tipoSkill === "support" ? "cura" : "fogo",
                tipoSkill === "support" ? "#22c55e" : "#f97316"
            );
        }

        setTimeout(() => {
            if (alvoVisual === "raid-sprite-mob") {
                raidTremerSprite("raid-sprite-mob");
                raidAnimarNumero("raid-sprite-mob", dano ? `-${dano}` : "", critico);
            }
        }, 300);

        return;
    }
    
    if (window.AudioManager) {
        window.AudioManager.tocarSFX(critico ? "som_critico" : "som_espada");
    }

    raidAnimarInvestida("raid-sprite-heroi");

    setTimeout(() => {
        if (typeof animarEfeitoVisual === "function") {
            animarEfeitoVisual("raid-sprite-mob", "corte", "#ef4444");
        }

        raidTremerSprite("raid-sprite-mob");
        raidAnimarNumero("raid-sprite-mob", dano ? `-${dano}` : "", critico);
    }, 230);
}

function raidFormatarLog(log, pacoteTurno) {
    const autor = raidEscapeHtml(log.autor_nome || log.autor_id || "Sistema");
    const textoOriginal = raidEscapeHtml(log.texto || "");
    const inimigo = !!log.is_inimigo;

    const skillId = log.skill_id || pacoteTurno.skill_id || null;
    const skillInfo = raidInfoSkill(skillId);

    const nomeSkill =
        log.skill_nome ||
        pacoteTurno.skill_nome ||
        skillInfo.display_name ||
        "";

    const dano = raidDanoDoLog(log);

    if (log.acao === "falha_skill" || log.tipo_skill === "erro") {
        return `
            <span style="color:#facc15;font-weight:900;">⚠️ ${autor}</span>
            <span style="color:#e2e8f0;"> ${textoOriginal}</span>
        `;
    }

    if (inimigo) {
        return `
            <span style="color:#f87171;font-weight:900;">👹 ${autor}</span>
            <span style="color:#e2e8f0;"> atacou</span>
            ${dano ? `<span style="color:#facc15;font-weight:900;"> e causou ${dano} de dano</span>` : ""}
        `;
    }

    if (skillId || log.acao === "magia" || log.anim_effect || pacoteTurno.anim_effect) {
        return `
            <span style="color:#93c5fd;font-weight:900;">✨ ${autor}</span>
            <span style="color:#e2e8f0;"> usou </span>
            <span style="color:#c4b5fd;font-weight:900;">${raidEscapeHtml(nomeSkill || "Skill")}</span>
            ${dano ? `<span style="color:#f87171;font-weight:900;"> e causou ${dano} de dano</span>` : ""}
        `;
    }

    return `
        <span style="color:#93c5fd;font-weight:900;">⚔️ ${autor}</span>
        <span style="color:#e2e8f0;"> ${textoOriginal}</span>
    `;
}

function raidRenderizar() {
    const raid = window.raidInvasaoAtual;
    if (!raid) return;

    const metadata = raid.metadata || {};
    const titulo = document.getElementById("raid-invasao-titulo");
    const subtitulo = document.getElementById("raid-invasao-subtitulo");
    const listaHerois = document.getElementById("raid-lista-herois");
    const listaMobs = document.getElementById("raid-lista-mobs");
    const avisoTurno = document.getElementById("raid-aviso-turno");
    const menu = document.getElementById("raid-menu-botoes");

    if (titulo) titulo.innerText = `🛡️ ${metadata.frente_nome || "Frente da Invasão"}`;
    if (subtitulo) subtitulo.innerText = `Onda ${metadata.onda || "?"} — Grupo contra a horda`;

    const ordem = raid.ordem_turnos || [];
    const idx = Number(raid.turno_index || 0);
    const turnoAtual = String(raid.proximo_turno_id || ordem[idx] || "");
    const minhaVez = raidEhMinhaVez();

    if (avisoTurno) {
        if (minhaVez) {
            avisoTurno.innerText = "✅ Sua vez de agir!";
            avisoTurno.style.color = "#22c55e";
            avisoTurno.style.borderColor = "#22c55e";
            avisoTurno.style.boxShadow = "0 0 16px rgba(34,197,94,.25)";
        } else {
            const donoTurno =
                raid.jogadores?.[turnoAtual]?.nome ||
                raid.monstros?.[turnoAtual]?.nome ||
                raid.monstros?.[turnoAtual]?.name ||
                "aliado";

            avisoTurno.innerText = `⏳ Turno de ${donoTurno}`;
            avisoTurno.style.color = "#facc15";
            avisoTurno.style.borderColor = "#facc15";
            avisoTurno.style.boxShadow = "0 0 16px rgba(250,204,21,.20)";
        }
    }

    if (menu) {
        menu.style.display = minhaVez && !window.bloqueioTurnoRaid ? "grid" : "none";
    }

    if (listaHerois) {
        listaHerois.innerHTML = "";

        Object.values(raid.jogadores || {}).forEach(j => {
            const hp = Number(j.hp || 0);
            const maxHp = Number(j.max_hp || 1);
            const mp = Number(j.mp || 0);
            const maxMp = Number(j.max_mp || 1);
            const morto = hp <= 0;
            const ehTurno = String(j.id) === turnoAtual;
            const souEu = String(j.id) === raidMeuId();

            const nome = raidEscapeHtml(j.nome || "Herói");
            const nomeCurto = nome.length > 10 ? nome.slice(0, 10) + "…" : nome;

            const card = document.createElement("div");
            card.className = `raid-card ${ehTurno ? "raid-card-turno" : ""} ${souEu ? "raid-card-eu" : ""}`;
            card.style.opacity = morto ? ".55" : "1";

            card.innerHTML = `
                <div style="display:flex;justify-content:space-between;gap:5px;align-items:center;">
                    <b style="
                        color:${souEu ? "#38bdf8" : "#e2e8f0"};
                        font-size:11px;
                        white-space:nowrap;
                        overflow:hidden;
                        text-overflow:ellipsis;
                    ">
                        ${morto ? "💀" : "🛡️"} ${nomeCurto}
                    </b>
                    <span style="font-size:9px;color:#94a3b8;white-space:nowrap;">
                        ${souEu ? "VOCÊ" : ""} ${ehTurno ? "▶" : ""}
                    </span>
                </div>

                <div class="raid-mini-bar">
                    <div style="height:100%;width:${raidPct(hp, maxHp)}%;background:#22c55e;"></div>
                </div>

                <div class="raid-mini-bar" style="height:5px;">
                    <div style="height:100%;width:${raidPct(mp, maxMp)}%;background:#3b82f6;"></div>
                </div>

                <div style="display:flex;justify-content:space-between;font-size:9px;color:#94a3b8;margin-top:3px;">
                    <span>${Math.floor(hp)}/${maxHp}</span>
                    <span>MP ${Math.floor(mp)}/${maxMp}</span>
                </div>
            `;

            listaHerois.appendChild(card);
        });
    }

    if (listaMobs) {
        listaMobs.innerHTML = "";

        Object.values(raid.monstros || {}).forEach(m => {
            const hp = Number(m.hp || 0);
            const maxHp = Number(m.max_hp || 1);
            const morto = hp <= 0;
            const selecionado = String(window.raidInvasaoAlvoSelecionado || "") === String(m.id);
            const ehTurno = String(m.id) === turnoAtual;

            const nome = raidEscapeHtml(m.nome || m.name || "Monstro");
            const nomeCurto = nome.length > 12 ? nome.slice(0, 12) + "…" : nome;

            const card = document.createElement("button");
            card.disabled = morto;
            card.className = `raid-card ${selecionado ? "raid-card-alvo" : ""} ${ehTurno ? "raid-card-turno" : ""}`;
            card.style.width = "100%";
            card.style.textAlign = "left";
            card.style.color = "#fff";
            card.style.cursor = morto ? "not-allowed" : "pointer";
            card.style.opacity = morto ? ".45" : "1";

            card.onclick = () => {
                if (morto) return;
                window.raidInvasaoAlvoSelecionado = m.id;
                raidAtualizarSprites();
                raidRenderizar();
            };

            card.innerHTML = `
                <div style="display:flex;justify-content:space-between;gap:5px;align-items:center;">
                    <b style="
                        color:${m.is_boss ? "#facc15" : "#fca5a5"};
                        font-size:11px;
                        white-space:nowrap;
                        overflow:hidden;
                        text-overflow:ellipsis;
                    ">
                        ${m.is_boss ? "👑" : "👹"} ${nomeCurto}
                    </b>
                    <span style="font-size:9px;color:${selecionado ? "#facc15" : "#94a3b8"};white-space:nowrap;">
                        ${selecionado ? "ALVO" : ""}
                    </span>
                </div>

                <div class="raid-mini-bar">
                    <div style="height:100%;width:${raidPct(hp, maxHp)}%;background:#ef4444;"></div>
                </div>

                <div style="font-size:9px;color:#94a3b8;margin-top:3px;">
                    HP ${Math.floor(hp)}/${maxHp}
                </div>
            `;

            listaMobs.appendChild(card);
        });
    }

    raidAtualizarSprites();
}

function raidMeuJogadorAtual() {
    const raid = window.raidInvasaoAtual;

    if (!raid || !raid.jogadores) {
        return null;
    }

    const meuId = String(localStorage.getItem("jogadorEldoraID") || "");

    if (raid.jogadores[meuId]) {
        return raid.jogadores[meuId];
    }

    return Object.values(raid.jogadores || {}).find(j => {
        const jid = String(
            j.id ||
            j._id ||
            j.char_id ||
            j.player_id ||
            ""
        );

        return jid === meuId;
    }) || null;
}

function raidManaAtualDoMeuJogador() {
    const meu = raidMeuJogadorAtual();

    if (meu) {
        const mp = (
            meu.mp ??
            meu.current_mp ??
            meu.mana ??
            meu.current_mana ??
            meu.player_mp
        );

        if (mp !== undefined && mp !== null && !Number.isNaN(Number(mp))) {
            return Number(mp);
        }
    }

    if (window.dadosCombateAtual) {
        const mpCombate = window.dadosCombateAtual.playerMpAtual;

        if (mpCombate !== undefined && mpCombate !== null && !Number.isNaN(Number(mpCombate))) {
            return Number(mpCombate);
        }
    }

    if (window.perfilDadosGlobais) {
        const mpPerfil = (
            window.perfilDadosGlobais.current_mp ??
            window.perfilDadosGlobais.mp ??
            window.perfilDadosGlobais.mana
        );

        if (mpPerfil !== undefined && mpPerfil !== null && !Number.isNaN(Number(mpPerfil))) {
            return Number(mpPerfil);
        }
    }

    return 0;
}

window.abrirMenuSkillsRaid = function() {
    const perfil = window.perfilDadosGlobais || {};

    const skillsEquipadas =
        perfil.skills_equipadas ||
        perfil.equipped_skills ||
        {};

    const dbSkills =
        perfil.database_skills ||
        perfil.skills_database ||
        {};

    const cooldowns = perfil.cooldowns || {};

    let modal = document.getElementById("modal-skills-raid");

    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-skills-raid";
        modal.style.cssText = `
            position:fixed;
            inset:0;
            z-index:1000001;
            background:rgba(2,6,23,.78);
            backdrop-filter:blur(5px);
            display:flex;
            align-items:center;
            justify-content:center;
            padding:12px;
            box-sizing:border-box;
        `;

        document.body.appendChild(modal);
    }

    const raid = window.raidInvasaoAtual;

    if (!raid) return;

    const meu = raidMeuJogadorAtual();
    const manaAtual = raidManaAtualDoMeuJogador();

    console.log("🧙 [RAID SKILL MENU] Mana detectada:", {
        meu_id: raidMeuId(),
        jogador: meu,
        manaAtual
    });

    let htmlSkills = "";

    [1, 2, 3, 4, 5].forEach(slot => {
        const skillId = skillsEquipadas[`slot_${slot}`];

        if (!skillId) return;

        const info = dbSkills[skillId] || {};
        const nome = info.display_name || info.name || skillId.replace(/_/g, " ");
        const icone = info.icon || "default_skill";

        let custoMana = Number(info.mana_cost || info.mp_cost || 0);

        if (info.rarity_effects && info.rarity_effects.comum) {
            custoMana = Number(
                info.rarity_effects.comum.mana_cost ||
                info.rarity_effects.comum.mp_cost ||
                custoMana
            );
        }

        const cd = Number(cooldowns[skillId] || 0);
        const semMana = Number(manaAtual) < Number(custoMana);
        const travada = cd > 0 || semMana;

        const motivo = cd > 0 ? `⏳ ${cd}` : semMana ? `Falta MP (${manaAtual}/${custoMana})` : "USAR";
        const img = `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/sprites/skills/${icone}.png`;

        htmlSkills += `
            <button
                ${travada ? "disabled" : ""}
                onclick="usarSkillRaid('${skillId.replace(/'/g, "\\'")}')"
                style="
                    background:${travada ? "rgba(30,41,59,.55)" : "rgba(30,41,59,.95)"};
                    border:1px solid ${travada ? "#ef4444" : "#8b5cf6"};
                    border-radius:10px;
                    padding:8px;
                    color:#fff;
                    cursor:${travada ? "not-allowed" : "pointer"};
                    opacity:${travada ? ".55" : "1"};
                    display:flex;
                    flex-direction:column;
                    align-items:center;
                    gap:5px;
                    min-height:94px;
                "
            >
                <img src="${img}" onerror="this.src='https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/sprites/skills/default_skill.png'" style="
                    width:42px;
                    height:42px;
                    border-radius:7px;
                    object-fit:cover;
                    background:#020617;
                ">
                <b style="font-size:10px;line-height:1.1;text-align:center;color:#e2e8f0;">
                    ${raidEscapeHtml(nome)}
                </b>
                <span style="font-size:10px;color:${semMana ? "#ef4444" : "#60a5fa"};">
                    💧${custoMana} — ${motivo}
                </span>
                ${skillGastaEctoplasma(skillId, info) ? `<span style="font-size:10px;color:${contarEctoplasmaPerfil() > 0 ? "#e9d5ff" : "#fca5a5"};">👻 Ectoplasma: ${contarEctoplasmaPerfil()}</span>` : ""}
            </button>
        `;
    });

    if (!htmlSkills) {
        htmlSkills = `
            <div style="grid-column:1/-1;color:#94a3b8;text-align:center;padding:16px;">
                Nenhuma skill equipada.
            </div>
        `;
    }

    modal.innerHTML = `
        <div style="
            width:min(92vw,360px);
            background:linear-gradient(180deg, rgba(15,23,42,.98), rgba(2,6,23,.98));
            border:1px solid #8b5cf6;
            border-top:3px solid #facc15;
            border-radius:14px;
            padding:14px;
            box-shadow:0 18px 45px rgba(0,0,0,.85);
            color:#fff;
        ">
            <div style="
                font-family:'Cinzel',serif;
                color:#facc15;
                font-weight:900;
                text-align:center;
                margin-bottom:10px;
            ">
                ✨ Escolha uma Skill
            </div>

            <div style="
                display:grid;
                grid-template-columns:repeat(2, minmax(0, 1fr));
                gap:8px;
                max-height:58vh;
                overflow-y:auto;
            ">
                ${htmlSkills}
            </div>

            <button onclick="fecharMenuSkillsRaid()" style="
                margin-top:12px;
                width:100%;
                background:transparent;
                color:#94a3b8;
                border:1px solid #475569;
                border-radius:9px;
                padding:9px;
                font-weight:900;
                cursor:pointer;
            ">Fechar</button>
        </div>
    `;

    modal.style.display = "flex";
};

window.fecharMenuSkillsRaid = function() {
    const modal = document.getElementById("modal-skills-raid");
    if (modal) modal.style.display = "none";
};

window.usarSkillRaid = function(skillId) {
    fecharMenuSkillsRaid();
    executarAcaoRaid("magia", skillId);
};

window.iniciarInterfaceRaid = async function(estadoRaid) {
    window.raidInvasaoAtual = estadoRaid;
    window.raidInvasaoAlvoSelecionado = null;
    window.bloqueioTurnoRaid = false;

    try {
        const charId = localStorage.getItem("jogadorEldoraID");

        if (charId) {
            const resPerfil = await fetch(
                `/api/personagem/${charId}?t=${Date.now()}`,
                {
                    cache: "no-store"
                }
            );

            const perfilRaid =
                await resPerfil.json();

            const perfilAnterior =
                window.perfilDadosGlobais || {};

            window.perfilDadosGlobais = {
                ...perfilAnterior,
                ...perfilRaid,

                quests: {
                    ...(perfilAnterior.quests || {}),
                    ...(perfilRaid.quests || {})
                }
            };

            console.log("🧙 Perfil carregado para Raid:", {
                skills_equipadas: window.perfilDadosGlobais.skills_equipadas,
                skills_desbloqueadas: window.perfilDadosGlobais.skills_desbloqueadas
            });
        }
    } catch (e) {
        console.warn("Não foi possível carregar perfil antes da raid:", e);
    }

    const tela = raidCriarTelaSeNaoExiste();

    if (typeof ocultarUiMapaDuranteCombate === "function") {
        ocultarUiMapaDuranteCombate();
    }

    if (typeof travarMapaDuranteCombate === "function") {
        travarMapaDuranteCombate(true);
    }

    document.body.classList.add("combate-aberto");

    tela.style.display = "block";
    
    if (window.AudioManager) {
        window.AudioManager.tocarMusica("bgm_batalha");
    }
    window.EldoraCombatLog?.clear("raid-log", { sessionKey: String(window.raidInvasaoAtual?.raid_id || Date.now()), title: "Invasão iniciada", detail: "A defesa do reino começou." });

    raidAdicionarLog(`<span style="color:#facc15;font-weight:bold;">⚔️ A raid da invasão começou!</span>`);
    raidRenderizar();
};

window.executarAcaoRaid = function(acao, skillId = null) {
    const raid = window.raidInvasaoAtual;

    if (!raid || window.bloqueioTurnoRaid) return;

    if (!raidEhMinhaVez()) {
        raidAdicionarLog(`<span style="color:#94a3b8;">⏳ Ainda não é sua vez.</span>`);
        raidRenderizar();
        return;
    }

    let alvoId = window.raidInvasaoAlvoSelecionado;

    if (!alvoId || !raid.monstros?.[alvoId] || Number(raid.monstros[alvoId].hp || 0) <= 0) {
        const alvo = Object.values(raid.monstros || {}).find(m => Number(m.hp || 0) > 0);
        alvoId = alvo ? alvo.id : null;
        window.raidInvasaoAlvoSelecionado = alvoId;
    }

    if (!alvoId) {
        raidAdicionarLog(`<span style="color:#ef4444;">Nenhum inimigo vivo para atacar.</span>`);
        return;
    }

    window.bloqueioTurnoRaid = true;
    raidRenderizar();

    if (!window.eldoraSocket) {
        window.avisoEldora("Erro: socket da raid não encontrado.");
        window.bloqueioTurnoRaid = false;
        raidRenderizar();
        return;
    }

    raidAdicionarLog(`<span style="color:#60a5fa;">Enviando ação...</span>`);

    window.eldoraSocket.emit("enviarAcaoRaid", {
        raid_id: raid.raid_id,
        acao: acao,
        alvo_id: alvoId,
        skill_id: skillId
    });
};

window.processarAnimacaoTurnoRaid = function(pacoteTurno) {
    const raid = window.raidInvasaoAtual;
    if (!raid || !pacoteTurno) return;
        // 🔒 Anti-duplicação: evita o mesmo pacote da raid ser processado 2x
    const assinaturaPacote = JSON.stringify({
        raid_id: raid.raid_id,
        atacante_id: pacoteTurno.atacante_id || "",
        proximo_turno_id: pacoteTurno.proximo_turno_id || "",
        raid_encerrada: !!pacoteTurno.raid_encerrada,
        resultado: pacoteTurno.resultado || "",
        logs: (pacoteTurno.log || []).map(l => ({
            autor: l.autor_id || l.autor_nome || "",
            texto: l.texto || "",
            alvo: l.alvo_id || "",
            hp: l.novo_hp ?? "",
            dano: l.dano ?? ""
        }))
    });

    const agora = Date.now();

    if (
        window.__ultimaAssinaturaPacoteRaid === assinaturaPacote &&
        agora - (window.__ultimoPacoteRaidMs || 0) < 1500
    ) {
        console.warn("⚠️ Pacote duplicado da raid ignorado.");
        return;
    }

    window.__ultimaAssinaturaPacoteRaid = assinaturaPacote;
    window.__ultimoPacoteRaidMs = agora;
    
    // Remove mensagens temporárias antigas tipo "Enviando ação..."
    const logBox = document.getElementById("raid-log");
    if (logBox) {
        [...logBox.querySelectorAll(".raid-log-line")].forEach(linha => {
            if ((linha.innerText || "").includes("Enviando ação")) {
                linha.remove();
            }
        });
    }

    if (pacoteTurno.atacante_id && raid.jogadores?.[pacoteTurno.atacante_id]) {
        if (pacoteTurno.novo_mp !== undefined) {
            raid.jogadores[pacoteTurno.atacante_id].mp = pacoteTurno.novo_mp;
        }
    }

    if (
        pacoteTurno.atacante_id &&
        String(pacoteTurno.atacante_id) === raidMeuId() &&
        pacoteTurno.cooldowns !== undefined &&
        window.perfilDadosGlobais
    ) {
        window.perfilDadosGlobais.cooldowns = pacoteTurno.cooldowns;
    }

    const logs = Array.isArray(pacoteTurno.log) ? pacoteTurno.log : [];
    logs.forEach(l => {
        if (l && l.tipo === "invocacao" && String(l.autor_id || "") === raidMeuId() && l.ectoplasma !== undefined && l.ectoplasma !== null && window.perfilDadosGlobais) {
            window.perfilDadosGlobais.ectoplasma_qtd = Number(l.ectoplasma) || 0;
        }
    });

    // ✅ Todos os jogadores veem no palco quem acabou de agir.
    if (pacoteTurno.atacante_id && raid.jogadores?.[String(pacoteTurno.atacante_id)]) {
        window.raidInvasaoAtacanteVisualId = String(pacoteTurno.atacante_id);
    }

    // ✅ Todos os jogadores veem no palco qual mob foi atacado.
    const logComAlvo = logs.find(l =>
        l &&
        l.alvo_id &&
        raid.monstros?.[String(l.alvo_id)]
    );

    if (logComAlvo) {
        window.raidInvasaoAlvoSelecionado = String(logComAlvo.alvo_id);
    }

    raidAtualizarSprites();
    raidRenderizar();

    if (!logs.length) {
        window.bloqueioTurnoRaid = false;
        window.raidInvasaoAtacanteVisualId = null;
        raidRenderizar();
        return;
    }

    logs.forEach((log, index) => {
        setTimeout(() => {
            const mensagem = String(log.texto || "");
            if (window.EldoraCombatLog) {
                window.EldoraCombatLog.push("raid-log", {
                    actor: log.autor_nome || log.autor_id || "Sistema",
                    text: mensagem,
                    detail: mensagem,
                    dano: log.dano,
                    golpe: log.golpe,
                    total_hits: log.total_hits,
                    critico: log.critico || mensagem.toLowerCase().includes("crítico"),
                    is_inimigo: !!log.is_inimigo,
                    tone: log.is_inimigo ? "enemy" : undefined
                });
            } else {
                raidAdicionarLog(raidFormatarLog(log, pacoteTurno));
            }
            raidAnimarLogVisual(log, pacoteTurno);

            if (log.alvo_id && log.novo_hp !== undefined) {
                const alvoId = String(log.alvo_id);
                const novoHp = Math.max(0, Number(log.novo_hp || 0));

                if (raid.jogadores && raid.jogadores[alvoId]) {
                    raid.jogadores[alvoId].hp = novoHp;
                }

                if (raid.monstros && raid.monstros[alvoId]) {
                    raid.monstros[alvoId].hp = novoHp;
                }

                raidRenderizar();
            }
        }, index * 650);
    });

    const tempoFinal = Math.max(650, logs.length * 650 + 220);

    setTimeout(() => {
        if (pacoteTurno.proximo_turno_id) {
            raid.proximo_turno_id = String(pacoteTurno.proximo_turno_id);

            if (Array.isArray(raid.ordem_turnos)) {
                const idx = raid.ordem_turnos.findIndex(
                    id => String(id) === String(pacoteTurno.proximo_turno_id)
                );

                if (idx >= 0) raid.turno_index = idx;
            }
        }

        window.bloqueioTurnoRaid = false;
        window.raidInvasaoAtacanteVisualId = null;

        if (pacoteTurno.raid_encerrada) {
            // A legião é permanente: fica salva para a próxima luta, sem desmoronar.
            const venceu =
                pacoteTurno.resultado === "vitoria" ||
                logs.some(l => String(l.texto || "").includes("DEFENDIDA"));
            
            if (window.AudioManager) {
                if (venceu) {
                    window.AudioManager.tocarSFX("som_vitoria");
                } else {
                    window.AudioManager.tocarSFX("som_monstro");
                }
            }

            const menu = document.getElementById("raid-menu-botoes");
            const fim = document.getElementById("raid-botoes-fim");

            if (menu) menu.style.display = "none";
            if (fim) fim.style.display = "block";

            raidAdicionarLog(
                venceu
                    ? `<div style="color:#22c55e;font-weight:900;font-size:15px;text-align:center;margin-top:8px;">🏆 FRENTE DEFENDIDA!</div>`
                    : `<div style="color:#ef4444;font-weight:900;font-size:15px;text-align:center;margin-top:8px;">💀 FRENTE PERDIDA!</div>`
            );
            
            if (pacoteTurno.recompensas) {
                const r = pacoteTurno.recompensas;

                const partes = [];

                if (r.gold || r.ouro) partes.push(`💰 ${r.gold || r.ouro} Ouro`);
                if (r.xp) partes.push(`🌟 ${r.xp} XP`);
                if (r.xp_passe) partes.push(`🎫 ${r.xp_passe} XP Passe`);
                if (r.fragmentos) partes.push(`🏅 ${r.fragmentos} Fragmentos`);

                if (Array.isArray(r.itens) && r.itens.length) {
                    partes.push(`📦 ${r.itens.join(", ")}`);
                }

                if (partes.length) {
                    const textoRecompensa = partes.join(" | ");

                    raidAdicionarLog(`
                        <div style="
                            color:#facc15;
                            font-weight:900;
                            background:rgba(202,138,4,.10);
                            border:1px solid rgba(250,204,21,.35);
                            border-radius:8px;
                            padding:7px;
                            text-align:center;
                            margin-top:6px;
                        ">
                            🎁 Recompensas: ${textoRecompensa}
                        </div>
                    `);

                    if (typeof window.mostrarNotificacaoRPG === "function") {
                        window.mostrarNotificacaoRPG(`Recompensas: ${textoRecompensa}`, "🎁");
                    }

                    if (typeof window.alertaEldora === "function") {
                        window.alertaEldora("Recompensa da Invasão", textoRecompensa, "sucesso");
                    }
                }
            }

            const aviso = document.getElementById("raid-aviso-turno");

            if (aviso) {
                aviso.innerText = venceu ? "🏆 Vitória!" : "💀 Derrota!";
                aviso.style.color = venceu ? "#22c55e" : "#ef4444";
                aviso.style.borderColor = venceu ? "#22c55e" : "#ef4444";
            }

            raidRenderizar();
            return;
        }

        raidRenderizar();
    }, tempoFinal);
};

window.sairDaRaidInvasao = function() {
    const tela = document.getElementById("tela-raid-invasao");
    if (tela) tela.style.display = "none";
    if (window.LegiaoNecro && window.LegiaoNecro.usarPalco) window.LegiaoNecro.usarPalco(null);

    window.raidInvasaoAtual = null;
    window.raidInvasaoAlvoSelecionado = null;
    window.bloqueioTurnoRaid = false;

    if (typeof restaurarUiMapaDepoisCombate === "function") {
        restaurarUiMapaDepoisCombate();
    }

    if (typeof travarMapaDuranteCombate === "function") {
        travarMapaDuranteCombate(false);
    }

    document.body.classList.remove("combate-aberto");
    
    if (window.AudioManager) {
        window.AudioManager.pararMusica();

        const regAtual =
            localStorage.getItem("eldora_lastRegiao") ||
            localStorage.getItem("regiaoAtual") ||
            "capital_eldora";

        if (regAtual === "capital_eldora") {
            window.AudioManager.tocarMusica("bgm_capital");
        } else if (regAtual === "pradaria_inicial") {
            window.AudioManager.tocarMusica("bgm_pradaria");
        } else if (regAtual === "floresta_sombria") {
            window.AudioManager.tocarMusica("bgm_floresta");
        }
    }
    if (typeof carregarMeuPerfil === "function") {
        carregarMeuPerfil();
    }
};

// =====================================================
// 🛡️ RAID DA INVASÃO — UI MÍNIMA FUNCIONAL
// =====================================================
if (typeof window.iniciarInterfaceRaid !== "function") {
    window.raidInvasaoAtual = null;
    window.raidInvasaoAlvoSelecionado = null;
    window.bloqueioTurnoRaid = false;

    function raidMeuId() {
        return String(localStorage.getItem("jogadorEldoraID") || "");
    }

    function raidEscape(txt) {
        return String(txt ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    function raidPct(a, b) {
        a = Number(a || 0);
        b = Number(b || 1);
        return Math.max(0, Math.min(100, b > 0 ? (a / b) * 100 : 0));
    }

    function raidTurnoId() {
        const raid = window.raidInvasaoAtual;
        if (!raid) return "";

        if (raid.proximo_turno_id) return String(raid.proximo_turno_id);

        const ordem = raid.ordem_turnos || [];
        const idx = Number(raid.turno_index || 0);

        return String(ordem[idx] || "");
    }

    function raidMinhaVez() {
        return raidTurnoId() === raidMeuId();
    }

    function raidTela() {
        let tela = document.getElementById("tela-raid-invasao");

        if (tela) return tela;

        tela = document.createElement("div");
        tela.id = "tela-raid-invasao";
        tela.style.cssText = `
            display:none;
            position:fixed;
            inset:0;
            z-index:999999;
            background:rgba(2,6,23,.96);
            color:#fff;
            font-family:Arial,sans-serif;
        `;

        tela.innerHTML = `
            <div style="
                width:min(100vw,430px);
                height:100vh;
                margin:0 auto;
                background:#020617;
                display:flex;
                flex-direction:column;
                border-left:1px solid #334155;
                border-right:1px solid #334155;
            ">
                <div style="
                    padding:9px;
                    background:linear-gradient(90deg,#450a0a,#0f172a);
                    border-bottom:1px solid #ca8a04;
                    display:flex;
                    justify-content:space-between;
                    align-items:center;
                ">
                    <div>
                        <div id="raid-titulo" style="color:#facc15;font-weight:900;font-family:Cinzel,serif;">
                            🛡️ INVASÃO
                        </div>
                        <div id="raid-turno" style="font-size:12px;color:#cbd5e1;">
                            Aguardando...
                        </div>
                    </div>

                    <button onclick="sairDaRaidInvasao()" style="
                        background:#1e293b;
                        color:#fff;
                        border:1px solid #64748b;
                        border-radius:8px;
                        padding:7px 10px;
                        font-weight:900;
                    ">SAIR</button>
                </div>

                <div style="
                    margin:8px;
                    padding:8px;
                    border:1px solid #334155;
                    border-radius:10px;
                    background:rgba(15,23,42,.75);
                ">
                    <div style="color:#f87171;font-weight:900;margin-bottom:6px;">
                        👹 Inimigos
                    </div>
                    <div id="raid-lista-mobs" style="display:flex;flex-direction:column;gap:6px;"></div>
                </div>

                <div id="raid-log" class="eldora-combat-log" data-combat-log role="region" aria-label="Registro da invasão" style="flex:1; min-height:110px; margin:0 8px 8px;"></div>

                <div id="raid-menu-botoes" style="
                    display:grid;
                    grid-template-columns:1fr 1fr;
                    gap:8px;
                    padding:8px;
                ">
                    <button onclick="executarAcaoRaid('atacar')" style="
                        background:#1e293b;
                        border:1px solid #ef4444;
                        color:#fff;
                        border-radius:10px;
                        padding:10px;
                        font-weight:900;
                    ">⚔️ ATACAR</button>

                    <button onclick="abrirMenuSkillsRaid()" style="
                        background:#1e293b;
                        border:1px solid #8b5cf6;
                        color:#fff;
                        border-radius:10px;
                        padding:10px;
                        font-weight:900;
                    ">✨ SKILL</button>
                </div>

                <div id="raid-botoes-fim" style="display:none;padding:8px;">
                    <button onclick="sairDaRaidInvasao()" style="
                        width:100%;
                        background:#1e293b;
                        border:1px solid #22c55e;
                        color:#fff;
                        border-radius:10px;
                        padding:10px;
                        font-weight:900;
                    ">⬅️ VOLTAR AO MAPA</button>
                </div>
            </div>
        `;

        document.body.appendChild(tela);
        return tela;
    }

    function raidAdicionarLog(html) {
        const box = document.getElementById("raid-log");
        if (!box) return;
        window.EldoraCombatLog?.pushText(box, html, { actor: "Sistema" });
    }

    window.raidAdicionarLog = raidAdicionarLog;

    function raidRenderizar() {
        const raid = window.raidInvasaoAtual;
        if (!raid) return;

        const lista = document.getElementById("raid-lista-mobs");
        const turno = document.getElementById("raid-turno");
        const titulo = document.getElementById("raid-titulo");
        const menu = document.getElementById("raid-menu-botoes");

        const meta = raid.metadata || {};
        const turnoId = raidTurnoId();

        if (titulo) {
            titulo.innerText = `🛡️ ${meta.frente_nome || "INVASÃO"}`;
        }

        if (turno) {
            turno.innerText = raidMinhaVez() ? "✅ Sua vez!" : "⏳ Aguarde o turno...";
            turno.style.color = raidMinhaVez() ? "#22c55e" : "#cbd5e1";
        }

        if (menu) {
            menu.style.display = raidMinhaVez() && !window.bloqueioTurnoRaid ? "grid" : "none";
        }

        if (!lista) return;

        lista.innerHTML = "";

        Object.values(raid.monstros || {}).forEach(m => {
            const hp = Number(m.hp || 0);
            const maxHp = Number(m.max_hp || 1);
            const selecionado = String(window.raidInvasaoAlvoSelecionado || "") === String(m.id);

            const btn = document.createElement("button");
            btn.disabled = hp <= 0;
            btn.onclick = () => {
                if (hp <= 0) return;
                window.raidInvasaoAlvoSelecionado = m.id;
                raidRenderizar();
            };

            btn.style.cssText = `
                width:100%;
                background:${selecionado ? "rgba(127,29,29,.95)" : "rgba(15,23,42,.95)"};
                border:1px solid ${selecionado ? "#facc15" : "#334155"};
                border-radius:8px;
                padding:7px;
                color:#fff;
                text-align:left;
                opacity:${hp <= 0 ? ".45" : "1"};
            `;

            btn.innerHTML = `
                <div style="display:flex;justify-content:space-between;font-weight:900;font-size:12px;">
                    <span>${m.is_boss ? "👑" : "👹"} ${raidEscape(m.nome || m.name || "Monstro")}</span>
                    <span style="color:#facc15;">${selecionado ? "ALVO" : ""}</span>
                </div>
                <div style="height:7px;background:#020617;border-radius:999px;overflow:hidden;margin-top:5px;">
                    <div style="height:100%;width:${raidPct(hp, maxHp)}%;background:#ef4444;"></div>
                </div>
                <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">HP ${hp}/${maxHp}</div>
            `;

            lista.appendChild(btn);
        });
    }

    window.iniciarInterfaceRaid = async function(estadoRaid) {
        window.raidInvasaoAtual = estadoRaid;
        window.raidInvasaoAlvoSelecionado = null;
        window.bloqueioTurnoRaid = false;

        const primeiroMob = Object.values(estadoRaid.monstros || {}).find(m => Number(m.hp || 0) > 0);
        if (primeiroMob) window.raidInvasaoAlvoSelecionado = primeiroMob.id;

        try {
            const charId = localStorage.getItem("jogadorEldoraID");

            if (charId) {
                const res = await fetch(`/api/personagem/${charId}?t=${Date.now()}`, { cache: "no-store" });
                window.perfilDadosGlobais = await res.json();
            }
        } catch (e) {
            console.warn("Não carregou perfil antes da raid:", e);
        }

        const tela = raidTela();

        if (typeof ocultarUiMapaDuranteCombate === "function") ocultarUiMapaDuranteCombate();
        if (typeof travarMapaDuranteCombate === "function") travarMapaDuranteCombate(true);

        document.body.classList.add("combate-aberto");
        tela.style.display = "block";

        if (window.AudioManager) {
            window.AudioManager.tocarMusica("bgm_batalha");
        }

        window.EldoraCombatLog?.clear("raid-log", { sessionKey: String(window.raidInvasaoAtual?.raid_id || Date.now()), title: "Invasão iniciada", detail: "A defesa do reino começou." });

        raidAdicionarLog(`<span style="color:#facc15;font-weight:900;">⚔️ A defesa da invasão começou!</span>`);
        raidRenderizar();
    };

    window.executarAcaoRaid = function(acao, skillId = null) {
        const raid = window.raidInvasaoAtual;
        if (!raid || window.bloqueioTurnoRaid) return;

        if (!raidMinhaVez()) {
            raidAdicionarLog(`<span style="color:#94a3b8;">⏳ Ainda não é sua vez.</span>`);
            return;
        }

        let alvoId = window.raidInvasaoAlvoSelecionado;

        if (!alvoId || !raid.monstros?.[alvoId] || Number(raid.monstros[alvoId].hp || 0) <= 0) {
            const alvo = Object.values(raid.monstros || {}).find(m => Number(m.hp || 0) > 0);
            alvoId = alvo ? alvo.id : null;
            window.raidInvasaoAlvoSelecionado = alvoId;
        }

        if (!alvoId) {
            raidAdicionarLog(`<span style="color:#ef4444;">Nenhum inimigo vivo.</span>`);
            return;
        }

        window.bloqueioTurnoRaid = true;
        raidRenderizar();

        window.eldoraSocket.emit("enviarAcaoRaid", {
            raid_id: raid.raid_id,
            acao,
            alvo_id: alvoId,
            skill_id: skillId
        });
    };

    window.processarAnimacaoTurnoRaid = function(pacoteTurno) {
        const raid = window.raidInvasaoAtual;
        if (!raid || !pacoteTurno) return;

        const logs = Array.isArray(pacoteTurno.log) ? pacoteTurno.log : [];

        logs.forEach(log => {
            const inimigo = !!log.is_inimigo;
            const autor = raidEscape(log.autor_nome || log.autor_id || "Sistema");
            const texto = raidEscape(log.texto || "");

            raidAdicionarLog(`
                <span style="color:${inimigo ? "#f87171" : "#93c5fd"};font-weight:900;">
                    ${inimigo ? "👹" : "⚔️"} ${autor}
                </span>
                <span>${texto}</span>
            `);

            if (log.alvo_id && log.novo_hp !== undefined) {
                const alvoId = String(log.alvo_id);
                const novoHp = Math.max(0, Number(log.novo_hp || 0));

                if (raid.jogadores?.[alvoId]) raid.jogadores[alvoId].hp = novoHp;
                if (raid.monstros?.[alvoId]) raid.monstros[alvoId].hp = novoHp;
            }
        });

        if (pacoteTurno.atacante_id && raid.jogadores?.[pacoteTurno.atacante_id]) {
            if (pacoteTurno.novo_mp !== undefined) {
                raid.jogadores[pacoteTurno.atacante_id].mp = pacoteTurno.novo_mp;
            }
        }

        if (pacoteTurno.proximo_turno_id) {
            raid.proximo_turno_id = String(pacoteTurno.proximo_turno_id);

            if (Array.isArray(raid.ordem_turnos)) {
                const idx = raid.ordem_turnos.findIndex(id => String(id) === String(pacoteTurno.proximo_turno_id));
                if (idx >= 0) raid.turno_index = idx;
            }
        }

        window.bloqueioTurnoRaid = false;

        if (pacoteTurno.raid_encerrada) {
            const venceu = pacoteTurno.resultado === "vitoria";

            const menu = document.getElementById("raid-menu-botoes");
            const fim = document.getElementById("raid-botoes-fim");

            if (menu) menu.style.display = "none";
            if (fim) fim.style.display = "block";

            raidAdicionarLog(
                venceu
                    ? `<div style="color:#22c55e;font-weight:900;text-align:center;margin-top:8px;">🏆 FRENTE DEFENDIDA!</div>`
                    : `<div style="color:#ef4444;font-weight:900;text-align:center;margin-top:8px;">💀 FRENTE PERDIDA!</div>`
            );

            if (window.AudioManager) {
                window.AudioManager.tocarSFX(venceu ? "som_vitoria" : "som_monstro");
            }
        }

        raidRenderizar();
    };

    window.sairDaRaidInvasao = function() {
        const tela = document.getElementById("tela-raid-invasao");
        if (tela) tela.style.display = "none";

        window.raidInvasaoAtual = null;
        window.raidInvasaoAlvoSelecionado = null;
        window.bloqueioTurnoRaid = false;

        if (typeof restaurarUiMapaDepoisCombate === "function") restaurarUiMapaDepoisCombate();
        if (typeof travarMapaDuranteCombate === "function") travarMapaDuranteCombate(false);

        document.body.classList.remove("combate-aberto");

        if (window.AudioManager) {
            window.AudioManager.pararMusica();
            window.AudioManager.tocarMusica("bgm_capital");
        }
    };

    window.abrirMenuSkillsRaid = function() {
        const p = window.perfilDadosGlobais || {};
        const skillsEquipadas = p.skills_equipadas || p.equipped_skills || {};
        const dbSkills = p.database_skills || p.skills_database || {};
        const cooldowns = p.cooldowns || {};

        let menu = document.getElementById("menu-skills-raid");

        if (!menu) {
            menu = document.createElement("div");
            menu.id = "menu-skills-raid";
            menu.style.cssText = `
                position:fixed;
                inset:0;
                z-index:1000000;
                background:rgba(2,6,23,.75);
                display:flex;
                align-items:center;
                justify-content:center;
            `;
            document.body.appendChild(menu);
        }

        let html = `
            <div style="
                width:min(92vw,340px);
                background:#0f172a;
                border:1px solid #8b5cf6;
                border-radius:12px;
                padding:14px;
                color:#fff;
            ">
                <div style="color:#facc15;font-weight:900;text-align:center;margin-bottom:10px;">
                    ✨ SKILLS
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        `;

        let encontrou = false;

        Object.values(skillsEquipadas).forEach(skillId => {
            if (!skillId) return;

            encontrou = true;

            const info = dbSkills[skillId] || {};
            const nome = info.display_name || String(skillId).replace(/_/g, " ");
            const cd = Number(cooldowns[skillId] || 0);
            const bloqueado = cd > 0;

            html += `
                <button ${bloqueado ? "" : `onclick="usarSkillRaid('${skillId}')"`} style="
                    border:1px solid ${bloqueado ? "#ef4444" : "#8b5cf6"};
                    background:#1e293b;
                    color:#fff;
                    border-radius:9px;
                    padding:8px;
                    font-weight:900;
                    opacity:${bloqueado ? ".55" : "1"};
                ">
                    ${raidEscape(nome)}
                    ${bloqueado ? `<br><span style="color:#ef4444;">CD ${cd}</span>` : ""}
                </button>
            `;
        });

        if (!encontrou) {
            html += `<div style="grid-column:1/-1;color:#94a3b8;text-align:center;">Nenhuma skill equipada.</div>`;
        }

        html += `
                </div>
                <button onclick="fecharMenuSkillsRaid()" style="
                    margin-top:10px;
                    width:100%;
                    border:1px solid #475569;
                    background:transparent;
                    color:#cbd5e1;
                    border-radius:8px;
                    padding:8px;
                    font-weight:900;
                ">Fechar</button>
            </div>
        `;

        menu.innerHTML = html;
        menu.style.display = "flex";
    };

    window.fecharMenuSkillsRaid = function() {
        const menu = document.getElementById("menu-skills-raid");
        if (menu) menu.style.display = "none";
    };

    window.usarSkillRaid = function(skillId) {
        fecharMenuSkillsRaid();
        executarAcaoRaid("magia", skillId);
    };
}
