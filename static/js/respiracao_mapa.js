// /static/js/respiracao_mapa.js
// Respiração parada no mapa: NPCs e outros jogadores sobem e descem ~2% quando estão parados.
// Só visual. O herói local fica de fora de propósito: ele tem corpo de colisão com as paredes,
// e esticar o sprite mudaria a caixa de colisão (poderia empurrá-lo da parede aos poucos).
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
})();
