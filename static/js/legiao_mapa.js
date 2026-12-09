// =====================================================================
// LEGIÃO DO NECROMANTE NO MAPA
// A legião é permanente: os esqueletos vivos seguem o herói em fila,
// menores que ele, como bichinhos. Tocar num deles abre o painel da
// legião, com a vida de cada um e o botão de restaurar (1 Ectoplasma).
// Só desenha: quantos esqueletos existem e a vida deles vem do servidor.
// =====================================================================
(function () {
    'use strict';

    const URL_FOLHA = 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/dungeon_01/esqueleto_catacumbas.png';
    const TEXTURA = 'legiao_mapa_esqueleto';
    const ALTURA = 30;         // altura no mapa (o herói tem cerca de 48)
    const ESPACO = 24;         // distância entre cada um na fila, em px do mapa
    const PASSO_HISTORICO = 3; // o rastro do herói guarda um ponto a cada 3 px

    let lista = [];            // [{hp, max}] vindos do servidor
    let ectoplasma = 0;
    let cena = null, heroi = null, sprites = [], rastro = [];
    let texturaPromessa = null, ultimaProfundidade = 0, combateAntes = false;

    const reduz = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const meuId = () => localStorage.getItem('jogadorEldoraID') || '';

    // Recorta os 6 quadros da folha do Esqueleto das Catacumbas numa tira sem bordas vazias.
    function carregarTextura(scene) {
        if (scene.textures.exists(TEXTURA)) return Promise.resolve();
        if (texturaPromessa) return texturaPromessa;
        texturaPromessa = new Promise((resolve, reject) => {
            const im = new Image();
            im.crossOrigin = 'anonymous';
            im.onload = () => resolve(im);
            im.onerror = () => reject(new Error('folha do esqueleto'));
            im.src = URL_FOLHA;
        }).then(im => {
            const lado = im.naturalHeight, total = Math.max(1, Math.floor(im.naturalWidth / lado));
            const base = document.createElement('canvas');
            base.width = im.naturalWidth; base.height = lado;
            const bctx = base.getContext('2d', { willReadFrequently: true });
            bctx.drawImage(im, 0, 0);
            let x0 = lado, y0 = lado, x1 = 0, y1 = 0;
            for (let i = 0; i < total; i++) {
                const d = bctx.getImageData(i * lado, 0, lado, lado).data;
                for (let y = 0; y < lado; y += 2) for (let x = 0; x < lado; x += 2) {
                    if (d[(y * lado + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
                }
            }
            const w = Math.max(1, x1 - x0 + 2), h = Math.max(1, y1 - y0 + 2);
            const tira = document.createElement('canvas');
            tira.width = w * total; tira.height = h;
            const tctx = tira.getContext('2d');
            for (let i = 0; i < total; i++) tctx.drawImage(base, i * lado + x0, y0, w, h, i * w, 0, w, h);
            const jogo = window.jogoEldora;
            const texturas = (cena && cena.textures) || (jogo && jogo.textures);
            if (!texturas || texturas.exists(TEXTURA)) return;
            const tex = texturas.addCanvas(TEXTURA, tira);
            for (let i = 0; i < total; i++) tex.add(i, 0, i * w, 0, w, h);
            const anims = (cena && cena.anims) || (jogo && jogo.anims);
            if (anims && !anims.exists(TEXTURA + '_anda')) {
                anims.create({ key: TEXTURA + '_anda', frames: Array.from({ length: total }, (_, i) => ({ key: TEXTURA, frame: i })), frameRate: 6, repeat: -1 });
            }
        }).catch(e => { texturaPromessa = null; throw e; });
        return texturaPromessa;
    }

    function pePonto() {
        if (!heroi) return null;
        const pe = heroi.body ? heroi.body.bottom : heroi.y + heroi.displayHeight * 0.4;
        return { x: heroi.x, y: pe };
    }

    function destruirSprites() {
        sprites.forEach(s => { if (s && s.scene) s.destroy(); });
        sprites = [];
    }

    // Garante um sprite por esqueleto vivo, saindo de trás do herói.
    function montarSprites() {
        if (!cena || !heroi || !cena.textures.exists(TEXTURA)) return;
        while (sprites.length > lista.length) { const s = sprites.pop(); if (s && s.scene) s.destroy(); }
        const p = pePonto();
        while (sprites.length < lista.length) {
            const s = cena.add.sprite(p.x, p.y, TEXTURA, 0).setOrigin(0.5, 1);
            const fonte = s.frame;
            s.setDisplaySize(ALTURA * (fonte.width / fonte.height), ALTURA);
            s.setAlpha(0.95);
            s.setInteractive({ useHandCursor: true });
            s.on('pointerdown', (ponteiro, lx, ly, evento) => {
                if (evento && evento.stopPropagation) evento.stopPropagation();
                abrirPainel();
            });
            if (!reduz() && cena.anims.exists(TEXTURA + '_anda')) s.play({ key: TEXTURA + '_anda', startFrame: (sprites.length * 2) % 6 });
            sprites.push(s);
        }
        sprites.forEach((s, i) => {
            const e = lista[i];
            const fracao = e && e.max ? e.hp / e.max : 1;
            // Esqueleto muito ferido fica avermelhado.
            if (fracao <= 0.35) s.setTint(0xffb4b4); else s.clearTint();
        });
    }

    // Ponto do rastro que está "distancia" px atrás do herói.
    function pontoNoRastro(distancia) {
        let resto = distancia;
        for (let i = rastro.length - 1; i > 0; i--) {
            const a = rastro[i], b = rastro[i - 1];
            const seg = Math.hypot(a.x - b.x, a.y - b.y);
            if (seg >= resto) {
                const t = seg ? resto / seg : 0;
                return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            }
            resto -= seg;
        }
        return rastro[0] || pePonto();
    }

    function aCadaQuadro(time) {
        if (!heroi || !heroi.active || !sprites.length) return;
        const p = pePonto();
        const ultimo = rastro[rastro.length - 1];
        if (!ultimo || Math.hypot(p.x - ultimo.x, p.y - ultimo.y) >= PASSO_HISTORICO) {
            rastro.push(p);
            const maximo = Math.ceil((ESPACO * (sprites.length + 1)) / PASSO_HISTORICO) + 8;
            if (rastro.length > maximo) rastro.splice(0, rastro.length - maximo);
        }
        sprites.forEach((s, i) => {
            const alvo = pontoNoRastro(ESPACO * (i + 1));
            if (!alvo) return;
            const dx = alvo.x - s.x;
            if (Math.abs(dx) > 0.4) s.setFlipX(dx > 0); // a folha olha para a esquerda
            s.setPosition(Math.round(alvo.x), Math.round(alvo.y));
        });
        if (time - ultimaProfundidade >= 40 && typeof cena.calcularProfundidadeAtor === 'function') {
            ultimaProfundidade = time;
            sprites.forEach(s => {
                const d = cena.calcularProfundidadeAtor(s);
                if (s.depth !== d) s.setDepth(d);
            });
        }
    }

    function desligar() {
        if (cena && cena.events) cena.events.off('update', aCadaQuadro);
        destruirSprites();
        rastro = [];
        cena = null; heroi = null;
    }

    function ligar(scene) {
        desligar();
        cena = scene; heroi = scene.player;
        rastro = [];
        scene.events.on('update', aCadaQuadro);
        scene.events.once('shutdown', desligar);
        scene.events.once('destroy', desligar);
        atualizar();
    }

    async function atualizar() {
        const id = meuId();
        if (!id) return;
        try {
            const r = await fetch(`/api/legiao/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
            if (!r.ok) return;
            const dados = await r.json();
            lista = dados.necromante && Array.isArray(dados.esqueletos) ? dados.esqueletos : [];
            ectoplasma = Number(dados.ectoplasma) || 0;
        } catch (e) { return; }
        if (!lista.length) { destruirSprites(); return; }
        if (!cena) return;
        try { await carregarTextura(cena); } catch (e) { return; }
        montarSprites();
        pintarPainel();
    }

    // Procura a cena do mapa (ela é recriada ao trocar de região) e percebe o fim das lutas.
    function vigiar() {
        const scene = window.jogoEldora && window.jogoEldora.scene && window.jogoEldora.scene.getScene && window.jogoEldora.scene.getScene('MapaScene');
        const ativa = scene && scene.sys && scene.sys.isActive && scene.sys.isActive() && scene.player && scene.player.active;
        if (ativa && (scene !== cena || scene.player !== heroi)) ligar(scene);
        const emCombate = !!window.combateAbertoBloqueandoMapa;
        if (combateAntes && !emCombate) atualizar(); // a luta acabou: a legião pode ter mudado
        combateAntes = emCombate;
    }

    // ------------------------------------------------------------------
    // Painel da legião
    // ------------------------------------------------------------------
    function estilos() {
        if (document.getElementById('estilo-legiao-mapa')) return;
        const s = document.createElement('style');
        s.id = 'estilo-legiao-mapa';
        s.textContent = `
#legiao-painel{position:fixed;inset:0;z-index:100050;display:flex;align-items:center;justify-content:center;background:rgba(6,2,16,.72);}
#legiao-painel .lp-caixa{width:min(92vw,360px);max-height:84vh;overflow:auto;box-sizing:border-box;padding:16px 14px 14px;border-radius:14px;
  background:linear-gradient(180deg,#1d1030,#120a1f);border:1px solid rgba(196,181,253,.45);box-shadow:0 10px 30px rgba(0,0,0,.6);color:#ede9fe;font-family:inherit;}
#legiao-painel h3{margin:0 0 4px;font-size:17px;color:#e9d5ff;text-align:center;}
#legiao-painel .lp-sub{margin:0 0 12px;font-size:12.5px;line-height:1.4;color:#c4b5fd;text-align:center;}
#legiao-painel .lp-linha{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:13px;}
#legiao-painel .lp-linha span{width:104px;flex:none;white-space:nowrap;}
#legiao-painel .lp-barra{flex:1;height:10px;border-radius:5px;background:rgba(255,255,255,.08);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(237,228,211,.25);}
#legiao-painel .lp-barra i{display:block;height:100%;background:linear-gradient(90deg,#c4b5fd,#f5f0e6);}
#legiao-painel .lp-barra.baixa i{background:linear-gradient(90deg,#ef4444,#fca5a5);}
#legiao-painel .lp-hp{width:62px;flex:none;text-align:right;font-variant-numeric:tabular-nums;color:#ddd6fe;}
#legiao-painel .lp-vazio{text-align:center;font-size:13px;color:#c4b5fd;margin:12px 0;}
#legiao-painel .lp-acoes{display:flex;gap:8px;margin-top:14px;}
#legiao-painel button{flex:1;min-height:42px;border-radius:10px;border:1px solid rgba(196,181,253,.5);font-weight:700;font-size:14px;cursor:pointer;}
#legiao-painel .lp-restaurar{background:linear-gradient(180deg,#7c3aed,#5b21b6);color:#fff;}
#legiao-painel .lp-restaurar:disabled{opacity:.45;cursor:default;}
#legiao-painel .lp-fechar{background:rgba(255,255,255,.06);color:#ede9fe;}
#legiao-painel .lp-msg{min-height:18px;margin-top:8px;font-size:12.5px;text-align:center;color:#fca5a5;}`;
        document.head.appendChild(s);
    }

    function pintarPainel(mensagem) {
        const p = document.getElementById('legiao-painel');
        if (!p) return;
        const feridos = lista.filter(e => e.hp < e.max).length;
        const linhas = lista.length ? lista.map((e, i) => {
            const f = e.max ? e.hp / e.max : 1;
            return `<div class="lp-linha"><span>💀 Esqueleto ${i + 1}</span><div class="lp-barra${f <= 0.35 ? ' baixa' : ''}"><i style="width:${Math.round(f * 100)}%"></i></div><b class="lp-hp">${e.hp}/${e.max}</b></div>`;
        }).join('') : '<p class="lp-vazio">Nenhum esqueleto na legião. Use Levantar Esqueletos em combate para erguer um.</p>';
        p.querySelector('.lp-lista').innerHTML = linhas;
        p.querySelector('.lp-sub').textContent = `${lista.length} esqueleto(s) · 👻 ${ectoplasma} Ectoplasma · o da frente apara metade de cada golpe.`;
        const botao = p.querySelector('.lp-restaurar');
        botao.disabled = !feridos || ectoplasma < 1;
        botao.textContent = feridos ? 'Restaurar o mais ferido (1 👻)' : 'Todos com vida cheia';
        if (mensagem !== undefined) p.querySelector('.lp-msg').textContent = mensagem;
    }

    async function restaurar() {
        const p = document.getElementById('legiao-painel');
        const botao = p && p.querySelector('.lp-restaurar');
        if (botao) botao.disabled = true;
        try {
            const r = await fetch(`/api/legiao/${encodeURIComponent(meuId())}/restaurar`, {
                method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}'
            });
            const dados = await r.json().catch(() => ({}));
            if (!r.ok || dados.erro) { pintarPainel(dados.erro || 'Não foi possível restaurar agora.'); return; }
            lista = dados.esqueletos || lista;
            ectoplasma = Number(dados.ectoplasma) || 0;
            if (window.perfilDadosGlobais) window.perfilDadosGlobais.ectoplasma_qtd = ectoplasma;
            montarSprites();
            pintarPainel('');
            const p2 = document.getElementById('legiao-painel');
            const linha = p2 && p2.querySelectorAll('.lp-linha')[dados.restaurado];
            if (linha && !reduz()) linha.animate([{ background: 'rgba(196,181,253,.35)' }, { background: 'transparent' }], { duration: 900 });
        } catch (e) {
            pintarPainel('Sem conexão. Tente de novo.');
        }
    }

    function abrirPainel() {
        estilos();
        let p = document.getElementById('legiao-painel');
        if (!p) {
            p = document.createElement('div');
            p.id = 'legiao-painel';
            p.setAttribute('role', 'dialog');
            p.setAttribute('aria-label', 'Legião do Necromante');
            p.innerHTML = '<div class="lp-caixa"><h3>💀 Sua legião</h3><p class="lp-sub"></p><div class="lp-lista"></div>' +
                '<div class="lp-acoes"><button type="button" class="lp-fechar">Fechar</button><button type="button" class="lp-restaurar"></button></div><div class="lp-msg"></div></div>';
            p.addEventListener('click', ev => { if (ev.target === p) fecharPainel(); });
            p.querySelector('.lp-fechar').addEventListener('click', fecharPainel);
            p.querySelector('.lp-restaurar').addEventListener('click', restaurar);
            document.body.appendChild(p);
        }
        pintarPainel('');
        atualizar();
    }

    function fecharPainel() {
        const p = document.getElementById('legiao-painel');
        if (p) p.remove();
    }

    setInterval(vigiar, 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizar(); });
    window.LegiaoMapa = { atualizar, abrirPainel, fecharPainel, quantidade: () => lista.length };
})();
