// Transição mapa ↔ combate (só visual; não muda nenhuma regra).
// Entrada: flash + duas faixas escuras em diagonal fecham a tela com o nome do inimigo,
// e a tela abre quando a arena estiver pronta. Saída: a tela escurece e o mapa reaparece.
(function () {
    'use strict';
    if (window.EldoraTransicaoCombate) return;

    var Z = 2147483000;
    var reduz = function () {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    };

    function el(tag, css, texto) {
        var e = document.createElement(tag);
        e.style.cssText = css;
        if (texto) e.textContent = texto;
        return e;
    }

    function arenaPronta() {
        var arena = document.getElementById('combate-arena');
        return !!(arena && arena.style.display === 'flex');
    }

    function combateAberto() {
        var tela = document.getElementById('tela-combate-global');
        return !!(tela && tela.style.display === 'flex');
    }

    var atual = null;

    function remover(caixa) {
        if (caixa && caixa.parentNode) caixa.parentNode.removeChild(caixa);
        if (atual === caixa) atual = null;
    }

    function abrir(caixa) {
        if (!caixa || caixa.dataset.saindo) return;
        caixa.dataset.saindo = '1';
        var anim = caixa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduz() ? 160 : 320, easing: 'ease-out', fill: 'forwards' });
        anim.onfinish = function () { remover(caixa); };
        setTimeout(function () { remover(caixa); }, 900);
    }

    function entrar(opcoes) {
        if (atual) remover(atual);
        var caixa = el('div', 'position:fixed;inset:0;z-index:' + Z + ';pointer-events:none;overflow:hidden;');
        caixa.className = 'eldora-transicao-combate';
        atual = caixa;

        var fundo = el('div', 'position:absolute;inset:0;background:#05070f;opacity:0;');
        caixa.appendChild(fundo);

        // O nome real só aparece depois que o servidor responde (monstro ainda
        // desconhecido no bestiário continua "Criatura Desconhecida").
        var titulo = el('div',
            'position:absolute;left:0;right:0;top:50%;margin-top:-34px;text-align:center;' +
            'font-family:Cinzel,Georgia,serif;color:#fde68a;letter-spacing:2px;opacity:0;' +
            'text-shadow:0 0 12px rgba(251,191,36,.7),0 2px 4px #000;');
        titulo.appendChild(el('div', 'font-size:13px;color:#fca5a5;letter-spacing:4px;', 'BATALHA'));
        var linhaNome = el('div', 'font-size:26px;font-weight:700;margin-top:4px;', 'Um inimigo surge!');
        titulo.appendChild(linhaNome);

        if (reduz()) {
            caixa.appendChild(titulo);
            document.body.appendChild(caixa);
            fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'forwards' });
            titulo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: 80, fill: 'forwards' });
        } else {
            var flash = el('div', 'position:absolute;inset:0;background:#fff;opacity:0;');
            var faixaA = el('div', 'position:absolute;left:-25%;width:150%;height:62%;top:-6%;background:linear-gradient(180deg,#0b1020,#111a33);border-bottom:3px solid #fbbf24;box-shadow:0 6px 24px rgba(0,0,0,.8);');
            var faixaB = el('div', 'position:absolute;left:-25%;width:150%;height:62%;bottom:-6%;background:linear-gradient(0deg,#0b1020,#111a33);border-top:3px solid #fbbf24;box-shadow:0 -6px 24px rgba(0,0,0,.8);');
            caixa.appendChild(faixaA);
            caixa.appendChild(faixaB);
            caixa.appendChild(flash);
            caixa.appendChild(titulo);
            document.body.appendChild(caixa);

            flash.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
            var curva = 'cubic-bezier(0.7, 0, 0.3, 1)';
            faixaA.animate([
                { transform: 'rotate(-8deg) translate(-110%, -10%)' },
                { transform: 'rotate(-8deg) translate(0, 0)' }
            ], { duration: 420, delay: 120, easing: curva, fill: 'both' });
            faixaB.animate([
                { transform: 'rotate(-8deg) translate(110%, 10%)' },
                { transform: 'rotate(-8deg) translate(0, 0)' }
            ], { duration: 420, delay: 120, easing: curva, fill: 'both' });
            fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 440, fill: 'forwards' });
            titulo.animate([
                { opacity: 0, transform: 'scale(1.6)' },
                { opacity: 1, transform: 'scale(1)' }
            ], { duration: 260, delay: 380, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' });
        }

        // Abre quando a arena estiver pronta (mínimo 700 ms; nunca segura mais de 6 s).
        var inicio = Date.now();
        var minimo = reduz() ? 250 : 700;
        (function esperar() {
            if (atual !== caixa) return;
            var passou = Date.now() - inicio;
            if (passou >= minimo && arenaPronta() && !caixa.dataset.nomeMostrado) {
                caixa.dataset.nomeMostrado = '1';
                var hud = document.getElementById('hud-nome-mob');
                var real = hud ? String(hud.innerText || '').trim() : '';
                if (real) {
                    linhaNome.textContent = real;
                    if (!reduz()) linhaNome.animate([{ transform: 'scale(1.25)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
                    setTimeout(function () { abrir(caixa); }, reduz() ? 250 : 450);
                    return;
                }
                abrir(caixa);
                return;
            }
            if (passou >= minimo && (!combateAberto() && passou > 1200 || passou > 6000)) {
                abrir(caixa);
                return;
            }
            setTimeout(esperar, 60);
        })();
    }

    function sair() {
        if (atual) remover(atual);
        var caixa = el('div', 'position:fixed;inset:0;z-index:' + Z + ';pointer-events:none;background:#05070f;');
        document.body.appendChild(caixa);
        var anim = caixa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduz() ? 180 : 520, easing: 'ease-out', fill: 'forwards' });
        anim.onfinish = function () { remover(caixa); };
        setTimeout(function () { remover(caixa); }, 1200);
    }

    function instalar() {
        var original = window.iniciarCacadaApp;
        if (typeof original === 'function' && !original.__comTransicao) {
            var embrulhado = function (spawnId, opcoes) {
                var ehGrupo = opcoes && (opcoes.modoGrupo === true || opcoes.salaId);
                if (!combateAberto() && !ehGrupo) {
                    try { entrar(opcoes); } catch (e) {}
                }
                return original.apply(this, arguments);
            };
            embrulhado.__comTransicao = true;
            window.iniciarCacadaApp = embrulhado;
        }

        var sairOriginal = window.sairDaArena;
        if (typeof sairOriginal === 'function' && !sairOriginal.__comTransicao) {
            var sairEmbrulhado = function () {
                var estavaAberto = combateAberto();
                var r = sairOriginal.apply(this, arguments);
                if (estavaAberto && !combateAberto()) {
                    try { sair(); } catch (e) {}
                }
                return r;
            };
            sairEmbrulhado.__comTransicao = true;
            window.sairDaArena = sairEmbrulhado;
        }
    }

    window.EldoraTransicaoCombate = { entrar: entrar, sair: sair, instalar: instalar };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar);
    else instalar();
    window.addEventListener('load', instalar);
})();
