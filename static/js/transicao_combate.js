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

    // Fração vertical ocupada pela arte (sem a margem transparente).
    function faixaVisivel(img) {
        try {
            var h = 128;
            var w = Math.max(1, Math.round(img.naturalWidth * h / img.naturalHeight));
            var c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            var g = c.getContext('2d');
            g.drawImage(img, 0, 0, w, h);
            var d = g.getImageData(0, 0, w, h).data;
            var topo = -1, base = -1;
            for (var y = 0; y < h; y++) {
                for (var x = 0; x < w; x++) {
                    if (d[(y * w + x) * 4 + 3] > 12) {
                        if (topo < 0) topo = y;
                        base = y;
                        break;
                    }
                }
            }
            if (topo < 0) return null;
            return { topo: topo / h, base: (base + 1) / h };
        } catch (e) {
            return null;
        }
    }

    function carregarImagem(src, limiteMs, pronto, semCors) {
        if (!src) { pronto(null); return; }
        var img = new Image();
        // Permite medir a margem transparente; as imagens vêm do GitHub com CORS liberado.
        if (!semCors && /^https:\/\/raw\.githubusercontent\.com\//.test(src)) img.crossOrigin = 'anonymous';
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

        var arena = document.getElementById('arena-box');
        var fundoCss = arena ? String(arena.style.backgroundImage || '') : '';
        var achouFundo = fundoCss.match(/url\(["']?([^"')]+)["']?\)/);
        var srcFundo = achouFundo ? achouFundo[1] : '';

        // Espera a arte chegar (até 1,5 s) para o VS não abrir vazio.
        var faltam = 3;
        var imgMob = null;
        var imgHeroi = null;
        var seguir = function () {
            faltam -= 1;
            if (faltam > 0 || atual !== caixa) return;
            montarVersus(caixa, titulo, linhaNome, nome, nivel, tipo, imgMob, imgHeroi);
        };
        carregarImagem(srcMob, 1500, function (img) { imgMob = img; seguir(); });
        carregarImagem(srcHeroi, 1500, function (img) { imgHeroi = img; seguir(); });
        carregarImagem(srcFundo, 1500, function () { seguir(); }, true);
    }

    function montarVersus(caixa, titulo, linhaNome, nome, nivel, tipo, imgMob, imgHeroi) {
        var semMovimento = reduz();
        var curva = 'cubic-bezier(0.2, 0.8, 0.3, 1)';

        // Cenário da região (o mesmo fundo da arena) atrás das faixas,
        // que ficam translúcidas para ele aparecer.
        var arena = document.getElementById('arena-box');
        var fundoArena = arena ? (arena.style.backgroundImage || window.getComputedStyle(arena).backgroundImage) : '';
        if (fundoArena && fundoArena !== 'none' && caixa._fundo) {
            var cenario = el('div', 'position:absolute;inset:-12px;background-size:cover;background-position:center;opacity:0;filter:blur(2px) brightness(.8);');
            cenario.style.backgroundImage = fundoArena;
            caixa.insertBefore(cenario, caixa._fundo.nextSibling);
            var veu = el('div', 'position:absolute;inset:0;opacity:0;background:' +
                'radial-gradient(ellipse at 50% 50%,rgba(5,7,15,.15),rgba(5,7,15,.7) 75%),' +
                'linear-gradient(180deg,rgba(5,7,15,.75) 0%,rgba(5,7,15,.2) 30%,rgba(5,7,15,.2) 70%,rgba(5,7,15,.75) 100%);');
            caixa.insertBefore(veu, cenario.nextSibling);
            (caixa._faixas || []).forEach(function (faixa, i) {
                faixa.style.background = i === 0
                    ? 'linear-gradient(180deg,rgba(11,16,32,.55),rgba(17,26,51,.18))'
                    : 'linear-gradient(0deg,rgba(11,16,32,.55),rgba(17,26,51,.18))';
            });
            [cenario, veu].forEach(function (camada) {
                camada.animate([{ opacity: 0 }, { opacity: 1 }], { duration: semMovimento ? 160 : 320, fill: 'forwards' });
            });
            if (!semMovimento) {
                // Zoom lento e sutil enquanto a tela está aberta.
                cenario.animate([{ transform: 'scale(1.04)' }, { transform: 'scale(1.12)' }], { duration: 2400, easing: 'ease-out', fill: 'forwards' });
            }
        }

        // Nome sobe para o topo e ganha nível e etiqueta de elite/chefe.
        linhaNome.textContent = nome;
        titulo.style.top = '5%';
        titulo.style.marginTop = '0';
        titulo.style.padding = '0 14px';
        var estreita = (window.innerWidth || 360) < 380;
        linhaNome.style.fontSize = estreita ? (nome.length > 18 ? '18px' : '22px') : (nome.length > 18 ? '21px' : '26px');
        if (estreita) titulo.style.top = '3.5%';
        var info = el('div', 'margin-top:6px;display:flex;justify-content:center;gap:6px;flex-wrap:wrap;font-family:Arial,sans-serif;letter-spacing:0.5px;text-shadow:none;');
        if (nivel) {
            info.appendChild(el('span', 'padding:2px 9px;border-radius:10px;font-size:11px;font-weight:800;color:#fde68a;background:rgba(15,23,42,.85);border:1px solid rgba(251,191,36,.6);', 'Nível ' + nivel));
        }
        if (tipo) {
            var cor = tipo === 'ELITE' ? '#fbbf24' : tipo === 'CORROMPIDO' ? '#c084fc' : '#f87171';
            info.appendChild(el('span', 'padding:2px 9px;border-radius:10px;font-size:11px;font-weight:900;color:#0b1020;background:' + cor + ';', tipo));
        }
        if (info.childNodes.length) titulo.appendChild(info);

        // Linha dourada que divide a tela: a borda de cima da faixa de baixo.
        // Calculada com os mesmos valores que a desenham (posição e giro de -8°).
        var W = window.innerWidth || document.documentElement.clientWidth || 360;
        var H = window.innerHeight || document.documentElement.clientHeight || 640;
        var linhaY = function () { return H * 0.5; };
        var faixas = caixa._faixas || [];
        if (faixas[1]) {
            var fb = faixas[1];
            var ang = -8 * Math.PI / 180;
            var cx = fb.offsetLeft + fb.offsetWidth / 2;
            var cy = fb.offsetTop + fb.offsetHeight / 2;
            var px = cx + (fb.offsetHeight / 2) * Math.sin(ang);
            var py = cy - (fb.offsetHeight / 2) * Math.cos(ang);
            linhaY = function (x) { return py + (x - px) * Math.tan(ang); };
            // A borda de baixo da faixa de cima fica escondida: uma linha só.
            if (faixas[0]) {
                faixas[0].style.borderBottomColor = 'transparent';
                faixas[0].style.boxShadow = 'none';
                if (cenario) faixas[0].style.background = 'transparent';
            }
        }
        var meioY = linhaY(W / 2);

        // Monstro: entre o título e a linha (lado direito, onde a linha é mais alta).
        var baseTitulo = titulo.getBoundingClientRect().bottom || H * 0.22;
        if (imgMob) {
            var fundoMob = linhaY(W * 0.9) - 8;
            var topoMob = Math.max(baseTitulo + 6, fundoMob - H * 0.38);
            var altMob = Math.max(60, fundoMob - topoMob);
            // A arte tem margem transparente; amplia para o monstro ocupar o espaço.
            var visivelMob = faixaVisivel(imgMob);
            var fracaoMob = visivelMob ? Math.max(0.4, visivelMob.base - visivelMob.topo) : 1;
            var caixaMob = altMob / fracaoMob;
            var topoImgMob = fundoMob - caixaMob * (visivelMob ? visivelMob.base : 1);
            imgMob.style.cssText = 'position:absolute;right:4%;top:' + topoImgMob + 'px;height:' + caixaMob + 'px;' +
                'max-width:' + (W < 380 ? '74%' : '64%') + ';object-fit:contain;object-position:right bottom;' +
                'filter:drop-shadow(0 8px 14px rgba(0,0,0,.85));opacity:0;';
            caixa.insertBefore(imgMob, titulo);
        }

        // Herói: metade de baixo, à esquerda (onde a linha é mais baixa), com aura da classe.
        var arenaBox = document.getElementById('arena-box');
        var aura = arenaBox ? String(window.getComputedStyle(arenaBox).getPropertyValue('--aura-heroi') || '').trim() : '';
        if (!aura) aura = 'rgba(147, 197, 253, .7)';
        var placaAltura = 64;
        var grupoHeroi = el('div', 'position:absolute;left:0;right:0;bottom:0;top:0;pointer-events:none;opacity:0;');
        if (imgHeroi) {
            var topoHeroi = linhaY(0) + 12;
            var fundoHeroi = H - placaAltura - 10;
            var altHeroi = Math.max(80, Math.min(fundoHeroi - topoHeroi, H * 0.46));
            // A arte tem margem transparente; amplia para a figura ocupar o espaço.
            var visivel = faixaVisivel(imgHeroi);
            var fracao = visivel ? Math.max(0.35, visivel.base - visivel.topo) : 1;
            var caixaHeroi = altHeroi / fracao;
            var topoImgHeroi = fundoHeroi - caixaHeroi * (visivel ? visivel.base : 1);
            var brilho = el('div', 'position:absolute;left:4%;width:' + Math.round(altHeroi * 0.85) + 'px;height:' + Math.round(altHeroi * 0.85) + 'px;' +
                'top:' + (fundoHeroi - altHeroi * 0.9) + 'px;border-radius:50%;background:radial-gradient(circle,' + aura + ' 0%,transparent 68%);opacity:.55;filter:blur(6px);');
            var sombra = el('div', 'position:absolute;left:8%;width:' + Math.round(altHeroi * 0.6) + 'px;height:16px;top:' + (fundoHeroi - 10) + 'px;' +
                'border-radius:50%;background:radial-gradient(ellipse,rgba(0,0,0,.7),transparent 70%);');
            imgHeroi.style.cssText = 'position:absolute;left:3%;top:' + topoImgHeroi + 'px;height:' + caixaHeroi + 'px;max-width:80%;' +
                'object-fit:contain;object-position:left bottom;filter:drop-shadow(0 0 10px ' + aura + ') drop-shadow(0 8px 12px rgba(0,0,0,.8));';
            grupoHeroi.appendChild(brilho);
            grupoHeroi.appendChild(sombra);
            grupoHeroi.appendChild(imgHeroi);
        }

        // Placa do herói, espelhando a do monstro.
        var perfil = window.perfilDadosGlobais || {};
        var nomeHeroi = textoDe('hud-nome-heroi') || String(perfil.nome || perfil.character_name || perfil.name || 'Herói');
        var nivelHeroi = textoDe('hud-lvl-player').replace(/^LV\.?\s*/i, '') || String(perfil.level || '');
        var classeHeroi = String(perfil.class_name || perfil.classe_nome || perfil.classe || perfil.class || '').replace(/_/g, ' ');
        var placa = el('div', 'position:absolute;left:0;right:0;bottom:12px;padding:0 14px;text-align:center;' +
            'font-family:Cinzel,Georgia,serif;color:#fde68a;text-shadow:0 0 10px rgba(251,191,36,.6),0 2px 4px #000;');
        placa.appendChild(el('div', 'font-size:' + (nomeHeroi.length > 16 ? '18px' : '21px') + ';font-weight:700;letter-spacing:1px;', nomeHeroi));
        var infoHeroi = el('div', 'margin-top:5px;display:flex;justify-content:center;gap:6px;flex-wrap:wrap;font-family:Arial,sans-serif;text-shadow:none;');
        if (classeHeroi) infoHeroi.appendChild(el('span', 'padding:2px 9px;border-radius:10px;font-size:11px;font-weight:800;color:#e2e8f0;background:rgba(15,23,42,.85);border:1px solid rgba(148,163,184,.45);text-transform:capitalize;', classeHeroi));
        if (nivelHeroi) infoHeroi.appendChild(el('span', 'padding:2px 9px;border-radius:10px;font-size:11px;font-weight:800;color:#fde68a;background:rgba(15,23,42,.85);border:1px solid rgba(251,191,36,.6);', 'Nível ' + nivelHeroi));
        if (infoHeroi.childNodes.length) placa.appendChild(infoHeroi);
        grupoHeroi.appendChild(placa);
        caixa.insertBefore(grupoHeroi, titulo);

        // Emblema VS: anel dourado metálico, disco escuro, letras em relevo,
        // centrado exatamente sobre a linha.
        var vs = el('div',
            'position:absolute;left:' + (W / 2 - 40) + 'px;top:' + (meioY - 40) + 'px;width:80px;height:80px;border-radius:50%;' +
            'background:conic-gradient(from 210deg,#fff4c7,#c9962b,#fbe7a1,#8a6418,#f2c94c,#fff4c7);' +
            'box-shadow:0 0 0 2px rgba(11,16,32,.9),0 0 18px rgba(251,191,36,.75),0 0 40px rgba(251,191,36,.35);opacity:0;');
        var disco = el('div', 'position:absolute;inset:6px;border-radius:50%;display:flex;align-items:center;justify-content:center;' +
            'background:radial-gradient(circle at 40% 35%,#2a3350,#0b1020 70%);box-shadow:inset 0 2px 6px rgba(0,0,0,.8),inset 0 -1px 2px rgba(255,236,170,.25);');
        disco.appendChild(el('div', 'position:absolute;font-size:38px;line-height:1;opacity:.22;color:#fde68a;', '⚔'));
        disco.appendChild(el('div', 'position:relative;font-family:Cinzel,Georgia,serif;font-size:27px;font-weight:900;letter-spacing:1px;color:#f6d77a;' +
            'text-shadow:0 1px 0 #fff3c4,0 -1px 0 #5a3d0a,0 2px 3px rgba(0,0,0,.9),0 0 10px rgba(251,191,36,.6);', 'VS'));
        vs.appendChild(disco);
        var clarao = el('div', 'position:absolute;left:' + (W / 2 - 70) + 'px;top:' + (meioY - 70) + 'px;width:140px;height:140px;border-radius:50%;' +
            'background:radial-gradient(circle,rgba(255,250,230,.95),rgba(251,191,36,.45) 35%,transparent 70%);opacity:0;pointer-events:none;');
        caixa.appendChild(clarao);
        caixa.appendChild(vs);

        if (semMovimento) {
            [imgMob, grupoHeroi, vs].forEach(function (e) {
                if (e) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'forwards' });
            });
        } else {
            linhaNome.animate([{ transform: 'scale(1.25)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 240, easing: 'ease-out' });
            if (imgMob) imgMob.animate([
                { opacity: 0, transform: 'translateX(70%) scale(0.92)' },
                { opacity: 1, transform: 'translateX(0) scale(1)' }
            ], { duration: 420, easing: curva, fill: 'forwards' });
            grupoHeroi.animate([
                { opacity: 0, transform: 'translateX(-70%) scale(0.92)' },
                { opacity: 1, transform: 'translateX(0) scale(1)' }
            ], { duration: 420, delay: 60, easing: curva, fill: 'forwards' });
            if (imgHeroi) {
                // Pequena poeira quando o herói pisa.
                var poeira = el('div', 'position:absolute;left:6%;width:' + Math.round(H * 0.22) + 'px;height:40px;' +
                    'top:' + (H - placaAltura - 34) + 'px;border-radius:50%;background:radial-gradient(ellipse,rgba(214,196,160,.55),transparent 70%);opacity:0;pointer-events:none;');
                caixa.insertBefore(poeira, grupoHeroi);
                poeira.animate([
                    { opacity: 0, transform: 'scale(0.4)' },
                    { opacity: 0.9, transform: 'scale(1)', offset: 0.35 },
                    { opacity: 0, transform: 'scale(1.5)' }
                ], { duration: 520, delay: 380, easing: 'ease-out', fill: 'forwards' });
            }
            vs.animate([
                { opacity: 0, transform: 'scale(2.6) rotate(-30deg)' },
                { opacity: 1, transform: 'scale(0.92) rotate(0deg)', offset: 0.65 },
                { opacity: 1, transform: 'scale(1.06) rotate(0deg)', offset: 0.85 },
                { opacity: 1, transform: 'scale(1) rotate(0deg)' }
            ], { duration: 420, delay: 280, easing: 'ease-out', fill: 'forwards' });
            clarao.animate([
                { opacity: 0, transform: 'scale(0.3)' },
                { opacity: 1, transform: 'scale(1)', offset: 0.4 },
                { opacity: 0, transform: 'scale(1.6)' }
            ], { duration: 420, delay: 520, easing: 'ease-out', fill: 'forwards' });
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
        setTimeout(fechar, semMovimento ? 1300 : 1700);
    }

    function entrar(opcoes) {
        if (atual) remover(atual);
        var caixa = el('div', 'position:fixed;inset:0;z-index:' + Z + ';pointer-events:none;overflow:hidden;');
        caixa.className = 'eldora-transicao-combate';
        atual = caixa;

        var fundo = el('div', 'position:absolute;inset:0;background:#05070f;opacity:0;');
        caixa.appendChild(fundo);
        caixa._fundo = fundo;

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
            caixa._faixas = [faixaA, faixaB];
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
