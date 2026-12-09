// =====================================================================
// LEGIÃO DO NECROMANTE NA ARENA
// Mostra os esqueletos invocados por "Levantar Esqueletos": a invocação
// (círculo rúnico, chão rachando, esqueleto subindo), a fila atrás do
// herói (até 10), o ataque em sequência, a barra de vida de cada um, o golpe
// aparado pelo da frente e o desmoronar de quem cai. A legião é permanente.
// Só desenha: quantos esqueletos existem e quanto dano causam vem do
// servidor, pelos registros do turno (tipo "invocacao").
// =====================================================================
(function () {
    'use strict';

    const BASE = 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/';
    const URL_FOLHA_ESQUELETO = BASE + 'mob/dungeon_01/esqueleto_catacumbas.png';
    const URL_FX = () => window.LEGIAO_URL_FX || (BASE + 'efeitos/invocacao_sombria.png');
    // Esqueleto saindo da terra: 6 quadros lado a lado. CAIXA é onde fica o esqueleto
    // parado dentro de cada quadro (frações), para o último quadro encaixar no lugar dele.
    const URL_SURGE = () => window.LEGIAO_URL_SURGE || (BASE + 'efeitos/esqueleto_surgindo.png');
    const SURGE_QUADROS = 6;
    const CAIXA = { x: 0.2054, y: 0.0820, w: 0.5893, h: 0.8197 };
    const MAX = 10; // 8 normalmente; o Exército Eterno libera +2.
    // Lugares da legião em volta do herói, sem cobrir o corpo dele: x é a fração da largura
    // da arena, sobe é quanto o pé fica acima do pé do herói (fração da altura do herói)
    // e tam é a altura do esqueleto (fração da altura do herói). Mais alto = mais longe.
    // A legião fica entre o herói e o monstro, em fileiras; só um espia atrás do herói.
    // Nenhum lugar deixa o esqueleto ou o círculo da invocação sair da arena.
    const LUGARES = [
        { x: 0.460, sobe: 0.00, tam: 0.50 }, { x: 0.140, sobe: 0.20, tam: 0.42 },
        { x: 0.565, sobe: 0.00, tam: 0.50 }, { x: 0.410, sobe: 0.16, tam: 0.43 },
        { x: 0.490, sobe: 0.16, tam: 0.43 }, { x: 0.570, sobe: 0.16, tam: 0.43 },
        { x: 0.450, sobe: 0.30, tam: 0.36 }, { x: 0.550, sobe: 0.30, tam: 0.36 },
        { x: 0.350, sobe: 0.30, tam: 0.36 }, { x: 0.500, sobe: 0.40, tam: 0.31 }
    ];

    let quadrosPromessa = null;
    let surgePromessa = null;
    // Palco atual: null = arena da caçada; a raid da invasão passa os ids do palco dela.
    let palco = null;
    let esqueletos = [];
    let timerQuadros = null;

    const reduz = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const esperar = ms => new Promise(r => setTimeout(r, ms));

    function arena() { return document.getElementById(palco ? palco.arena : 'arena-box'); }
    function heroi() { return document.getElementById(palco ? palco.heroi : 'sprite-player'); }
    function mob() { return document.getElementById(palco ? palco.mob : 'sprite-mob'); }
    function lugares() { return (palco && palco.lugares) || LUGARES; }

    function camada() {
        const a = arena();
        if (!a) return null;
        let c = document.getElementById('legiao-necromante');
        if (c && c.parentElement !== a) a.appendChild(c); // trocou de palco
        if (!c) {
            c = document.createElement('div');
            c.id = 'legiao-necromante';
            c.setAttribute('aria-hidden', 'true');
            c.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4;overflow:visible;';
            a.appendChild(c);
        }
        if (!document.getElementById('estilo-legiao-necromante')) {
            const s = document.createElement('style');
            s.id = 'estilo-legiao-necromante';
            s.textContent = `
#legiao-necromante .legiao-esq{position:absolute;transform-origin:50% 100%;will-change:transform,opacity;}
#legiao-necromante .legiao-esq img{display:block;width:100%;height:100%;object-fit:contain;object-position:50% 100%;
  filter:saturate(.7) brightness(.92) drop-shadow(0 0 6px rgba(168,85,247,.55));}
#legiao-necromante .legiao-vida{position:absolute;left:18%;right:18%;bottom:-5px;height:4px;border-radius:2px;
  background:rgba(20,8,36,.85);box-shadow:0 0 0 1px rgba(237,228,211,.55);overflow:hidden;}
#legiao-necromante .legiao-vida i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#c4b5fd,#f5f0e6);transition:width .3s;}
#legiao-necromante .legiao-vida.baixa i{background:linear-gradient(90deg,#f87171,#fca5a5);}
#legiao-necromante .legiao-fx{position:absolute;background-repeat:no-repeat;transform:translate(-50%,-50%);}
#legiao-necromante .legiao-surge{position:absolute;background-repeat:no-repeat;}

.legiao-orbe{position:absolute;pointer-events:none;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;
  background:radial-gradient(circle,#fff 0,#e9d5ff 25%,rgba(168,85,247,.85) 50%,rgba(168,85,247,0) 72%);z-index:31;}
.legiao-fagulha{position:absolute;pointer-events:none;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;
  background:#f3e8ff;box-shadow:0 0 6px #a855f7,0 0 12px #a855f7;z-index:31;}
.legiao-sombra{position:absolute;inset:0;pointer-events:none;z-index:2;opacity:0;
  background:radial-gradient(ellipse at 28% 72%,rgba(30,8,60,.3) 0,rgba(14,4,32,.62) 55%,rgba(6,2,16,.78) 100%);}
.legiao-estouro{position:absolute;border-radius:50%;pointer-events:none;z-index:31;
  background:radial-gradient(circle,rgba(255,255,255,.95) 0,rgba(216,180,254,.9) 22%,rgba(147,51,234,.75) 45%,rgba(88,28,135,0) 70%);}
.legiao-lasca{position:absolute;width:6px;height:3px;border-radius:2px;pointer-events:none;z-index:31;background:#ede4d3;box-shadow:0 0 5px #c084fc;}
.legiao-rotulo{position:absolute;z-index:999;pointer-events:none;white-space:nowrap;transform:translate(-50%,-50%);
  font-family:'Cinzel','Impact',sans-serif;font-weight:900;font-size:18px;color:#e9d5ff;-webkit-text-stroke:1px #2e1065;text-shadow:0 0 8px #a855f7;}
.legiao-ossos{position:absolute;pointer-events:none;z-index:31;border-radius:50%;
  border:3px dashed rgba(237,228,211,.95);box-shadow:0 0 12px rgba(237,228,211,.8),inset 0 0 18px rgba(168,85,247,.55);}
.legiao-miasma-praga{background:radial-gradient(circle,rgba(132,204,22,.6) 0,rgba(77,124,15,.35) 45%,rgba(20,40,5,0) 70%) !important;}
.legiao-miasma{position:absolute;pointer-events:none;z-index:31;border-radius:50%;
  background:radial-gradient(circle,rgba(126,34,206,.55) 0,rgba(74,222,128,.25) 45%,rgba(30,8,60,0) 70%);}
#legiao-necromante .legiao-po{position:absolute;width:4px;height:4px;border-radius:50%;background:#e7e1d6;box-shadow:0 0 4px #c4b5fd;}
.legiao-corte{position:absolute;height:4px;border-radius:3px;pointer-events:none;z-index:7;
  background:linear-gradient(90deg,rgba(168,85,247,0),#e9d5ff 45%,#a855f7 70%,rgba(168,85,247,0));
  box-shadow:0 0 10px #a855f7,0 0 18px rgba(168,85,247,.7);}
.legiao-numero{position:absolute;z-index:999;pointer-events:none;white-space:nowrap;text-align:center;
  font-family:'Cinzel','Impact',sans-serif;font-weight:900;font-size:30px;color:#d8b4fe;
  -webkit-text-stroke:1.5px #2e1065;text-shadow:0 0 10px #a855f7,0 2px 0 #1e0b3a;}
.legiao-numero small{display:block;font-size:.42em;letter-spacing:1px;color:#f3e8ff;-webkit-text-stroke:0;}`;
            document.head.appendChild(s);
        }
        return c;
    }

    // Recorta os 6 quadros da folha do Esqueleto das Catacumbas, virados para o monstro.
    function quadros() {
        if (quadrosPromessa) return quadrosPromessa;
        quadrosPromessa = new Promise((resolve, reject) => {
            const im = new Image();
            im.crossOrigin = 'anonymous';
            im.onload = () => resolve(im);
            im.onerror = () => reject(new Error('folha do esqueleto'));
            im.src = URL_FOLHA_ESQUELETO;
        }).then(async im => {
            const lado = im.naturalHeight, total = Math.floor(im.naturalWidth / lado);
            const base = document.createElement('canvas');
            base.width = im.naturalWidth; base.height = lado;
            const bctx = base.getContext('2d', { willReadFrequently: true });
            bctx.drawImage(im, 0, 0);
            // Caixa que cabe em todos os quadros, para o esqueleto não "pular".
            let x0 = lado, y0 = lado, x1 = 0, y1 = 0;
            for (let i = 0; i < total; i++) {
                const d = bctx.getImageData(i * lado, 0, lado, lado).data;
                for (let y = 0; y < lado; y += 2) for (let x = 0; x < lado; x += 2) {
                    if (d[(y * lado + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
                }
            }
            const w = x1 - x0 + 2, h = y1 - y0 + 2;
            const urls = [];
            for (let i = 0; i < total; i++) {
                const c = document.createElement('canvas'); c.width = w; c.height = h;
                const ctx = c.getContext('2d');
                ctx.translate(w, 0); ctx.scale(-1, 1); // a folha olha para a esquerda
                ctx.drawImage(base, i * lado + x0, y0, w, h, 0, 0, w, h);
                const blob = await new Promise(r => c.toBlob(r, 'image/png'));
                urls.push(URL.createObjectURL(blob));
            }
            await Promise.all(urls.map(u => { const t = new Image(); t.src = u; return t.decode ? t.decode().catch(() => {}) : null; }));
            return { urls, proporcao: w / h };
        }).catch(e => { quadrosPromessa = null; throw e; });
        return quadrosPromessa;
    }

    function surgimento() {
        if (surgePromessa) return surgePromessa;
        surgePromessa = new Promise((resolve, reject) => {
            const im = new Image();
            im.onload = () => resolve(im.src);
            im.onerror = () => { surgePromessa = null; reject(new Error('folha do surgimento')); };
            im.src = URL_SURGE();
        });
        return surgePromessa;
    }

    // Medidas do herói dentro da arena (ignora transform das animações).
    function medidas() {
        const a = arena(), h = heroi();
        if (!a || !h || !h.offsetHeight) return null;
        return {
            largArena: a.clientWidth, altArena: a.clientHeight,
            cx: h.offsetLeft + h.offsetWidth / 2,
            pes: h.offsetTop + h.offsetHeight * 0.97,
            altHeroi: h.offsetHeight, largHeroi: h.offsetWidth
        };
    }

    function posicionar(esq, m, proporcao) {
        const lugar = lugares()[esq.indice];
        const alt = m.altHeroi * lugar.tam;
        const larg = alt * proporcao;
        let cx = lugar.x * m.largArena;
        // o círculo da invocação (1,9x a largura) também precisa caber na arena
        const folga = larg * 0.95 + 4;
        const limite = (palco && palco.maxX) || 0.64;
        cx = Math.max(folga, Math.min(m.largArena * limite - larg / 2, cx));
        const pes = m.pes - lugar.sobe * m.altHeroi;
        Object.assign(esq.el.style, {
            width: larg + 'px', height: alt + 'px',
            left: (cx - larg / 2) + 'px', top: (pes - alt) + 'px',
            zIndex: String(10 - Math.round(lugar.sobe * 20)),
            opacity: String(Math.max(0.68, 0.9 - lugar.sobe * 0.5))
        });
        esq.cx = cx; esq.pes = pes; esq.alt = alt; esq.larg = larg;
    }

    function reposicionarTodos() {
        const m = medidas();
        if (!m || !esqueletos.length) return;
        quadros().then(q => esqueletos.forEach(e => posicionar(e, m, q.proporcao))).catch(() => {});
    }

    function ligarQuadros(urls) {
        if (timerQuadros || reduz()) return;
        timerQuadros = setInterval(() => {
            if (!esqueletos.length) { clearInterval(timerQuadros); timerQuadros = null; return; }
            if (document.hidden) return;
            esqueletos.forEach(e => { e.q = (e.q + 1) % urls.length; e.img.src = urls[e.q]; });
        }, 190);
    }

    function criarEsqueleto(q, m) {
        const c = camada();
        const indice = esqueletos.length;
        const el = document.createElement('div');
        el.className = 'legiao-esq';
        const img = document.createElement('img');
        img.alt = '';
        const fase = (indice * 2) % q.urls.length;
        img.src = q.urls[fase];
        el.appendChild(img);
        const vida = document.createElement('div');
        vida.className = 'legiao-vida';
        vida.appendChild(document.createElement('i'));
        el.appendChild(vida);
        c.appendChild(el);
        const esq = { el, img, indice, q: fase, vida, fracao: 1 };
        posicionar(esq, m, q.proporcao);
        esqueletos.push(esq);
        ligarQuadros(q.urls);
        return esq;
    }

    // Círculo rúnico animado pela folha invocacao_sombria (3x4 quadros de 128 px).
    function tocarCirculo(cx, pes, tamanho) {
        const c = camada();
        const fx = document.createElement('div');
        fx.className = 'legiao-fx';
        const t = tamanho;
        Object.assign(fx.style, {
            width: t + 'px', height: t + 'px', left: cx + 'px', top: (pes - t * 0.22) + 'px',
            backgroundImage: `url('${URL_FX()}')`, backgroundSize: `${t * 3}px ${t * 4}px`, zIndex: '0'
        });
        c.appendChild(fx);
        let i = 0;
        return new Promise(resolve => {
            const passo = () => {
                if (i >= 12) { fx.remove(); resolve(); return; }
                fx.style.backgroundPosition = `${-(i % 3) * t}px ${-Math.floor(i / 3) * t}px`;
                i++;
                setTimeout(passo, 85);
            };
            passo();
        });
    }

    // Ponta do cajado / mão erguida do herói, de onde sai a energia.
    function pontoDeConjuracao() {
        const h = heroi();
        if (!h) return null;
        return { x: h.offsetLeft + h.offsetWidth * 0.74, y: h.offsetTop + h.offsetHeight * 0.2 };
    }

    // Pose de conjuração: o herói se ergue e inclina, um orbe roxo acende na mão
    // e a arena escurece. Devolve a função que desfaz tudo.
    function iniciarConjuracao() {
        const a = arena(), h = heroi(), c = camada();
        if (!a || !c) return () => {};
        const sombra = document.createElement('div');
        sombra.className = 'legiao-sombra';
        a.appendChild(sombra);
        sombra.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'forwards' });
        let pose = null;
        if (h) {
            pose = h.animate([
                { transform: 'translateY(0) rotate(0deg) scale(1)' },
                { transform: 'translateY(-5%) rotate(-3deg) scale(1.05,1.03)' }
            ], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'forwards' });
        }
        const p = pontoDeConjuracao();
        let orbe = null, pulso = null;
        if (p) {
            orbe = document.createElement('div');
            orbe.className = 'legiao-orbe';
            orbe.style.left = p.x + 'px'; orbe.style.top = p.y + 'px';
            a.appendChild(orbe);
            pulso = orbe.animate([
                { transform: 'scale(.4)', opacity: 0.6 }, { transform: 'scale(1.25)', opacity: 1 }, { transform: 'scale(.9)', opacity: 0.85 }
            ], { duration: 520, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
        }
        return async () => {
            const volta = [];
            if (pose && h) {
                volta.push(h.animate([
                    { transform: 'translateY(-5%) rotate(-3deg) scale(1.05,1.03)' },
                    { transform: 'translateY(0) rotate(0deg) scale(1)' }
                ], { duration: 240, easing: 'ease-in' }).finished.catch(() => {}).then(() => pose.cancel()));
            }
            volta.push(sombra.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' })
                .finished.catch(() => {}).then(() => sombra.remove()));
            if (orbe) {
                if (pulso) pulso.cancel();
                volta.push(orbe.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(2.2)', opacity: 0 }],
                    { duration: 240, fill: 'forwards' }).finished.catch(() => {}).then(() => orbe.remove()));
            }
            await Promise.all(volta);
        };
    }

    // Fagulhas roxas da mão do herói até o ponto da invocação.
    function rastroDeEnergia(destX, destY) {
        const a = arena(), p = pontoDeConjuracao();
        if (!a || !p) return;
        const dx = destX - p.x, dy = destY - p.y;
        for (let k = 0; k < 7; k++) {
            const f = document.createElement('div');
            f.className = 'legiao-fagulha';
            f.style.left = p.x + 'px'; f.style.top = p.y + 'px';
            a.appendChild(f);
            const arco = -40 - (k % 3) * 14;
            f.animate([
                { transform: 'translate(0,0) scale(1)', opacity: 0 },
                { transform: `translate(${dx * 0.5}px,${dy * 0.5 + arco}px) scale(1.2)`, opacity: 1, offset: 0.5 },
                { transform: `translate(${dx}px,${dy}px) scale(.5)`, opacity: 0.2 }
            ], { duration: 380, delay: k * 45, easing: 'ease-in', fill: 'backwards' })
                .finished.then(() => f.remove(), () => f.remove());
        }
    }

    // Toca os 6 quadros do esqueleto saindo da terra no lugar exato dele.
    async function tocarSurgimento(esq, url, opacidade) {
        const c = camada();
        const W = esq.larg / CAIXA.w, H = esq.alt / CAIXA.h;
        const el = document.createElement('div');
        el.className = 'legiao-surge';
        Object.assign(el.style, {
            width: W + 'px', height: H + 'px',
            left: (esq.cx - esq.larg / 2 - CAIXA.x * W) + 'px',
            top: (esq.pes - esq.alt - CAIXA.y * H) + 'px',
            zIndex: esq.el.style.zIndex, opacity: opacidade,
            backgroundImage: `url('${url}')`, backgroundSize: `${W * SURGE_QUADROS}px ${H}px`,
            backgroundPosition: '0 0'
        });
        c.appendChild(el);
        const tempos = [200, 110, 110, 110, 130, 150];
        for (let i = 0; i < SURGE_QUADROS; i++) {
            el.style.backgroundPosition = `${-i * W}px 0`;
            await esperar(tempos[i]);
        }
        return el;
    }

    async function animarSubida(esq) {
        const h = heroi();
        const brilho = h && h.animate([
            { filter: 'drop-shadow(0 0 0 rgba(168,85,247,0)) brightness(1)' },
            { filter: 'drop-shadow(0 0 14px rgba(168,85,247,.95)) brightness(1.25) saturate(1.2)', offset: 0.4 },
            { filter: 'drop-shadow(0 0 0 rgba(168,85,247,0)) brightness(1)' }
        ], { duration: 1100, easing: 'ease-out' });
        rastroDeEnergia(esq.cx, esq.pes - esq.alt * 0.1);
        await esperar(200);
        const circulo = tocarCirculo(esq.cx, esq.pes, esq.larg * 1.9);
        const alvoOpacidade = esq.opacidade || esq.el.style.opacity;
        esq.el.style.opacity = '0';
        let url = null;
        try { url = await surgimento(); } catch (e) { url = null; }
        if (url) {
            await esperar(120);
            const surge = await tocarSurgimento(esq, url, alvoOpacidade);
            esq.el.style.opacity = alvoOpacidade;
            surge.remove();
        } else {
            await esperar(260);
            esq.el.style.opacity = alvoOpacidade;
            await esq.el.animate([
                { transform: 'translateY(38%)', clipPath: 'inset(0 0 62% 0)', filter: 'blur(3px) brightness(2.2)' },
                { transform: 'translateY(8%)', clipPath: 'inset(0 0 8% 0)', filter: 'blur(1.5px) brightness(1.5)', offset: 0.65 },
                { transform: 'translateY(0)', clipPath: 'inset(0 0 0 0)', filter: 'blur(0) brightness(1)' }
            ], { duration: 560, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.catch(() => {});
        }
        // firma com uma sacudida
        await esq.el.animate([
            { transform: 'rotate(0deg) scale(1)' }, { transform: 'rotate(-4deg) scale(1.04,.96)' },
            { transform: 'rotate(3deg) scale(.98,1.02)' }, { transform: 'rotate(0deg) scale(1)' }
        ], { duration: 260 }).finished.catch(() => {});
        await circulo;
        if (brilho) brilho.cancel();
    }

    // Ajusta a fila ao número informado pelo servidor; com animar, os novos sobem do chão.
    async function invocar(total, animar = true) {
        const m = medidas();
        if (!m) return;
        let q;
        try { q = await quadros(); } catch (e) { return; }
        const alvo = Math.max(0, Math.min(MAX, Number.isFinite(total) && total !== null ? total : esqueletos.length + 1));
        const novos = [];
        while (esqueletos.length < alvo) novos.push(criarEsqueleto(q, m));
        if (!animar || reduz() || !novos.length) return;
        // escondidos até a vez de cada um sair da terra
        novos.forEach(e => { e.opacidade = e.el.style.opacity; e.el.style.opacity = '0'; });
        const encerrar = iniciarConjuracao();
        try {
            for (const e of novos) await animarSubida(e);
        } finally {
            await encerrar();
        }
    }

    function mostrarNumero(valor, qtd) {
        const a = arena(), alvo = mob();
        if (!a || !alvo) return;
        const n = document.createElement('div');
        n.className = 'legiao-numero';
        n.innerHTML = `<small>LEGIÃO ×${qtd}</small>-${valor}`;
        const x = alvo.offsetLeft + alvo.offsetWidth / 2;
        const y = alvo.offsetTop - alvo.offsetHeight * 0.02;
        n.style.left = x + 'px'; n.style.top = y + 'px';
        n.style.transform = 'translate(-50%,-50%)';
        a.appendChild(n);
        if (reduz()) { setTimeout(() => n.remove(), 1100); return; }
        n.animate([
            { opacity: 0, transform: 'translate(-50%,-30%) scale(.6)' },
            { opacity: 1, transform: 'translate(-50%,-60%) scale(1.15)', offset: 0.2 },
            { opacity: 1, transform: 'translate(-50%,-80%) scale(1)', offset: 0.7 },
            { opacity: 0, transform: 'translate(-50%,-110%) scale(1)' }
        ], { duration: 1150, easing: 'ease-out' }).finished.then(() => n.remove(), () => n.remove());
    }

    function corteNoMob(i) {
        const a = arena(), alvo = mob();
        if (!a || !alvo) return;
        const c = document.createElement('div');
        c.className = 'legiao-corte';
        const larg = alvo.offsetWidth * 0.7;
        const x = alvo.offsetLeft + alvo.offsetWidth / 2 + (i % 3 - 1) * alvo.offsetWidth * 0.08;
        const y = alvo.offsetTop + alvo.offsetHeight * (0.35 + (i % 4) * 0.09);
        const ang = (i % 2 ? 1 : -1) * (25 + (i * 13) % 25);
        Object.assign(c.style, { width: larg + 'px', left: (x - larg / 2) + 'px', top: y + 'px', transform: `rotate(${ang}deg)` });
        a.appendChild(c);
        c.animate([
            { opacity: 0, transform: `rotate(${ang}deg) scaleX(.1)` },
            { opacity: 1, transform: `rotate(${ang}deg) scaleX(1)`, offset: 0.35 },
            { opacity: 0, transform: `rotate(${ang}deg) scaleX(1.1)` }
        ], { duration: 360, easing: 'ease-out' }).finished.then(() => c.remove(), () => c.remove());
    }

    // Os esqueletos avançam em sequência; o dano total sai como um número só, em roxo.
    async function atacar(total, dano) {
        await invocar(total, false);
        if (!esqueletos.length) { if (dano > 0) mostrarNumero(dano, total || 1); return; }
        if (reduz()) { mostrarNumero(dano, esqueletos.length); return; }
        const alvo = mob();
        const destinoX = alvo ? alvo.offsetLeft + alvo.offsetWidth * 0.3 : (medidas()?.largArena || 400) * 0.7;
        const golpes = esqueletos.map((e, i) => esperar(i * 110).then(async () => {
            const dx = (destinoX - e.cx) * 0.55;
            const ida = e.el.animate([
                { transform: 'translate(0,0)' },
                { transform: `translate(${dx}px,-6%)`, offset: 0.45 },
                { transform: 'translate(0,0)' }
            ], { duration: 420, easing: 'cubic-bezier(.3,.9,.4,1)' });
            await esperar(190);
            corteNoMob(i);
            if (alvo) alvo.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(4px,0)' }, { transform: 'translate(0,0)' }], { duration: 120 });
            await ida.finished.catch(() => {});
        }));
        await Promise.all(golpes);
        mostrarNumero(dano, esqueletos.length);
        if (window.AudioManager) { try { window.AudioManager.tocarSFX('som_espada'); } catch (e) {} }
    }

    // Estouro de um esqueleto: clarão roxo e lascas de osso.
    function estouro(cx, cy, tam) {
        const a = arena();
        if (!a) return;
        const b = document.createElement('div');
        b.className = 'legiao-estouro';
        Object.assign(b.style, { width: tam + 'px', height: tam + 'px', left: (cx - tam / 2) + 'px', top: (cy - tam / 2) + 'px' });
        a.appendChild(b);
        b.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 420, easing: 'ease-out' })
            .finished.then(() => b.remove(), () => b.remove());
        for (let k = 0; k < 10; k++) {
            const l = document.createElement('div');
            l.className = 'legiao-lasca';
            l.style.left = cx + 'px'; l.style.top = cy + 'px';
            a.appendChild(l);
            const ang = (k / 10) * Math.PI * 2 + Math.random() * 0.4;
            const dist = tam * (0.6 + Math.random() * 0.5);
            l.animate([
                { transform: `rotate(${ang}rad) translate(0,0)`, opacity: 1 },
                { transform: `rotate(${ang}rad) translate(${dist}px,0)`, opacity: 0 }
            ], { duration: 520 + Math.random() * 200, easing: 'cubic-bezier(.2,.8,.4,1)' })
                .finished.then(() => l.remove(), () => l.remove());
        }
    }

    function rotulo(texto, x, y, cor) {
        const a = arena();
        if (!a) return;
        const r = document.createElement('div');
        r.className = 'legiao-rotulo';
        r.textContent = texto;
        if (cor) r.style.color = cor;
        r.style.left = x + 'px'; r.style.top = y + 'px';
        a.appendChild(r);
        if (reduz()) { setTimeout(() => r.remove(), 1000); return; }
        r.animate([
            { opacity: 0, transform: 'translate(-50%,-20%) scale(.7)' },
            { opacity: 1, transform: 'translate(-50%,-60%) scale(1.1)', offset: 0.25 },
            { opacity: 0, transform: 'translate(-50%,-120%) scale(1)' }
        ], { duration: 1100, easing: 'ease-out' }).finished.then(() => r.remove(), () => r.remove());
    }

    // Explosão de Cadáver: os últimos esqueletos da fila incham e estouram.
    async function detonar(restantes, detonados) {
        const resto = Math.max(0, Number(restantes) || 0);
        const qtd = Math.max(0, Number(detonados) || 0);
        await invocar(Math.min(MAX, resto + qtd), false);
        const lista = esqueletos.splice(resto);
        if (!lista.length) return;
        if (reduz()) { lista.forEach(e => e.el.remove()); return; }
        await Promise.all(lista.map((e, i) => esperar(i * 110).then(async () => {
            await e.el.animate([
                { transform: 'scale(1)', filter: 'brightness(1)' },
                { transform: 'scale(1.2,1.12)', filter: 'brightness(2.4) saturate(2) drop-shadow(0 0 12px #a855f7)' }
            ], { duration: 240, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
            estouro(e.cx, e.pes - e.alt * 0.45, e.larg * 1.4);
            e.el.remove();
        })));
        const alvo = mob();
        if (alvo) {
            alvo.animate([
                { filter: 'brightness(1)' }, { filter: 'brightness(1.8) saturate(1.6) drop-shadow(0 0 14px #a855f7)' }, { filter: 'brightness(1)' }
            ], { duration: 420 });
        }
        await esperar(200);
    }

    // Maldição e Armadura de Ossos.
    async function efeito(tipo, dados) {
        dados = dados || {};
        const h = heroi(), alvo = mob(), a = arena();
        if (!a) return;
        if (tipo === 'sem_ecto' && h) {
            // A habilidade não ergueu nada: aviso bem à vista sobre o herói.
            const x = h.offsetLeft + h.offsetWidth / 2;
            rotulo('👻 Sem Ectoplasma', x, h.offsetTop + h.offsetHeight * 0.05, '#fca5a5');
            if (reduz()) return;
            await h.animate([
                { filter: 'none' },
                { filter: 'grayscale(.8) brightness(.75)', offset: 0.35 },
                { filter: 'none' }
            ], { duration: 900 }).finished.catch(() => {});
            return;
        }
        if (tipo === 'maldicao' && alvo) {
            const x = alvo.offsetLeft + alvo.offsetWidth / 2, y = alvo.offsetTop + alvo.offsetHeight * 0.55;
            rotulo('☠ DEF ↓', x, alvo.offsetTop + alvo.offsetHeight * 0.1, '#c084fc');
            if (reduz()) return;
            const tam = alvo.offsetWidth * 1.1;
            const m = document.createElement('div');
            m.className = 'legiao-miasma';
            Object.assign(m.style, { width: tam + 'px', height: tam + 'px', left: (x - tam / 2) + 'px', top: (y - tam / 2) + 'px' });
            a.appendChild(m);
            m.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.4 }, { transform: 'scale(1.25)', opacity: 0 }],
                { duration: 1000, easing: 'ease-out' }).finished.then(() => m.remove(), () => m.remove());
            await alvo.animate([
                { filter: 'none' },
                { filter: 'hue-rotate(-50deg) saturate(1.5) brightness(.65) drop-shadow(0 0 10px #7e22ce)', offset: 0.4 },
                { filter: 'none' }
            ], { duration: 1000 }).finished.catch(() => {});
            return;
        }
        if (tipo === 'praga' && alvo) {
            if (reduz()) return;
            const x = alvo.offsetLeft + alvo.offsetWidth / 2, y = alvo.offsetTop + alvo.offsetHeight * 0.6;
            const tam = alvo.offsetWidth * 0.9;
            const m = document.createElement('div');
            m.className = 'legiao-miasma legiao-miasma-praga';
            Object.assign(m.style, { width: tam + 'px', height: tam + 'px', left: (x - tam / 2) + 'px', top: (y - tam / 2) + 'px' });
            a.appendChild(m);
            await m.animate([{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.4 }, { transform: 'scale(1.2)', opacity: 0 }],
                { duration: 700, easing: 'ease-out' }).finished.catch(() => {});
            m.remove();
            return;
        }
        if ((tipo === 'vampirico' || tipo === 'filacteria' || tipo === 'colheita') && h) {
            const x = h.offsetLeft + h.offsetWidth / 2;
            const cores = { vampirico: '#f87171', filacteria: '#e9d5ff', colheita: '#93c5fd' };
            const texto = tipo === 'colheita' ? '🌒 MP' : `+${Number(dados.cura) || 0}`;
            rotulo(texto, x, h.offsetTop + h.offsetHeight * 0.05, cores[tipo]);
            if (reduz()) return;
            await h.animate([
                { filter: 'none' },
                { filter: `brightness(1.5) drop-shadow(0 0 14px ${cores[tipo]})`, offset: 0.4 },
                { filter: 'none' }
            ], { duration: tipo === 'filacteria' ? 1200 : 700 }).finished.catch(() => {});
            return;
        }
        if ((tipo === 'armadura' || tipo === 'absorver') && h) {
            const x = h.offsetLeft + h.offsetWidth / 2, y = h.offsetTop + h.offsetHeight * 0.55;
            if (tipo === 'armadura') rotulo(`🦴 ${dados.escudo ? '+' + dados.escudo : 'Escudo'}`, x, h.offsetTop + h.offsetHeight * 0.05, '#f5f0e6');
            else rotulo(`🦴 -${dados.escudo_absorveu || 0}`, x, h.offsetTop + h.offsetHeight * 0.05, '#f5f0e6');
            if (reduz()) return;
            const larg = h.offsetWidth * 0.85, alt = h.offsetHeight * 0.95;
            const anel = document.createElement('div');
            anel.className = 'legiao-ossos';
            Object.assign(anel.style, { width: larg + 'px', height: alt + 'px', left: (x - larg / 2) + 'px', top: (y - alt / 2) + 'px' });
            a.appendChild(anel);
            const dur = tipo === 'armadura' ? 1200 : 600;
            await anel.animate([
                { transform: 'scale(.6) rotate(0deg)', opacity: 0 },
                { transform: 'scale(1) rotate(40deg)', opacity: 1, offset: 0.35 },
                { transform: 'scale(1.08) rotate(90deg)', opacity: 0 }
            ], { duration: dur, easing: 'ease-out' }).finished.catch(() => {});
            anel.remove();
        }
    }

    // Barra de vida de cada esqueleto (a legião é permanente; a vida vem do servidor).
    function pintarVida(e) {
        if (!e || !e.vida) return;
        const f = Math.max(0, Math.min(1, Number(e.fracao)));
        e.vida.firstChild.style.width = Math.round(f * 100) + '%';
        e.vida.classList.toggle('baixa', f <= 0.35);
    }

    function vidas(lista) {
        (Array.isArray(lista) ? lista : []).forEach((v, i) => {
            const e = esqueletos[i];
            if (!e || !v) return;
            e.fracao = Number(v.max) > 0 ? Number(v.hp) / Number(v.max) : 1;
            pintarVida(e);
        });
    }

    // Um esqueleto em pó de osso (o mesmo desmoronar do fim da luta).
    async function desfazer(e, atraso) {
        if (!e) return;
        if (reduz()) { e.el.remove(); return; }
        const c = camada();
        await esperar(atraso || 0);
        for (let k = 0; k < 9; k++) {
            const p = document.createElement('div');
            p.className = 'legiao-po';
            const px = e.cx + (Math.random() - 0.5) * e.larg * 0.8;
            const py = e.pes - e.alt * (0.2 + Math.random() * 0.6);
            p.style.left = px + 'px'; p.style.top = py + 'px';
            c.appendChild(p);
            p.animate([
                { opacity: 1, transform: 'translate(0,0)' },
                { opacity: 0, transform: `translate(${(Math.random() - 0.5) * 24}px, ${e.pes - py + 4}px)` }
            ], { duration: 650 + Math.random() * 250, easing: 'ease-in' }).finished.then(() => p.remove(), () => p.remove());
        }
        await e.el.animate([
            { transform: 'scale(1,1)', opacity: e.el.style.opacity, filter: 'brightness(1)' },
            { transform: 'scale(1.05,.75) translateY(6%)', opacity: 0.6, filter: 'brightness(1.6) grayscale(1)', offset: 0.4 },
            { transform: 'scale(1.2,.08)', opacity: 0, filter: 'brightness(2) grayscale(1)' }
        ], { duration: 620, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
        e.el.remove();
    }

    // Os que ficam andam para os lugares da frente.
    function reorganizar() {
        esqueletos.forEach((e, i) => { e.indice = i; });
        reposicionarTodos();
    }

    // O esqueleto da frente apara o golpe do inimigo.
    async function aparar(dados) {
        dados = dados || {};
        const e = esqueletos[0];
        if (!e) return;
        rotulo(`🦴 -${Number(dados.aparado) || 0}`, e.cx, e.pes - e.alt * 0.95, '#f5f0e6');
        if (dados.caiu) {
            esqueletos.shift();
            await desfazer(e);
            reorganizar();
            return;
        }
        if (Number(dados.max_frente) > 0) e.fracao = Number(dados.hp_frente) / Number(dados.max_frente);
        pintarVida(e);
        if (reduz()) return;
        await e.el.animate([
            { transform: 'translateX(0)', filter: 'brightness(1)' },
            { transform: 'translateX(-6px)', filter: 'brightness(1.8) sepia(.6) hue-rotate(-30deg)', offset: 0.3 },
            { transform: 'translateX(3px)', offset: 0.6 },
            { transform: 'translateX(0)', filter: 'brightness(1)' }
        ], { duration: 360, easing: 'ease-out' }).finished.catch(() => {});
    }

    // Derrota: os últimos da fila se desfazem até sobrar "restantes".
    async function perder(restantes) {
        const resto = Math.max(0, Number(restantes) || 0);
        const lista = esqueletos.splice(resto);
        await Promise.all(lista.map((e, i) => desfazer(e, i * 90)));
    }

    function limpar() {
        if (timerQuadros) { clearInterval(timerQuadros); timerQuadros = null; }
        esqueletos = [];
        const c = document.getElementById('legiao-necromante');
        if (c) { c.innerHTML = ''; c.style.visibility = 'visible'; }
    }

    // Fim da luta: desmoronam em pó de osso.
    async function desmoronar() {
        if (!esqueletos.length) return;
        const lista = esqueletos.slice();
        esqueletos = [];
        if (timerQuadros) { clearInterval(timerQuadros); timerQuadros = null; }
        if (reduz()) { limpar(); return; }
        await Promise.all(lista.map((e, i) => desfazer(e, i * 70)));
    }

    // Troca o palco (null volta para a arena da caçada); a legião antiga some.
    function usarPalco(novo) {
        const chave = novo ? novo.arena : '';
        const atual = palco ? palco.arena : '';
        if (chave !== atual) limpar();
        palco = novo || null;
    }

    // Esconde a legião sem desfazê-la (na raid, quando o palco mostra outro herói).
    function mostrar(visivel) {
        const c = document.getElementById('legiao-necromante');
        if (c) c.style.visibility = visivel ? 'visible' : 'hidden';
    }

    // Uma animação da legião por vez: na raid os registros chegam juntos, e o ataque
    // não pode começar antes de o esqueleto terminar de sair da terra.
    let fila = Promise.resolve();
    const emFila = fn => (...args) => {
        const vez = fila.then(() => fn(...args)).catch(() => {});
        fila = vez;
        return vez;
    };

    window.addEventListener('resize', reposicionarTodos);
    window.LegiaoNecro = { usarPalco, mostrar, invocar: emFila(invocar), atacar: emFila(atacar), desmoronar: emFila(desmoronar), detonar: emFila(detonar), efeito: emFila(efeito), aparar: emFila(aparar), perder: emFila(perder), vidas, limpar, quantidade: () => esqueletos.length, preparar: () => { surgimento().catch(() => null); return quadros().catch(() => null); } };
})();
