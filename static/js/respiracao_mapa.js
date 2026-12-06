// /static/js/respiracao_mapa.js
// Respiração parada no mapa: NPCs e outros jogadores sobem e descem ~2% quando estão parados.
// Só visual. O herói local respira por outro caminho (ver ligarHeroi): ele tem corpo de colisão
// com as paredes, e esticar o sprite durante a física mudaria a caixa de colisão.
// Outros jogadores não têm física e os NPCs não têm colisor registrado, então é seguro neles.
(function () {
    'use strict';

    const AMPLITUDE = 0.022;   // 2,2% de altura
    const PERIODO_MS = 2600;   // um ciclo de respiração
    const INTERVALO_MS = 50;

    const reduzMovimento = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function cena() {
        try { return window.jogoEldora && window.jogoEldora.scene.getScene('MapaScene'); } catch (_) { return null; }
    }

    function alvos(c) {
        const lista = [];
        try {
            if (c.outrosJogadores && typeof c.outrosJogadores.getChildren === 'function') lista.push(...c.outrosJogadores.getChildren());
            const npcs = c.motorNPC && c.motorNPC.npcs;
            if (npcs) for (const k in npcs) if (npcs[k]) lista.push(npcs[k]);
        } catch (_) {}
        return lista;
    }

    function andando(s) {
        const chave = s.anims && s.anims.isPlaying && s.anims.currentAnim ? String(s.anims.currentAnim.key || '') : '';
        if (/^(up|down|left|right)_/.test(chave)) return true;
        const tw = s.movimentoTween;
        return !!(tw && typeof tw.isPlaying === 'function' && tw.isPlaying());
    }

    function passo() {
        const c = cena();
        if (!c || !c.sys || typeof c.sys.isActive !== 'function' || !c.sys.isActive()) return;
        const parar = reduzMovimento();
        const t = performance.now();
        for (const s of alvos(c)) {
            if (!s || !s.active || typeof s.scaleX !== 'number' || !s.scaleX || s === c.player) continue;
            if (!s.__respira) s.__respira = { razao: s.scaleY / s.scaleX, fase: Math.random() * Math.PI * 2 };
            const r = s.__respira;
            const fator = (parar || andando(s)) ? 1 : 1 + AMPLITUDE * Math.sin((t / PERIODO_MS) * Math.PI * 2 + r.fase);
            // Segue a escala X atual: se a skin mudar (setDisplaySize), a respiração acompanha.
            const alvo = s.scaleX * r.razao * fator;
            if (Math.abs(s.scaleY - alvo) > 1e-4) s.scaleY = alvo;
        }
    }

    setInterval(passo, INTERVALO_MS);

    // ==========================================
    // 🫁 RESPIRAÇÃO DO HERÓI SEM TOCAR NA COLISÃO
    // A escala só muda entre o "prerender" e o "render" da cena: a física roda antes,
    // então o corpo de colisão nunca vê a mudança e o herói não é empurrado da parede.
    // Os pés ficam no lugar (compensa o y enquanto desenha).
    // ==========================================
    function ligarHeroi(c) {
        if (!c || c.__respiraHeroi) return;
        c.__respiraHeroi = true;
        const fase = Math.random() * Math.PI * 2;
        let salvo = null;
        const antes = () => {
            const p = c.player;
            salvo = null;
            if (!p || !p.active || !p.visible || reduzMovimento() || c.isMoving || andando(p)) return;
            const fator = 1 + AMPLITUDE * Math.sin((performance.now() / PERIODO_MS) * Math.PI * 2 + fase);
            salvo = { p, sy: p.scaleY, y: p.y };
            const novoSy = p.scaleY * fator;
            const altura = p.height || 0;
            p.scaleY = novoSy;
            p.y = salvo.y - (novoSy - salvo.sy) * altura * (1 - (p.originY ?? 0.5));
        };
        const depois = () => {
            if (!salvo) return;
            const { p, sy, y } = salvo;
            if (p.active) { p.scaleY = sy; p.y = y; }
            salvo = null;
        };
        c.events.on('prerender', antes);
        c.events.on('render', depois);
        c.events.once('shutdown', () => {
            depois();
            c.events.off('prerender', antes);
            c.events.off('render', depois);
            c.__respiraHeroi = false;
        });
    }

    setInterval(() => {
        const c = cena();
        if (c && c.sys && typeof c.sys.isActive === 'function' && c.sys.isActive() && c.player) ligarHeroi(c);
    }, 1000);
})();
