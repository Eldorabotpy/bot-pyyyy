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

    // ============================================================
    // ⚔️ TELA "VS": herói (de costas) embaixo, monstro em cima.
    // Usa as imagens que a arena já recebeu; se alguma falhar,
    // a tela aparece sem ela e o combate nunca fica preso.
    // ============================================================
    function textoDe(id) {
        var e = document.getElementById(id);
        return e ? String(e.innerText || e.textContent || '').trim() : '';
    }

    function carregarImagem(src, limiteMs, pronto) {
        if (!src) { pronto(null); return; }
        var img = new Image();
        var feito = false;
        var fim = function (ok) {
            if (feito) return;
            feito = true;
            pronto(ok ? img : null);
        };
        img.onload = function () { fim(img.naturalWidth > 0); };
        img.onerror = function () { fim(false); };
        setTimeout(function () { fim(img.complete && img.naturalWidth > 0); }, limiteMs);
        img.src = src;
    }

    function mostrarVersus(caixa, titulo, linhaNome) {
        var nome = textoDe('hud-nome-mob') || 'Inimigo';
        var nivel = textoDe('hud-lvl-mob').replace(/^LV\.?\s*/i, '');
        var cartao = document.querySelector('#arena-box .cartao-chefe-tipo');
        var tipo = cartao ? String(cartao.textContent || '').trim() : '';
        var spriteMob = document.getElementById('sprite-mob');
        var spriteHeroi = document.getElementById('sprite-player');
        var srcMob = spriteMob && spriteMob.getAttribute('src');
        var srcHeroi = spriteHeroi && spriteHeroi.getAttribute('src');

        var faltam = 2;
        var imgMob = null;
        var imgHeroi = null;
        var seguir = function () {
            faltam -= 1;
            if (faltam > 0 || atual !== caixa) return;
            montarVersus(caixa, titulo, linhaNome, nome, nivel, tipo, imgMob, imgHeroi);
        };
        carregarImagem(srcMob, 700, function (img) { imgMob = img; seguir(); });
        carregarImagem(srcHeroi, 700, function (img) { imgHeroi = img; seguir(); });
    }

    function montarVersus(caixa, titulo, linhaNome, nome, nivel, tipo, imgMob, imgHeroi) {
        var semMovimento = reduz();
        var curva = 'cubic-bezier(0.2, 0.8, 0.3, 1)';

        // Nome sobe para o topo e ganha nível e etiqueta de elite/chefe.
        linhaNome.textContent = nome;
        titulo.style.top = '5%';
        titulo.style.marginTop = '0';
        titulo.style.padding = '0 14px';
        linhaNome.style.fontSize = nome.length > 18 ? '21px' : '26px';
        var info = el('div', 'margin-top:6px;display:flex;justify-content:center;gap:6px;flex-wrap:wrap;font-family:Arial,sans-serif;letter-spacing:0.5px;text-shadow:none;');
        if (nivel) {
            info.appendChild(el('span', 'padding:2px 9px;border-radius:10px;font-size:11px;font-weight:800;color:#fde68a;background:rgba(15,23,42,.85);border:1px solid rgba(251,191,36,.6);', 'Nível ' + nivel));
        }
        if (tipo) {
            var cor = tipo === 'ELITE' ? '#fbbf24' : tipo === 'CORROMPIDO' ? '#c084fc' : '#f87171';
            info.appendChild(el('span', 'padding:2px 9px;border-radius:10px;font-size:11px;font-weight:900;color:#0b1020;background:' + cor + ';', tipo));
        }
        if (info.childNodes.length) titulo.appendChild(info);

        if (imgMob) {
            imgMob.style.cssText = 'position:absolute;right:3%;top:17%;height:32%;max-width:62%;object-fit:contain;' +
                'filter:drop-shadow(0 8px 14px rgba(0,0,0,.85));opacity:0;';
            caixa.insertBefore(imgMob, titulo);
        }
        if (imgHeroi) {
            imgHeroi.style.cssText = 'position:absolute;left:3%;bottom:5%;height:36%;max-width:60%;object-fit:contain;' +
                'filter:drop-shadow(0 8px 14px rgba(0,0,0,.85));opacity:0;';
            caixa.insertBefore(imgHeroi, titulo);
        }

        var vs = el('div',
            'position:absolute;left:50%;top:50%;width:68px;height:68px;margin:-34px 0 0 -34px;border-radius:50%;' +
            'display:flex;align-items:center;justify-content:center;font-family:Cinzel,Georgia,serif;font-size:27px;font-weight:900;' +
            'color:#1a1204;background:radial-gradient(circle at 35% 30%,#fff3c4,#f2c94c 45%,#b7862a);' +
            'border:3px solid #0b1020;box-shadow:0 0 0 2px #fbbf24,0 0 22px rgba(251,191,36,.75);opacity:0;', 'VS');
        caixa.appendChild(vs);

        if (semMovimento) {
            [imgMob, imgHeroi, vs].forEach(function (e) {
                if (e) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'forwards' });
            });
        } else {
            linhaNome.animate([{ transform: 'scale(1.25)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 240, easing: 'ease-out' });
            if (imgMob) imgMob.animate([
                { opacity: 0, transform: 'translateX(70%) scale(0.92)' },
                { opacity: 1, transform: 'translateX(0) scale(1)' }
            ], { duration: 420, easing: curva, fill: 'forwards' });
            if (imgHeroi) imgHeroi.animate([
                { opacity: 0, transform: 'translateX(-70%) scale(0.92)' },
                { opacity: 1, transform: 'translateX(0) scale(1)' }
            ], { duration: 420, delay: 60, easing: curva, fill: 'forwards' });
            vs.animate([
                { opacity: 0, transform: 'scale(2.4) rotate(-25deg)' },
                { opacity: 1, transform: 'scale(1) rotate(0deg)', offset: 0.7 },
                { opacity: 1, transform: 'scale(1.08) rotate(0deg)' }
            ], { duration: 380, delay: 260, easing: 'ease-out', fill: 'forwards' });
        }

        // Fica ~1,5 s na tela; depois de 0,6 s um toque já abre o combate.
        var aberto = false;
        var fechar = function () {
            if (aberto) return;
            aberto = true;
            caixa.style.pointerEvents = 'none';
            abrir(caixa);
        };
        setTimeout(function () {
            if (atual !== caixa || aberto) return;
            caixa.style.pointerEvents = 'auto';
            caixa.addEventListener('pointerdown', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                fechar();
            });
        }, 600);
        setTimeout(fechar, semMovimento ? 1200 : 1500);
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
                mostrarVersus(caixa, titulo, linhaNome);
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
