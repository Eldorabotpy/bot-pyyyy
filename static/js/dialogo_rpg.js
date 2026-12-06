// /static/js/dialogo_rpg.js
// Diálogo de NPC em estilo RPG (só visual): caixa embaixo com retrato, plaquinha dourada
// com o nome, texto digitado (toque completa a fala, toque de novo avança) e ▼ pulando.
// Mantém a mesma assinatura de window.mostrarDialogoRPG(nome, texto, callback):
// o callback continua rodando quando o diálogo termina, como antes.
// Também dá o mesmo visual à janela de missões (Varek, Selene) sem mudar conteúdo nem ações.
(function () {
    'use strict';

    const BASE = 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/npcs/';
    const CPS = 35;               // caracteres por segundo
    const MAX_PAGINA = 170;       // caracteres por "página" de fala

    // Retratos conhecidos. tipo 'folha' = folha de sprite 3x4 (recorta o rosto do quadro parado).
    const RETRATOS = [
        { chave: /varek/i, url: BASE + 'npc_varek_rosto.png' },
        { chave: /selene/i, url: BASE + 'npc_selene_rosto.png' },
        { chave: /thorek/i, url: BASE + 'npc_thorek.png' },
        { chave: /b[oó]rin/i, url: BASE + 'npc_borin_rosto.png' },
        { chave: /elara/i, url: BASE + 'npc_elara_rosto.png' },
        { chave: /grom/i, url: BASE + 'npc_grom_rosto.png' },
        { chave: /paracelso/i, url: BASE + 'npc_paracelso_rosto.png' },
        { chave: /merlin/i, url: BASE + 'npc_merlin_retrato.png' },
        { chave: /sylas/i, url: BASE + 'npc_sylas.png', tipo: 'folha' },
        { chave: /bruxa/i, url: BASE + 'bruxa_pocoes.png' },
        { chave: /atendente/i, url: BASE + 'atendente_guilda.png' }
    ];

    const reduz = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function retratoDe(nome) {
        const n = String(nome || '');
        return RETRATOS.find(r => r.chave.test(n)) || null;
    }

    function estilos() {
        if (document.getElementById('dialogo-rpg-estilo')) return;
        const s = document.createElement('style');
        s.id = 'dialogo-rpg-estilo';
        s.textContent = `
#rpg-dialogo-container.dlg-rpg{position:fixed;left:0;right:0;top:auto;transform:none;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);z-index:9999999;
 width:calc(100% - 20px);max-width:640px;margin:0 auto;display:none;cursor:pointer;user-select:none;-webkit-user-select:none;
 -webkit-tap-highlight-color:transparent}
#rpg-dialogo-container.dlg-rpg .dlg-caixa{position:relative;display:flex;gap:12px;align-items:flex-start;min-height:118px;padding:18px 14px 26px 12px;
 border-radius:14px;border:2px solid #c9a45c;color:#eef2f7;
 background:linear-gradient(160deg,rgba(17,28,48,.97),rgba(7,12,24,.97));
 box-shadow:0 10px 30px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.05),inset 0 0 22px rgba(201,164,92,.08)}
#rpg-dialogo-container.dlg-rpg .dlg-caixa::before{content:'';position:absolute;inset:5px;border:1px solid rgba(201,164,92,.28);border-radius:10px;pointer-events:none}
#rpg-dialogo-container.dlg-rpg .dlg-retrato{flex:0 0 76px;width:76px;height:76px;border-radius:10px;border:2px solid #c9a45c;
 background:#0b1322 center/cover no-repeat;box-shadow:0 3px 10px rgba(0,0,0,.5);image-rendering:auto}
#rpg-dialogo-container.dlg-rpg .dlg-retrato.folha{image-rendering:pixelated;background-size:456px 608px;background-position:-190px 2px}
#rpg-dialogo-container.dlg-rpg .dlg-retrato.sem{display:flex;align-items:center;justify-content:center;color:#c9a45c;font:700 34px/1 Georgia,serif;background:#0b1322}
#rpg-dialogo-container.dlg-rpg .dlg-corpo{flex:1;min-width:0}
#rpg-dialogo-container.dlg-rpg .dlg-nome{position:absolute;top:-15px;left:96px;padding:3px 14px 4px;border-radius:7px;
 background:linear-gradient(180deg,#f3d98b,#c9a45c 55%,#a8823c);color:#1b1407;border:1px solid #fff3c4;
 font:700 14px/1.2 Cinzel,Georgia,serif;letter-spacing:.6px;box-shadow:0 3px 8px rgba(0,0,0,.55);white-space:nowrap;max-width:calc(100% - 110px);overflow:hidden;text-overflow:ellipsis}
#rpg-dialogo-container.dlg-rpg .dlg-texto{font:15.5px/1.5 'Segoe UI',Arial,sans-serif;color:#eef2f7;min-height:3em;word-wrap:break-word;text-shadow:0 1px 2px rgba(0,0,0,.6)}
#rpg-dialogo-container.dlg-rpg .dlg-seta{position:absolute;right:16px;bottom:7px;color:#f3d98b;font-size:15px;opacity:0;text-shadow:0 0 6px rgba(243,217,139,.6)}
#rpg-dialogo-container.dlg-rpg.pronto .dlg-seta{opacity:1;animation:dlgSeta .9s ease-in-out infinite}
#rpg-dialogo-container.dlg-rpg .dlg-pagina{position:absolute;right:38px;bottom:8px;color:#94a3b8;font:600 10.5px/1 Arial,sans-serif;letter-spacing:1px}
@keyframes dlgSeta{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
@keyframes dlgEntra{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
#rpg-dialogo-container.dlg-rpg.abrindo{animation:dlgEntra .22s ease-out}
@media (prefers-reduced-motion:reduce){#rpg-dialogo-container.dlg-rpg.pronto .dlg-seta{animation:none}#rpg-dialogo-container.dlg-rpg.abrindo{animation:none}}
@media (max-width:380px){#rpg-dialogo-container.dlg-rpg .dlg-retrato{flex-basis:62px;width:62px;height:62px}#rpg-dialogo-container.dlg-rpg .dlg-retrato.folha{background-size:372px 496px;background-position:-155px 2px}
 #rpg-dialogo-container.dlg-rpg .dlg-nome{left:82px}#rpg-dialogo-container.dlg-rpg .dlg-texto{font-size:14.5px}}

/* Janela de missões no mesmo visual (conteúdo e botões intactos) */
#modal-missao-npc .modal-missao-box{border:2px solid #c9a45c !important;background:linear-gradient(160deg,#111c30,#070c18) !important;
 box-shadow:0 14px 40px rgba(0,0,0,.7),inset 0 0 22px rgba(201,164,92,.08) !important}
#modal-missao-npc .npc-header{background:linear-gradient(110deg,#16243d,#0c1526 75%) !important;border-bottom:1px solid rgba(201,164,92,.5) !important}
#modal-missao-npc .npc-portrait{width:68px !important;height:68px !important;flex:0 0 68px !important;border-radius:10px !important;border:2px solid #c9a45c !important}
#modal-missao-npc .npc-nome{display:inline-block;padding:3px 12px 4px;border-radius:7px;background:linear-gradient(180deg,#f3d98b,#c9a45c 55%,#a8823c);
 color:#1b1407 !important;text-shadow:none !important;border:1px solid #fff3c4;font-size:15px !important;box-shadow:0 3px 8px rgba(0,0,0,.45)}
#modal-missao-npc .missao-desc{position:relative;padding:12px 14px;border-radius:10px;background:rgba(7,12,24,.6);border:1px solid rgba(201,164,92,.25)}
#modal-missao-npc .btn-missao:not(.btn-fechar-missao){text-align:left;padding-left:30px !important;position:relative}
#modal-missao-npc .btn-missao:not(.btn-fechar-missao)::before{content:'▸';position:absolute;left:13px;top:50%;margin-top:-.62em;font-size:1.05em}
@media (max-width:600px){#modal-missao-npc{align-items:flex-end !important;padding-bottom:calc(env(safe-area-inset-bottom,0px) + 10px) !important}}
`;
        document.head.appendChild(s);
    }

    function caixa() {
        // Mesmo id da caixa antiga: as travas do mapa e da auto caçada continuam
        // reconhecendo o diálogo aberto (style.display === 'block').
        let el = document.getElementById('rpg-dialogo-container');
        if (el && el.classList.contains('dlg-rpg')) return el;
        if (el) el.remove();
        estilos();
        el = document.createElement('div');
        el.id = 'rpg-dialogo-container';
        el.className = 'dlg-rpg';
        el.setAttribute('role', 'button');
        el.setAttribute('aria-live', 'polite');
        el.setAttribute('aria-label', 'Diálogo. Toque para continuar.');
        el.innerHTML = '<div class="dlg-caixa"><div class="dlg-retrato"></div><div class="dlg-nome"></div>' +
            '<div class="dlg-corpo"><div class="dlg-texto"></div></div><div class="dlg-pagina"></div><div class="dlg-seta">▼</div></div>';
        el.addEventListener('click', (e) => { e.stopPropagation(); avancar(); });
        document.body.appendChild(el);
        document.addEventListener('keydown', (e) => {
            if (el.style.display === 'block' && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); avancar(); }
        });
        return el;
    }

    function paginar(texto) {
        const t = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
        if (t.length <= MAX_PAGINA) return [t];
        const frases = t.match(/[^.!?…]+[.!?…]+["”»)]*\s*|[^.!?…]+$/g) || [t];
        const paginas = [];
        let atual = '';
        for (const f of frases) {
            if ((atual + f).length > MAX_PAGINA && atual) { paginas.push(atual.trim()); atual = ''; }
            if (f.length > MAX_PAGINA * 1.4) {
                // frase enorme: quebra por palavras
                let pedaco = '';
                for (const w of f.split(' ')) {
                    if ((pedaco + ' ' + w).length > MAX_PAGINA && pedaco) { paginas.push(pedaco.trim()); pedaco = ''; }
                    pedaco += ' ' + w;
                }
                atual += pedaco;
            } else atual += f;
        }
        if (atual.trim()) paginas.push(atual.trim());
        return paginas;
    }

    let estado = null;

    function digitar() {
        const el = caixa();
        const txt = el.querySelector('.dlg-texto');
        const pag = estado.paginas[estado.indice];
        el.classList.remove('pronto');
        el.querySelector('.dlg-pagina').textContent = estado.paginas.length > 1 ? `${estado.indice + 1}/${estado.paginas.length}` : '';
        clearInterval(estado.timer);
        if (reduz()) { txt.textContent = pag; estado.digitando = false; el.classList.add('pronto'); return; }
        let i = 0;
        estado.digitando = true;
        txt.textContent = '';
        const passo = Math.max(1, Math.round(CPS / 30));
        estado.timer = setInterval(() => {
            i = Math.min(pag.length, i + passo);
            txt.textContent = pag.slice(0, i);
            if (i >= pag.length) {
                clearInterval(estado.timer);
                estado.digitando = false;
                el.classList.add('pronto');
            }
        }, Math.round(1000 / CPS) * passo);
    }

    function avancar() {
        if (!estado) return fechar();
        const el = caixa();
        if (estado.digitando) {
            clearInterval(estado.timer);
            estado.digitando = false;
            el.querySelector('.dlg-texto').textContent = estado.paginas[estado.indice];
            el.classList.add('pronto');
            return;
        }
        if (estado.indice < estado.paginas.length - 1) {
            estado.indice++;
            digitar();
            return;
        }
        fechar();
    }

    function fechar() {
        const el = document.getElementById('rpg-dialogo-container');
        if (el) { el.style.display = 'none'; el.classList.remove('pronto', 'abrindo'); }
        const cb = estado && estado.callback;
        if (estado) clearInterval(estado.timer);
        estado = null;
        if (typeof cb === 'function') {
            try { cb(); } catch (e) { console.error('Diálogo: erro no retorno', e); }
        }
    }

    function mostrar(nome, texto, callbackEspecial = null) {
        const el = caixa();
        if (estado) clearInterval(estado.timer);
        const r = retratoDe(nome);
        const foto = el.querySelector('.dlg-retrato');
        foto.className = 'dlg-retrato' + (r ? (r.tipo === 'folha' ? ' folha' : '') : ' sem');
        foto.style.backgroundImage = r ? `url("${r.url}")` : '';
        foto.textContent = r ? '' : '✦';
        el.querySelector('.dlg-nome').textContent = nome || '';
        el.querySelector('.dlg-nome').style.display = nome ? '' : 'none';
        estado = { paginas: paginar(texto), indice: 0, callback: callbackEspecial, timer: null, digitando: false };
        el.style.display = 'block';
        el.classList.remove('abrindo'); void el.offsetWidth; el.classList.add('abrindo');
        digitar();
    }

    // Digita a primeira descrição da janela de missões quando ela aparece (toque completa).
    function ligarJanelaMissoes() {
        const conteudo = document.getElementById('missao-conteudo');
        if (!conteudo || conteudo.__dlgLigado) return !!conteudo;
        conteudo.__dlgLigado = true;
        estilos();
        let timer = null;
        const observador = new MutationObserver(() => {
            const desc = conteudo.querySelector('.missao-desc');
            if (!desc || desc.__digitado) return;
            desc.__digitado = true;
            if (reduz()) return;
            const html = desc.innerHTML;
            const texto = desc.textContent;
            if (!texto || texto.length < 4) return;
            clearInterval(timer);
            let i = 0;
            const completar = () => { clearInterval(timer); desc.innerHTML = html; desc.removeEventListener('click', completar); };
            desc.textContent = '';
            desc.addEventListener('click', completar);
            timer = setInterval(() => {
                if (!desc.isConnected) return clearInterval(timer);
                i = Math.min(texto.length, i + 2);
                desc.textContent = texto.slice(0, i);
                if (i >= texto.length) completar();
            }, Math.round(2000 / CPS));
        });
        observador.observe(conteudo, { childList: true, subtree: false });
        return true;
    }

    window.mostrarDialogoRPG = mostrar;
    window.fecharDialogoRPG = fechar;
    window.EldoraDialogoRPG = { mostrar, fechar, avancar };

    estilos();
    if (!ligarJanelaMissoes()) {
        const t = setInterval(() => { if (ligarJanelaMissoes()) clearInterval(t); }, 1000);
        setTimeout(() => clearInterval(t), 60000);
    }
})();
