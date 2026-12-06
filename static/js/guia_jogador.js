// /static/js/guia_jogador.js
// Guia do jogador novo: mostra o próximo objetivo da história e uma seta no mapa
// apontando para o NPC certo. Só leitura: usa o progresso que o servidor já envia
// (window.perfilDadosGlobais.quests e o nível). Não aceita nem entrega missões.
(function () {
    'use strict';

    // Espelho de exibição da cadeia de modules/missoes.py (npc, nível de início).
    const CADEIA = [
        { id: 'q1_varek_recruta', npc: 'varek', nome: 'o Capitão Varek', nivel: 1 },
        { id: 'q2_varek_defesas', npc: 'varek', nome: 'o Capitão Varek', nivel: 2 },
        { id: 'q3_varek_provacao', npc: 'varek', nome: 'o Capitão Varek', nivel: 4 },
        { id: 'q4_selene_classe', npc: 'selene', nome: 'a Arquimaga Selene', nivel: 5 },
        { id: 'q5_thorek_profissao', npc: 'thorek', nome: 'o Mestre-Artesão Thorek', nivel: 7 },
        { id: 'q6_selene_grimorio', npc: 'selene', nome: 'a Arquimaga Selene', nivel: 17 },
        { id: 'q7_selene_guildas', npc: 'selene', nome: 'a Arquimaga Selene', nivel: 20 },
        { id: 'q8_selene_eco_das_catacumbas', npc: 'selene', nome: 'a Arquimaga Selene', nivel: 25 }
    ];
    const REGIAO_NPCS = 'capital_eldora';
    const ATIVAS = ['ativa', 'em_andamento'];
    const CHAVE_OCULTO = 'eldora_guia_oculto';

    function proximoPasso(p) {
        const quests = (p && typeof p.quests === 'object' && p.quests) || {};
        const nivel = Number(p.level || p.nivel || 1) || 1;
        for (const passo of CADEIA) {
            const q = quests[passo.id] || null;
            const status = q && q.status;
            if (status === 'resgatada') continue;
            if (q && ATIVAS.includes(status)) {
                return {
                    titulo: q.titulo || 'Missão em andamento',
                    texto: q.objetivo || `Cumpra o objetivo e volte para falar com ${passo.nome}.`,
                    npc: null
                };
            }
            if (nivel < passo.nivel) {
                return {
                    titulo: 'Próxima missão',
                    texto: `Chegue ao nível ${passo.nivel} caçando monstros. Depois fale com ${passo.nome}.`,
                    npc: null
                };
            }
            return { titulo: 'Próximo objetivo', texto: `Fale com ${passo.nome} na Capital.`, npc: passo.npc };
        }
        return null;
    }

    function criarElementos() {
        if (document.getElementById('guia-jogador')) return;
        const estilo = document.createElement('style');
        estilo.textContent = `
#guia-jogador{position:fixed;z-index:9990;left:10px;top:calc(env(safe-area-inset-top,0px) + 134px);max-width:min(58vw,260px);
 display:none;align-items:flex-start;gap:6px;padding:7px 8px 7px 10px;border:1px solid rgba(201,164,92,.75);border-left:4px solid #d0ad5d;
 border-radius:10px;background:linear-gradient(145deg,rgba(20,33,49,.94),rgba(7,15,27,.94));box-shadow:0 4px 12px rgba(0,0,0,.5);
 color:#e8edf5;font:12px/1.35 'Segoe UI',Arial,sans-serif;cursor:pointer}
#guia-jogador b{display:block;color:#f0d796;font:800 10px/1.2 'Segoe UI',Arial,sans-serif;letter-spacing:.6px;text-transform:uppercase;margin-bottom:2px}
#guia-jogador button{flex:none;width:22px;height:22px;margin:-2px -2px 0 0;border:0;border-radius:6px;background:transparent;color:#9eafc6;font:16px/1 Arial;cursor:pointer}
#guia-seta{position:fixed;z-index:9989;width:0;height:0;display:none;pointer-events:none;
 border-left:13px solid transparent;border-right:13px solid transparent;border-bottom:24px solid #f0d796;
 filter:drop-shadow(0 0 4px rgba(0,0,0,.9)) drop-shadow(0 0 6px rgba(240,215,150,.6));transform-origin:50% 50%}
@keyframes guia-pulso{0%,100%{opacity:1}50%{opacity:.55}}
#guia-seta{animation:guia-pulso 1.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){#guia-seta{animation:none}}`;
        document.head.appendChild(estilo);

        const caixa = document.createElement('div');
        caixa.id = 'guia-jogador';
        caixa.setAttribute('role', 'button');
        caixa.title = 'Abrir o Diário de Missões';
        const texto = document.createElement('div');
        texto.innerHTML = '<b></b><span></span>';
        const fechar = document.createElement('button');
        fechar.type = 'button';
        fechar.setAttribute('aria-label', 'Esconder o guia');
        fechar.textContent = '×';
        caixa.append(texto, fechar);
        caixa.addEventListener('click', (e) => {
            if (e.target === fechar) return;
            if (typeof window.toggleDiarioQuests === 'function') window.toggleDiarioQuests();
        });
        fechar.addEventListener('click', (e) => {
            e.stopPropagation();
            try { sessionStorage.setItem(CHAVE_OCULTO, '1'); } catch (_) {}
            caixa.style.display = 'none';
            seta.style.display = 'none';
        });

        const seta = document.createElement('div');
        seta.id = 'guia-seta';
        document.body.append(caixa, seta);
    }

    function cenaMapa() {
        try { return window.jogoEldora && window.jogoEldora.scene.getScene('MapaScene'); } catch (_) { return null; }
    }

    function mapaVisivel() {
        const hud = document.getElementById('hud-moderno');
        if (!hud || hud.offsetParent === null) return false;
        return !document.body.classList.contains('combate-aberto');
    }

    let passoAtual = null;

    function atualizarCaixa() {
        criarElementos();
        const caixa = document.getElementById('guia-jogador');
        let oculto = false;
        try { oculto = sessionStorage.getItem(CHAVE_OCULTO) === '1'; } catch (_) {}
        const p = window.perfilDadosGlobais;
        passoAtual = (!oculto && p) ? proximoPasso(p) : null;
        if (!passoAtual || !mapaVisivel()) { caixa.style.display = 'none'; return; }
        caixa.querySelector('b').textContent = passoAtual.titulo;
        caixa.querySelector('span').textContent = passoAtual.texto;
        caixa.style.display = 'flex';
    }

    function atualizarSeta() {
        const seta = document.getElementById('guia-seta');
        if (!seta) return;
        const esconder = () => { seta.style.display = 'none'; };
        if (!passoAtual || !passoAtual.npc || !mapaVisivel()) return esconder();
        const cena = cenaMapa();
        if (!cena || !cena.sys || !cena.sys.isActive() || cena.regiaoAtual !== REGIAO_NPCS) return esconder();
        const jogador = cena.player;
        const npc = cena.motorNPC && cena.motorNPC.npcs && cena.motorNPC.npcs[passoAtual.npc];
        const cam = cena.cameras && cena.cameras.main;
        const canvas = cena.game && cena.game.canvas;
        if (!jogador || !npc || !cam || !canvas) return esconder();
        const dx = npc.x - jogador.x, dy = npc.y - jogador.y;
        if (Math.hypot(dx, dy) < 110) return esconder(); // já está perto do NPC
        const r = canvas.getBoundingClientRect();
        const escala = r.width / (cena.scale.width || r.width);
        const sx = r.left + (jogador.x - cam.worldView.x) * cam.zoom * escala;
        const sy = r.top + (jogador.y - cam.worldView.y) * cam.zoom * escala;
        const ang = Math.atan2(dy, dx);
        const raio = 46;
        seta.style.left = (sx + Math.cos(ang) * raio - 13) + 'px';
        seta.style.top = (sy + Math.sin(ang) * raio - 12) + 'px';
        seta.style.transform = `rotate(${ang + Math.PI / 2}rad)`;
        seta.style.display = 'block';
    }

    // ==========================================
    // ❗❓ MARCADORES DE MISSÃO SOBRE OS NPCS
    // "!" = missão nova, "?" = missão pronta para entregar.
    // Vêm do servidor (perfil.marcadores_npc); aqui só desenha.
    // ==========================================
    function chaveDoNpc(npcs, idServidor) {
        if (npcs[idServidor]) return idServidor;
        const base = String(idServidor).split('_')[0];
        return Object.keys(npcs).find(k => k === base || k.startsWith(base) || String(idServidor).startsWith(k)) || null;
    }

    function atualizarMarcadoresNpc() {
        const cena = cenaMapa();
        const motor = cena && cena.motorNPC;
        if (!motor || !motor.npcs || !cena.sys || !cena.sys.isActive()) return;
        const p = window.perfilDadosGlobais || {};
        const vindos = (p.marcadores_npc && typeof p.marcadores_npc === 'object') ? p.marcadores_npc : {};
        const desejados = {};
        Object.keys(vindos).forEach(idServ => {
            const chave = chaveDoNpc(motor.npcs, idServ);
            if (chave && (vindos[idServ] === '!' || vindos[idServ] === '?')) {
                if (desejados[chave] !== '?') desejados[chave] = vindos[idServ];
            }
        });
        Object.keys(motor.npcs).forEach(chave => {
            const npc = motor.npcs[chave];
            if (!npc || !npc.active) return;
            const marca = desejados[chave] || null;
            let m = npc.marcadorMissao;
            // Sininho quando uma missão fica pronta para entregar (não toca na primeira leitura).
            if (marca === '?' && npc.__ultimaMarca !== undefined && npc.__ultimaMarca !== '?') window.AudioManager?.tocarSFX('som_missao');
            npc.__ultimaMarca = marca;
            if (!marca) { if (m) { m.destroy(); npc.marcadorMissao = null; } return; }
            if (m && m.active && m.text === marca) return;
            if (m) m.destroy();
            m = cena.add.text(npc.x, npc.y, marca, {
                fontFamily: 'Georgia, serif', fontSize: '22px', fontStyle: 'bold',
                color: marca === '?' ? '#fde047' : '#fbbf24', stroke: '#3b2405', strokeThickness: 5
            }).setOrigin(0.5, 1).setDepth(31).setResolution(2);
            npc.marcadorMissao = m;
        });
        if (!cena.__marcadoresMissaoLigados) {
            cena.__marcadoresMissaoLigados = true;
            const reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const seguir = (tempo) => {
                const npcs = (cena.motorNPC && cena.motorNPC.npcs) || {};
                Object.keys(npcs).forEach(k => {
                    const n = npcs[k], m = n && n.marcadorMissao;
                    if (!m || !m.active) return;
                    const topo = n.label && n.label.active ? n.label.y - n.label.height / 2 - 2 : n.y - 40;
                    const pulo = reduz ? 0 : Math.abs(Math.sin(tempo / 260)) * -6;
                    m.setPosition(n.label ? n.label.x : n.x, topo + pulo);
                });
            };
            cena.events.on('update', seguir);
            cena.events.once('shutdown', () => { cena.events.off('update', seguir); cena.__marcadoresMissaoLigados = false; });
        }
    }

    function iniciar() {
        criarElementos();
        atualizarCaixa();
        setInterval(atualizarCaixa, 1500);
        setInterval(atualizarSeta, 120);
        setInterval(() => { try { atualizarMarcadoresNpc(); } catch (_) {} }, 1500);
    }

    window.EldoraGuiaJogador = { proximoPasso };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
