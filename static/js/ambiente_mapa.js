// /static/js/ambiente_mapa.js
// Vida no cenário (só visual): partículas leves por tipo de mapa, poeirinha nos pés do herói
// quando ele anda e uma faixa com o nome da região ao entrar no mapa.
// Barato de propósito: poucas partículas, criadas na cena atual e destruídas junto com ela.
// O Phaser já pausa tudo quando a aba fica escondida.
(function () {
    'use strict';

    const reduzMovimento = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const NOMES = {
        capital_eldora: 'Capital de Eldora', reino_eldora: 'Reino de Eldora', pradaria_inicial: 'Pradaria Inicial',
        floresta_sombria: 'Floresta Sombria', campos_linho: 'Campos de Linho', pedreira_granito: 'Pedreira de Granito',
        pico_grifo: 'Pico do Grifo', mina_ferro: 'Mina de Ferro', mina_ferro_2: 'Mina de Ferro: Galerias Fundas',
        mina_ferro_3: 'Mina de Ferro: Coração da Mina', forja_abandonada: 'Forja Abandonada',
        pantano_maldito: 'Pântano Maldito', picos_gelados: 'Picos Gelados', deserto_ancestral: 'Deserto Ancestral',
        dungeon_01: 'Catacumbas'
    };

    // Tipo de clima por região. Ausente = poeirinha dourada bem discreta.
    const CLIMA = {
        floresta_sombria: ['folhas', 'vagalumes'],
        pradaria_inicial: ['petalas'],
        campos_linho: ['petalas'],
        pedreira_granito: ['poeira'],
        mina_ferro: ['poeira'],
        mina_ferro_2: ['poeira'],
        mina_ferro_3: ['poeira'],
        deserto_ancestral: ['poeira'],
        forja_abandonada: ['brasas'],
        pantano_maldito: ['vagalumes'],
        picos_gelados: ['neve'],
        pico_grifo: ['neve'],
        dungeon_01: ['vagalumes'],
        capital_eldora: ['brilho']
    };

    function cena() {
        try { return window.jogoEldora && window.jogoEldora.scene.getScene('MapaScene'); } catch (_) { return null; }
    }

    function texturas(c) {
        const t = c.textures;
        const g = () => c.make.graphics({ x: 0, y: 0, add: false });
        if (!t.exists('amb_folha')) { const x = g(); x.fillStyle(0xffffff, 1); x.fillEllipse(8, 4, 16, 7); x.generateTexture('amb_folha', 16, 8); x.destroy(); }
        if (!t.exists('amb_ponto')) {
            const x = g();
            for (let r = 6; r >= 1; r--) { x.fillStyle(0xffffff, 0.18 + (6 - r) * 0.14); x.fillCircle(6, 6, r); }
            x.generateTexture('amb_ponto', 12, 12); x.destroy();
        }
        if (!t.exists('amb_poeira')) { const x = g(); x.fillStyle(0xffffff, 1); x.fillCircle(4, 4, 4); x.generateTexture('amb_poeira', 8, 8); x.destroy(); }
    }

    function criarClima(c, tipo, zona) {
        const base = { emitZone: { type: 'random', source: zona }, frequency: 600, quantity: 1, maxAliveParticles: 22 };
        let cfg;
        switch (tipo) {
            case 'folhas':
                cfg = { tex: 'amb_folha', speedX: { min: -18, max: 12 }, speedY: { min: 22, max: 40 }, rotate: { min: 0, max: 360 },
                    scale: { min: 0.8, max: 1.3 }, alpha: { start: 0.95, end: 0.1 }, lifespan: 7000, tint: [0x65a30d, 0xb45309, 0xd97706, 0x4d7c0f], frequency: 480 };
                break;
            case 'petalas':
                cfg = { tex: 'amb_folha', speedX: { min: 8, max: 26 }, speedY: { min: 14, max: 28 }, rotate: { min: 0, max: 360 },
                    scale: { min: 0.6, max: 1.0 }, alpha: { start: 0.95, end: 0.1 }, lifespan: 7500, tint: [0xfef9c3, 0xfbcfe8, 0xbef264, 0xffffff], frequency: 600 };
                break;
            case 'vagalumes':
                cfg = { tex: 'amb_ponto', speedX: { min: -8, max: 8 }, speedY: { min: -10, max: 6 }, scale: { start: 0.5, end: 0.9 },
                    alpha: { start: 0, end: 1, ease: 'Sine.easeInOut', yoyo: true }, lifespan: 4200, tint: [0xd9f99d, 0xfde68a], blendMode: 'ADD', frequency: 500, maxAliveParticles: 18 };
                break;
            case 'poeira':
                cfg = { tex: 'amb_ponto', speedX: { min: 6, max: 20 }, speedY: { min: -6, max: 6 }, scale: { start: 0.5, end: 0.9 },
                    alpha: { start: 0.45, end: 0 }, lifespan: 6000, tint: [0xd6c7a8, 0xbfb3a0], frequency: 500 };
                break;
            case 'brasas':
                cfg = { tex: 'amb_ponto', speedX: { min: -6, max: 6 }, speedY: { min: -30, max: -14 }, scale: { start: 0.3, end: 0.05 },
                    alpha: { start: 0.9, end: 0 }, lifespan: 4000, tint: [0xf97316, 0xfacc15], blendMode: 'ADD', frequency: 450 };
                break;
            case 'neve':
                cfg = { tex: 'amb_ponto', speedX: { min: -10, max: 10 }, speedY: { min: 20, max: 40 }, scale: { min: 0.2, max: 0.45 },
                    alpha: { start: 0.9, end: 0.2 }, lifespan: 8000, frequency: 160, maxAliveParticles: 45 };
                break;
            default: // brilho
                cfg = { tex: 'amb_ponto', speedX: { min: -5, max: 5 }, speedY: { min: -12, max: -4 }, scale: { start: 0.35, end: 0.6 },
                    alpha: { start: 0, end: 0.6, ease: 'Sine.easeInOut', yoyo: true }, lifespan: 5000, tint: [0xfde68a], blendMode: 'ADD', frequency: 1100, maxAliveParticles: 10 };
        }
        const tex = cfg.tex; delete cfg.tex;
        const emissor = c.add.particles(0, 0, tex, Object.assign({}, base, cfg));
        emissor.setDepth(5000);
        return emissor;
    }

    function faixaRegiao(c, regiao) {
        const nome = NOMES[regiao] || String(regiao || '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        if (!nome) return;
        // Faixa de níveis a partir dos monstros que o servidor já mandou para este mapa.
        let min = Infinity, max = -Infinity;
        try {
            const grupo = c.motorCacada && c.motorCacada.mobsNoMapa;
            const lista = grupo && grupo.getChildren ? grupo.getChildren() : [];
            for (const s of lista) {
                const d = s && s.mobData || {};
                const a = parseInt(d.min_level ?? d.level, 10), b = parseInt(d.max_level ?? d.level, 10);
                if (Number.isFinite(a)) min = Math.min(min, a);
                if (Number.isFinite(b)) max = Math.max(max, b);
            }
        } catch (_) {}
        const niveis = Number.isFinite(min) ? (min === max ? `Nv ${min}` : `Nv ${min}–${max}`) : '';

        document.querySelectorAll('.eldora-faixa-regiao').forEach(e => e.remove());
        const f = document.createElement('div');
        f.className = 'eldora-faixa-regiao';
        f.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 70px);z-index:9995;pointer-events:none;' +
            'margin-left:-150px;width:300px;text-align:center;padding:8px 10px 9px;border-radius:12px;' +
            'background:linear-gradient(90deg,rgba(7,12,24,0),rgba(7,12,24,.86) 18%,rgba(7,12,24,.86) 82%,rgba(7,12,24,0));' +
            'border-top:1px solid rgba(240,215,150,.55);border-bottom:1px solid rgba(240,215,150,.55);opacity:0;';
        const t = document.createElement('div');
        t.textContent = nome;
        t.style.cssText = "font:700 20px/1.2 Cinzel,Georgia,serif;color:#f6e3a8;letter-spacing:1.5px;text-shadow:0 2px 4px #000,0 0 10px rgba(240,200,120,.45);";
        f.appendChild(t);
        if (niveis) {
            const n = document.createElement('div');
            n.textContent = niveis;
            n.style.cssText = "font:600 11px/1.3 'Segoe UI',Arial,sans-serif;color:#cbd5e1;letter-spacing:2px;margin-top:2px;";
            f.appendChild(n);
        }
        document.body.appendChild(f);
        const parado = reduzMovimento();
        const anim = f.animate(parado ? [
            { opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }
        ] : [
            { opacity: 0, transform: 'translateY(-24px)' },
            { opacity: 1, transform: 'translateY(0)', offset: 0.12 },
            { opacity: 1, transform: 'translateY(0)', offset: 0.85 },
            { opacity: 0, transform: 'translateY(-10px)' }
        ], { duration: 3200, easing: 'ease-out', fill: 'forwards' });
        anim.onfinish = () => f.remove();
        setTimeout(() => f.remove(), 4000);
    }


    // ==========================================
    // 🌗 DIA E NOITE PELO HORÁRIO DO CELULAR
    // Um véu de cor bem leve sobre o mundo (profundidade 940), abaixo dos painéis
    // fixos do Phaser (950+) e dos vaga-lumes; o HUD em HTML fica de fora.
    // Não roda em lugares fechados (Catacumbas, Mina).
    // ==========================================
    const SEM_CEU = { dungeon_01: true, mina_ferro: true, mina_ferro_2: true, mina_ferro_3: true };
    // [hora, cor, opacidade]
    const CEU = [
        [0, 0x071652, 0.42], [4.5, 0x071652, 0.40], [6, 0xff8a6a, 0.14], [7.5, 0xffd08a, 0.06],
        [9, 0xffffff, 0], [16, 0xffffff, 0], [17.2, 0xff9a1f, 0.15], [18.5, 0xff6a2a, 0.20],
        [19.6, 0x3d2580, 0.30], [21, 0x071652, 0.40], [24, 0x071652, 0.42]
    ];

    function misturar(a, b, t) {
        const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
        const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
        const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
        return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
    }

    function corDoCeu(data) {
        const h = data.getHours() + data.getMinutes() / 60;
        for (let i = 0; i < CEU.length - 1; i++) {
            const [h1, c1, a1] = CEU[i], [h2, c2, a2] = CEU[i + 1];
            if (h >= h1 && h <= h2) {
                const t = h2 === h1 ? 0 : (h - h1) / (h2 - h1);
                // na virada do branco para colorido, usa a cor do lado colorido
                const cor = a1 === 0 ? c2 : a2 === 0 ? c1 : misturar(c1, c2, t);
                return { cor, alfa: a1 + (a2 - a1) * t, noite: h >= 20.5 || h < 5.2 };
            }
        }
        return { cor: 0xffffff, alfa: 0, noite: false };
    }

    function cicloDia(c, zona) {
        if (SEM_CEU[c.regiaoAtual]) return null;
        const veu = c.add.rectangle(0, 0, 10, 10, 0x000000, 0).setOrigin(0, 0).setDepth(940);
        let vagalumes = null;
        const aplicar = () => {
            const ceu = corDoCeu(new Date());
            veu.setFillStyle(ceu.cor, ceu.alfa);
            const temVagalume = (CLIMA[c.regiaoAtual] || []).includes('vagalumes');
            if (ceu.noite && !temVagalume && !vagalumes && !reduzMovimento()) vagalumes = criarClima(c, 'vagalumes', zona);
            if (!ceu.noite && vagalumes) { vagalumes.destroy(); vagalumes = null; }
        };
        aplicar();
        const relogio = c.time.addEvent({ delay: 60000, loop: true, callback: aplicar });
        return {
            seguir(v) { veu.setPosition(v.x - 4, v.y - 4); veu.setSize(v.width + 8, v.height + 8); },
            destruir() { relogio.remove(); veu.destroy(); if (vagalumes) vagalumes.destroy(); }
        };
    }

    let estado = { cena: null, regiao: null };

    function preparar(c) {
        estado = { cena: c, regiao: c.regiaoAtual };
        c.events.once('shutdown', () => { c.__ambienteMapa = false; });
        texturas(c);
        const reduz = reduzMovimento();

        const cam = c.cameras.main;
        const zona = new Phaser.Geom.Rectangle(0, 0, 10, 10);
        const ajustarZona = () => {
            const v = cam.worldView;
            zona.setTo(v.x - 20, v.y - 30, v.width + 40, v.height + 30);
        };
        ajustarZona();

        // Céu do dia/noite: roda mesmo com movimento reduzido (é só uma cor parada).
        const ceu = cicloDia(c, zona);
        if (ceu) {
            const seguirCeu = () => ceu.seguir(cam.worldView);
            seguirCeu();
            c.events.on('update', seguirCeu);
            c.events.once('shutdown', () => { c.events.off('update', seguirCeu); ceu.destruir(); });
        }

        if (!reduz) {
            const emissores = (CLIMA[c.regiaoAtual] || ['brilho']).map(tipo => criarClima(c, tipo, zona));

            // Poeirinha nos pés do herói enquanto anda.
            const poeira = c.add.particles(0, 0, 'amb_poeira', {
                emitting: false, speedX: { min: -14, max: 14 }, speedY: { min: -12, max: -2 },
                scale: { start: 0.55, end: 0.1 }, alpha: { start: 0.45, end: 0 }, lifespan: 420,
                tint: [0xd6cfc0, 0xbcae94]
            });
            let ultimo = 0;
            const aoAtualizar = (tempo) => {
                ajustarZona();
                const p = c.player;
                if (!p || !p.active || !c.isMoving) return;
                if (tempo - ultimo < 170) return;
                ultimo = tempo;
                const pe = p.getBottomCenter ? p.getBottomCenter() : { x: p.x, y: p.y + 16 };
                poeira.setDepth((p.depth || 10) - 0.02);
                poeira.emitParticleAt(pe.x + (Math.random() * 8 - 4), pe.y - 3, 2);
            };
            c.events.on('update', aoAtualizar);
            c.events.once('shutdown', () => {
                c.events.off('update', aoAtualizar);
                emissores.forEach(e => e && e.destroy && e.destroy());
                poeira.destroy();
            });
        }

        // Faixa com o nome da região: espera os monstros chegarem para mostrar a faixa de níveis.
        const regiao = c.regiaoAtual;
        setTimeout(() => {
            const atual = cena();
            if (atual === c && atual.regiaoAtual === regiao && !document.body.classList.contains('combate-aberto')) faixaRegiao(c, regiao);
        }, 1800);
    }

    function verificar() {
        const c = cena();
        if (!c || !c.sys || typeof c.sys.isActive !== 'function' || !c.sys.isActive() || !c.regiaoAtual || !c.player) return;
        if (c !== estado.cena || c.regiaoAtual !== estado.regiao || !c.__ambienteMapa) {
            c.__ambienteMapa = true;
            try { preparar(c); } catch (e) { console.warn('Ambiente do mapa:', e); }
        }
    }

    setInterval(verificar, 500);
    window.EldoraAmbienteMapa = { faixaRegiao: (r) => { const c = cena(); if (c) faixaRegiao(c, r || c.regiaoAtual); } };
})();
