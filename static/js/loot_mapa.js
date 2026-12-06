// /static/js/loot_mapa.js
// Itens que caíram na luta aparecem no chão do mapa, onde o monstro estava.
// Ao tocar, o item voa até o herói e mostra "+1 Nome" (o ouro mostra "+N Ouro").
// SÓ VISUAL: o servidor já colocou os itens na mochila na vitória; nada é enviado daqui.
(function () {
    'use strict';

    const DURACAO_MS = 30000;       // some do chão depois de 30 s
    const TAMANHO = 40;              // px na tela
    const drops = [];                // { el, x, y, criado, nome }
    let pendente = null;             // { itens, x, y } aguardando o mapa ficar visível
    let rodando = false;

    const reduzMovimento = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function cena() {
        try { return window.jogoEldora && window.jogoEldora.scene.getScene('MapaScene'); } catch (_) { return null; }
    }

    function mapaVisivel() {
        const hud = document.getElementById('hud-moderno');
        if (!hud || hud.offsetParent === null) return false;
        if (document.body.classList.contains('combate-aberto')) return false;
        const tela = document.getElementById('tela-combate-global');
        return !(tela && tela.style.display && tela.style.display !== 'none');
    }

    function paraTela(c, x, y) {
        const cam = c.cameras && c.cameras.main;
        const canvas = c.game && c.game.canvas;
        if (!cam || !canvas) return null;
        const r = canvas.getBoundingClientRect();
        const escala = r.width / (c.scale.width || r.width);
        return { x: r.left + (x - cam.worldView.x) * cam.zoom * escala, y: r.top + (y - cam.worldView.y) * cam.zoom * escala };
    }

    function infoItem(id) {
        const inv = (window.perfilDadosGlobais && window.perfilDadosGlobais.inventario) || [];
        const achado = Array.isArray(inv) ? inv.find(i => [i.base_id, i.item_id, i.id].map(String).includes(String(id))) : null;
        const nome = (achado && (achado.nome || achado.display_name || achado.name)) ||
            String(id).replace(/^work_/, '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
        const raridade = String((achado && (achado.raridade || achado.rarity)) || 'comum').toLowerCase()
            .normalize('NFD').replace(/[̀-ͯ]/g, '');
        const cores = { comum: '#cbd5e1', incomum: '#22c55e', raro: '#3b82f6', epico: '#a855f7', lendario: '#eab308', mitico: '#06b6d4' };
        return { nome, cor: cores[raridade] || '#f0d796', item: achado || { base_id: id, item_id: id } };
    }

    function camada() {
        let c = document.getElementById('loot-mapa');
        if (c) return c;
        const estilo = document.createElement('style');
        estilo.textContent = `
#loot-mapa{position:fixed;inset:0;z-index:9000;pointer-events:none;overflow:hidden}
.loot-mapa-item{position:absolute;width:${TAMANHO}px;height:${TAMANHO}px;margin:-${TAMANHO / 2}px 0 0 -${TAMANHO / 2}px;pointer-events:auto;cursor:pointer;
 border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--cor) 45%,transparent) 0,transparent 70%);
 display:flex;align-items:center;justify-content:center;transition:opacity .4s}
.loot-mapa-item img{width:78%;height:78%;object-fit:contain;filter:drop-shadow(0 3px 3px rgba(0,0,0,.75)) drop-shadow(0 0 6px var(--cor));pointer-events:none}
.loot-mapa-item span{font-size:22px;pointer-events:none}
.loot-moedas{position:relative;width:70%;height:62%;pointer-events:none;filter:drop-shadow(0 3px 3px rgba(0,0,0,.75)) drop-shadow(0 0 6px #facc15)}
.loot-moedas i{position:absolute;width:58%;height:44%;border-radius:50%;border:1.5px solid #8a5a12;
 background:radial-gradient(ellipse at 35% 30%,#fff4b8 0,#facc15 38%,#d49a12 70%,#a66d0a 100%)}
.loot-moedas i:nth-child(1){left:0;bottom:0}.loot-moedas i:nth-child(2){right:0;bottom:4%}.loot-moedas i:nth-child(3){left:21%;bottom:34%}
.loot-mapa-item.caindo{animation:loot-cair .55s cubic-bezier(.3,1.6,.5,1) both}
.loot-mapa-item.parado{animation:loot-flutuar 1.6s ease-in-out infinite}
@keyframes loot-cair{0%{transform:translateY(-34px) scale(.4);opacity:0}60%{opacity:1}100%{transform:translateY(0) scale(1)}}
@keyframes loot-flutuar{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.loot-mapa-texto{position:fixed;z-index:9001;pointer-events:none;color:#f6ead0;font:800 14px/1 'Segoe UI',Arial,sans-serif;
 text-shadow:0 1px 2px #000,0 0 4px #000;white-space:nowrap;transform:translate(-50%,-50%)}
@media (prefers-reduced-motion:reduce){.loot-mapa-item.caindo,.loot-mapa-item.parado{animation:none}}`;
        document.head.appendChild(estilo);
        c = document.createElement('div');
        c.id = 'loot-mapa';
        document.body.appendChild(c);
        return c;
    }

    function mostrarTexto(x, y, texto, cor) {
        const t = document.createElement('div');
        t.className = 'loot-mapa-texto';
        t.textContent = texto;
        t.style.left = x + 'px';
        t.style.top = y + 'px';
        t.style.color = cor;
        document.body.appendChild(t);
        const anim = t.animate([
            { opacity: 0, transform: 'translate(-50%,-30%)' },
            { opacity: 1, transform: 'translate(-50%,-90%)', offset: .25 },
            { opacity: 0, transform: 'translate(-50%,-190%)' }
        ], { duration: reduzMovimento() ? 700 : 1100, easing: 'ease-out' });
        anim.onfinish = () => t.remove();
    }

    function coletar(drop) {
        const c = cena();
        const idx = drops.indexOf(drop);
        if (idx < 0) return;
        drops.splice(idx, 1);
        window.AudioManager?.tocarSFX(/ Ouro$/.test(drop.texto || '') ? 'som_moeda' : 'som_coleta');
        const el = drop.el;
        el.style.pointerEvents = 'none';
        const origem = el.getBoundingClientRect();
        const destino = c && c.player ? paraTela(c, c.player.x, c.player.y - 20) : null;
        const fim = () => {
            el.remove();
            if (destino) mostrarTexto(destino.x, destino.y - 24, drop.texto, drop.cor);
        };
        if (!destino || reduzMovimento()) { fim(); return; }
        const dx = destino.x - (origem.left + origem.width / 2);
        const dy = destino.y - (origem.top + origem.height / 2);
        el.classList.remove('caindo', 'parado');
        const anim = el.animate([
            { transform: 'translate(0,0) scale(1)', opacity: 1 },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 40}px) scale(1.15)`, opacity: 1, offset: .5 },
            { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: .2 }
        ], { duration: 420, easing: 'ease-in' });
        drop.voando = true;
        anim.onfinish = fim;
    }

    function criarDrops(itens, x, y, ouro) {
        const c = camada();
        const total = itens.length + (ouro > 0 ? 1 : 0);
        itens.forEach((id, i) => {
            const info = infoItem(id);
            const el = document.createElement('div');
            el.className = 'loot-mapa-item caindo';
            el.style.setProperty('--cor', info.cor);
            el.title = info.nome;
            el.setAttribute('role', 'button');
            el.setAttribute('aria-label', `Coletar ${info.nome}`);
            const img = document.createElement('img');
            img.alt = '';
            img.hidden = true;
            const reserva = document.createElement('span');
            reserva.textContent = '📦';
            img.addEventListener('load', () => { img.hidden = false; reserva.remove(); });
            el.append(img, reserva);
            if (typeof window.aplicarImagemPerfilEldora === 'function') window.aplicarImagemPerfilEldora(img, info.item);
            // Espalha os itens em volta do ponto onde o monstro estava.
            const ang = (i / Math.max(1, total)) * Math.PI * 2 + 0.6;
            const raio = total > 1 ? 26 : 0;
            const drop = { el, x: x + Math.cos(ang) * raio, y: y + Math.sin(ang) * raio * 0.6, criado: performance.now(), texto: `+1 ${info.nome}`, cor: info.cor };
            el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); coletar(drop); });
            el.addEventListener('animationend', () => { el.classList.remove('caindo'); el.classList.add('parado'); }, { once: true });
            c.appendChild(el);
            drops.push(drop);
        });
        if (ouro > 0) {
            // Pilha de moedas desenhada em CSS (o jogo não tem ícone de moeda).
            const el = document.createElement('div');
            el.className = 'loot-mapa-item caindo';
            el.style.setProperty('--cor', '#facc15');
            el.title = `${ouro} Ouro`;
            el.setAttribute('role', 'button');
            el.setAttribute('aria-label', `Coletar ${ouro} de ouro`);
            el.innerHTML = '<div class="loot-moedas"><i></i><i></i><i></i></div>';
            const ang = (itens.length / Math.max(1, total)) * Math.PI * 2 + 0.6;
            const raio = total > 1 ? 26 : 0;
            const drop = { el, x: x + Math.cos(ang) * raio, y: y + Math.sin(ang) * raio * 0.6, criado: performance.now(), texto: `+${Number(ouro).toLocaleString('pt-BR')} Ouro`, cor: '#facc15' };
            el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); coletar(drop); });
            el.addEventListener('animationend', () => { el.classList.remove('caindo'); el.classList.add('parado'); }, { once: true });
            c.appendChild(el);
            drops.push(drop);
        }
        iniciarLaco();
    }

    function iniciarLaco() {
        if (rodando) return;
        rodando = true;
        const passo = () => {
            const c = cena();
            const visivel = mapaVisivel();
            const agora = performance.now();
            for (let i = drops.length - 1; i >= 0; i--) {
                const d = drops[i];
                if (d.voando) continue;
                if (agora - d.criado > DURACAO_MS) {
                    drops.splice(i, 1);
                    d.el.style.opacity = '0';
                    setTimeout(() => d.el.remove(), 450);
                    continue;
                }
                const p = c && visivel ? paraTela(c, d.x, d.y) : null;
                if (!p) { d.el.style.display = 'none'; continue; }
                d.el.style.display = '';
                d.el.style.left = p.x + 'px';
                d.el.style.top = p.y + 'px';
            }
            if (drops.length) requestAnimationFrame(passo);
            else rodando = false;
        };
        requestAnimationFrame(passo);
    }

    // Chamado pelo combate ao voltar para o mapa (antes do monstro ser removido).
    function soltarDaVitoria(itens, spawnId, ouroGanho) {
        const lista = (Array.isArray(itens) ? itens : []).map(it => typeof it === 'string' ? it : (it && (it.item_id || it.base_id || it.id))).filter(Boolean).slice(0, 8);
        const ouro = Math.max(0, Math.floor(Number(ouroGanho) || 0));
        if (!lista.length && !ouro) return;
        const c = cena();
        let x = null, y = null;
        try {
            const mob = c && c.motorCacada && c.motorCacada.mobsNoMapa && c.motorCacada.mobsNoMapa.getChildren()
                .find(m => String(m.spawn_id) === String(spawnId));
            if (mob) { x = mob.x; y = mob.y; }
        } catch (_) {}
        if (x === null && c && c.player) { x = c.player.x + 36; y = c.player.y + 10; }
        if (x === null) return;
        pendente = { itens: lista, x, y, ouro };
        // Espera o mapa aparecer de novo (fim da transição do combate).
        const tentar = (n) => {
            if (!pendente) return;
            if (mapaVisivel()) { const p = pendente; pendente = null; criarDrops(p.itens, p.x, p.y, p.ouro); return; }
            if (n < 40) setTimeout(() => tentar(n + 1), 150);
        };
        tentar(0);
    }

    window.EldoraLootMapa = { soltarDaVitoria };
})();
