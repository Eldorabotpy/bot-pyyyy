// Tela de carregamento: barra dourada e dicas de jogo (só visual).
// A barra continua seguindo o carregamento real (window.atualizarCarregamento);
// aqui só mudamos a cor e mostramos uma dica enquanto a tela está aberta.
(function () {
    'use strict';
    if (window.EldoraDicasCarregamento) return;

    var DICAS = [
        'A cor do nível sobre cada monstro mostra o perigo: verde é tranquilo, vermelho é arriscado.',
        'Monstros com brilho são elites ou chefes: lutas mais duras, recompensas melhores.',
        'Um "!" sobre o NPC indica missão nova. Um "?" indica missão pronta para entregar.',
        'Monstros que você nunca venceu aparecem como "Criatura Desconhecida" no Bestiário.',
        'Vença a mesma criatura várias vezes para revelar os drops dela no Bestiário.',
        'Itens que caem no mapa podem ser coletados com um toque.',
        'Monstros de nível mais alto rendem mais experiência.',
        'Leve poções de cura e de mana: elas podem virar a luta no combate.',
        'Ovos de companheiro chocam enquanto você caminha pelo mapa.',
        'Cada família de companheiro reforça um atributo: Slime defesa, Lobo iniciativa, Morcego mana.',
        'Ao chegar ao nível exigido, sua classe pode evoluir depois de uma prova.',
        'No Mercado você compra e vende itens com outros heróis.',
        'Entre para um clã: missões de guilda e guerras de clã rendem prêmios.',
        'As Catacumbas são uma masmorra perigosa: vá preparado.',
        'Fique de olho nos eventos do reino: invasões e chefes podem surgir no mapa.',
        'O céu de Eldora segue o relógio do seu celular: à noite, os vaga-lumes aparecem.'
    ];

    var reduz = function () {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    };

    var estilo = document.createElement('style');
    estilo.textContent = [
        '#tela-carregamento .loading-barra-fill{filter:hue-rotate(-50deg) saturate(1.35) brightness(1.08);}',
        '.eldora-dica{position:absolute;left:4%;right:4%;bottom:100%;margin-bottom:10px;padding:10px 14px 11px;',
        'background:linear-gradient(180deg,rgba(10,15,30,.78),rgba(10,15,30,.88));border:1px solid rgba(216,184,90,.55);',
        'border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.45);text-align:center;pointer-events:none;',
        'transition:opacity .35s ease;}',
        '.eldora-dica-titulo{font-family:Cinzel,Georgia,serif;font-size:11px;font-weight:700;letter-spacing:3px;',
        'color:#fbbf24;text-shadow:0 0 8px rgba(251,191,36,.45);margin-bottom:4px;}',
        '.eldora-dica-texto{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:13px;line-height:1.4;',
        'color:#f1ead7;text-shadow:0 1px 2px #000;min-height:2.8em;display:flex;align-items:center;justify-content:center;}',
        '@media (prefers-reduced-motion: reduce){.eldora-dica{transition:none;}}'
    ].join('');
    document.head.appendChild(estilo);

    var tela = null, caixa = null, texto = null, relogio = null, ultima = -1;

    function sortear() {
        var i;
        do { i = Math.floor(Math.random() * DICAS.length); } while (i === ultima && DICAS.length > 1);
        ultima = i;
        return DICAS[i];
    }

    function trocar() {
        if (!texto) return;
        var nova = sortear();
        if (reduz()) { texto.textContent = nova; return; }
        caixa.style.opacity = '0';
        setTimeout(function () { texto.textContent = nova; caixa.style.opacity = '1'; }, 350);
    }

    function visivel() {
        return !!(tela && tela.style.display !== 'none' && tela.style.opacity !== '0');
    }

    function sincronizar() {
        if (visivel()) {
            if (!relogio) {
                texto.textContent = sortear();
                caixa.style.opacity = '1';
                relogio = setInterval(trocar, 6000);
            }
        } else if (relogio) {
            clearInterval(relogio);
            relogio = null;
        }
    }

    function montar() {
        tela = document.getElementById('tela-carregamento');
        var barra = tela && tela.querySelector('.loading-barra-container');
        if (!barra || caixa) return;
        caixa = document.createElement('div');
        caixa.className = 'eldora-dica';
        caixa.setAttribute('role', 'status');
        caixa.setAttribute('aria-live', 'polite');
        var titulo = document.createElement('div');
        titulo.className = 'eldora-dica-titulo';
        titulo.textContent = 'DICA';
        texto = document.createElement('div');
        texto.className = 'eldora-dica-texto';
        caixa.appendChild(titulo);
        caixa.appendChild(texto);
        barra.appendChild(caixa);
        // A tela abre e fecha mexendo no style (início do jogo e troca de região).
        new MutationObserver(sincronizar).observe(tela, { attributes: true, attributeFilter: ['style'] });
        sincronizar();
    }

    window.EldoraDicasCarregamento = { dicas: DICAS, trocar: trocar };
    if (document.getElementById('tela-carregamento')) montar();
    else document.addEventListener('DOMContentLoaded', montar);
})();
