// =====================================================================
// TELA DE EVOLUÇÃO DE CLASSE (PROVA DO GUARDIÃO)
// Mostra a próxima ascensão: nível pedido, etapas e o custo de cada uma,
// o que a ascensão dá e o guardião da prova. Toda regra fica no servidor:
// esta tela só mostra os dados de /api/personagem/evolucao e envia os
// pedidos (pagar etapa, enfrentar o guardião, concluir a ascensão).
// =====================================================================
(function () {
    'use strict';

    const meuId = () => localStorage.getItem('jogadorEldoraID') || '';
    const reduz = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const num = n => Number(n || 0).toLocaleString('pt-BR');

    let dados = null;
    let ocupado = false;
    let confirmando = null; // id da etapa esperando o segundo toque
    let lutaDaProva = false;

    async function cabecalhos() {
        if (window.portalSessionHeaders) return window.portalSessionHeaders({ 'Content-Type': 'application/json' });
        return { 'Content-Type': 'application/json' };
    }

    function estilos() {
        if (document.getElementById('estilo-evolucao')) return;
        const s = document.createElement('style');
        s.id = 'estilo-evolucao';
        s.textContent = `
#evolucao-tela{position:fixed;inset:0;z-index:100040;background:radial-gradient(ellipse at 50% 0,#2e1458,#06030e 60%);
  overflow-y:auto;-webkit-overflow-scrolling:touch;color:#ede9fe;font-family:inherit;}
#evolucao-tela .ev-caixa{width:min(100%,460px);margin:0 auto;box-sizing:border-box;padding:14px 12px 28px;}
#evolucao-tela .ev-topo{display:flex;align-items:center;gap:8px;margin-bottom:10px;}
#evolucao-tela .ev-topo h2{flex:1;margin:0;font-family:'Cinzel',serif;font-size:18px;letter-spacing:1px;color:#facc15;text-align:center;}
#evolucao-tela .ev-fechar{width:40px;height:40px;border-radius:50%;border:1px solid rgba(250,204,21,.5);background:rgba(15,10,30,.8);color:#facc15;font-size:18px;cursor:pointer;}
#evolucao-tela .ev-caminho{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;margin:2px 0 6px;font-weight:800;}
#evolucao-tela .ev-classe{padding:5px 10px;border-radius:999px;border:1px solid rgba(196,181,253,.45);background:rgba(30,16,56,.8);font-size:13px;}
#evolucao-tela .ev-classe.nova{border-color:#facc15;color:#fde68a;box-shadow:0 0 12px rgba(250,204,21,.35);}
#evolucao-tela .ev-seta{color:#facc15;font-size:18px;}
#evolucao-tela .ev-sub{text-align:center;font-size:12.5px;color:#c4b5fd;margin:0 0 12px;line-height:1.4;}
#evolucao-tela .ev-chip{display:inline-block;margin:0 3px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;border:1px solid #475569;}
#evolucao-tela .ev-chip.ok{border-color:#22c55e;color:#86efac;}
#evolucao-tela .ev-chip.falta{border-color:#ef4444;color:#fca5a5;}
#evolucao-tela section{background:linear-gradient(180deg,rgba(24,14,44,.92),rgba(12,8,24,.92));border:1px solid rgba(139,92,246,.4);border-radius:14px;padding:12px;margin-bottom:12px;}
#evolucao-tela section h3{margin:0 0 8px;font-size:12px;letter-spacing:1.5px;color:#a78bfa;text-transform:uppercase;}
#evolucao-tela .ev-guardiao{display:flex;gap:12px;align-items:center;}
#evolucao-tela .ev-guardiao-arte{width:112px;height:112px;flex:none;border-radius:12px;background:radial-gradient(circle at 50% 70%,rgba(168,85,247,.35),rgba(10,6,20,.9));
  display:flex;align-items:flex-end;justify-content:center;overflow:hidden;border:1px solid rgba(250,204,21,.35);}
#evolucao-tela .ev-guardiao-arte img{max-width:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 0 8px rgba(168,85,247,.6));}
#evolucao-tela .ev-guardiao h4{margin:0 0 6px;font-size:16px;color:#fde68a;font-family:'Cinzel',serif;}
#evolucao-tela .ev-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}
#evolucao-tela .ev-stat{background:rgba(255,255,255,.05);border-radius:8px;padding:5px 4px;text-align:center;font-size:11px;color:#c4b5fd;}
#evolucao-tela .ev-stat b{display:block;font-size:14px;color:#f5f3ff;font-variant-numeric:tabular-nums;}
#evolucao-tela .ev-aviso{font-size:11.5px;color:#a5b4fc;margin-top:8px;line-height:1.4;}
#evolucao-tela .ev-hab{background:rgba(250,204,21,.07);border:1px solid rgba(250,204,21,.3);border-radius:10px;padding:8px;margin-bottom:8px;font-size:12.5px;line-height:1.4;}
#evolucao-tela .ev-hab b{color:#fde68a;}
#evolucao-tela table{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums;}
#evolucao-tela td{padding:4px 2px;border-bottom:1px solid rgba(255,255,255,.06);}
#evolucao-tela td:nth-child(2),#evolucao-tela td:nth-child(3){text-align:right;}
#evolucao-tela td.mais{color:#86efac;font-weight:800;}
#evolucao-tela td.menos{color:#fca5a5;font-weight:800;}
#evolucao-tela .ev-etapa{border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:9px;margin-bottom:8px;background:rgba(255,255,255,.03);}
#evolucao-tela .ev-etapa.feita{border-color:rgba(34,197,94,.45);background:rgba(34,197,94,.06);}
#evolucao-tela .ev-etapa.travada{opacity:.6;}
#evolucao-tela .ev-etapa-titulo{display:flex;justify-content:space-between;align-items:center;gap:6px;font-weight:800;font-size:13px;margin-bottom:6px;}
#evolucao-tela .ev-custos{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;}
#evolucao-tela .ev-custo{font-size:11.5px;padding:3px 7px;border-radius:8px;background:rgba(15,23,42,.8);border:1px solid #334155;}
#evolucao-tela .ev-custo.falta{border-color:#ef4444;color:#fecaca;}
#evolucao-tela .ev-custo.ok{border-color:#16a34a;color:#bbf7d0;}
#evolucao-tela button.ev-btn{width:100%;min-height:44px;border-radius:11px;border:1px solid rgba(196,181,253,.5);background:rgba(30,20,60,.9);color:#ede9fe;font-weight:800;font-size:14px;cursor:pointer;}
#evolucao-tela button.ev-btn.pagar{background:linear-gradient(180deg,#7c3aed,#5b21b6);color:#fff;}
#evolucao-tela button.ev-btn.confirmar{background:linear-gradient(180deg,#f59e0b,#b45309);color:#fff;border-color:#fde68a;}
#evolucao-tela button.ev-btn.lutar{background:linear-gradient(180deg,#dc2626,#7f1d1d);color:#fff;border-color:#fca5a5;font-size:15px;min-height:50px;}
#evolucao-tela button.ev-btn.concluir{background:linear-gradient(180deg,#facc15,#b45309);color:#1c1003;border-color:#fef3c7;font-size:15px;min-height:50px;}
#evolucao-tela button.ev-btn:disabled{opacity:.45;cursor:default;}
#evolucao-tela .ev-msg{min-height:18px;text-align:center;font-size:12.5px;margin:8px 0 0;color:#fca5a5;}
#evolucao-tela .ev-msg.ok{color:#86efac;}
#evolucao-tela .ev-vazio{text-align:center;padding:30px 10px;font-size:14px;color:#c4b5fd;line-height:1.5;}
#evolucao-tela .ev-acao{position:sticky;bottom:0;padding:10px 0 4px;background:linear-gradient(180deg,rgba(6,3,14,0),rgba(6,3,14,.95) 35%);}
.evolucao-brilho{position:fixed;inset:0;z-index:100060;pointer-events:none;background:radial-gradient(circle,rgba(253,230,138,.9),rgba(250,204,21,.35) 35%,rgba(0,0,0,0) 70%);}
.perfil-v2-evoluir{display:inline-flex;align-items:center;gap:4px;margin-top:6px;padding:4px 10px;border-radius:999px;border:1px solid #facc15;
  background:linear-gradient(180deg,rgba(124,58,237,.9),rgba(76,29,149,.9));color:#fde68a;font-weight:800;font-size:11px;letter-spacing:.5px;cursor:pointer;}
.perfil-v2-evoluir.pronta{box-shadow:0 0 10px rgba(250,204,21,.7);}`;
        document.head.appendChild(s);
    }

    function tela() {
        estilos();
        let t = document.getElementById('evolucao-tela');
        if (!t) {
            t = document.createElement('div');
            t.id = 'evolucao-tela';
            t.setAttribute('role', 'dialog');
            t.setAttribute('aria-label', 'Evolução de classe');
            document.body.appendChild(t);
        }
        return t;
    }

    function fechar() {
        const t = document.getElementById('evolucao-tela');
        if (t) t.remove();
    }

    function mensagem(texto, ok) {
        const m = document.querySelector('#evolucao-tela .ev-msg');
        if (!m) return;
        m.textContent = texto || '';
        m.classList.toggle('ok', !!ok);
    }

    function htmlGuardiao(g, nivelOk, etapasOk, prova) {
        if (!g) return '';
        const venceu = prova && prova.status === 'won';
        return `<section aria-label="Guardião da prova">
            <h3>⚔️ Guardião da prova</h3>
            <div class="ev-guardiao">
                <div class="ev-guardiao-arte"><img src="${esc(g.imagem)}" alt="${esc(g.nome)}" loading="lazy" onerror="this.style.display='none'"></div>
                <div style="flex:1;min-width:0">
                    <h4>${esc(g.nome)}</h4>
                    <div class="ev-stats">
                        <div class="ev-stat">Vida<b>${num(g.vida)}</b></div>
                        <div class="ev-stat">Ataque<b>${num(g.ataque)}</b></div>
                        <div class="ev-stat">Defesa<b>${num(g.defesa)}</b></div>
                    </div>
                </div>
            </div>
            <div class="ev-aviso">${venceu ? '✅ Você venceu o guardião. Conclua a ascensão abaixo.'
                : 'Vença o guardião para concluir a ascensão. Perder não custa nada: ele volta inteiro e você pode tentar de novo, sem pagar outra vez.'}
                ${!etapasOk ? '<br>🔒 Pague todas as etapas para liberar a luta.' : ''}${!nivelOk ? '<br>🔒 Falta nível para enfrentá-lo.' : ''}</div>
        </section>`;
    }

    function htmlGanhos(d) {
        const habs = (d.habilidades || []).map(h => `<div class="ev-hab"><b>✨ ${esc(h.nome)}</b>${h.descricao ? `<br>${esc(h.descricao)}` : ''}</div>`).join('');
        const linhas = (d.atributos || []).map(a => {
            const dif = a.depois - a.antes;
            const cls = dif > 0 ? 'mais' : dif < 0 ? 'menos' : '';
            return `<tr><td>${esc(a.nome)}</td><td>${num(a.antes)}</td><td class="${cls}">${num(a.depois)}${dif ? ` (${dif > 0 ? '+' : ''}${num(dif)})` : ''}</td></tr>`;
        }).join('');
        return `<section aria-label="O que a ascensão dá">
            <h3>🎁 O que você ganha</h3>
            ${habs || '<div class="ev-aviso">Nenhuma habilidade nova nesta ascensão.</div>'}
            ${linhas ? `<table><tr><td style="color:#a78bfa">Atributo</td><td style="color:#a78bfa">Hoje</td><td style="color:#a78bfa">Depois</td></tr>${linhas}</table>` : ''}
        </section>`;
    }

    function htmlEtapas(d, nivelOk) {
        const etapas = d.etapas || [];
        if (!etapas.length) return '';
        const itens = etapas.map((e, i) => {
            const feita = e.status === 'complete';
            const travada = e.status === 'locked';
            const custos = (e.itens || []).map(c => `<span class="ev-custo ${feita ? '' : c.tem >= c.qtd ? 'ok' : 'falta'}">${esc(c.emoji)} ${esc(c.nome)} ${feita ? c.qtd : `${num(Math.min(c.tem, c.qtd))}/${num(c.qtd)}`}</span>`).join('')
                + (e.ouro ? `<span class="ev-custo ${feita ? '' : d.ouro >= e.ouro ? 'ok' : 'falta'}">🪙 ${num(e.ouro)}</span>` : '');
            let botao = '';
            if (feita) botao = '';
            else if (travada) botao = '<button class="ev-btn" type="button" disabled>🔒 Conclua a etapa anterior</button>';
            else if (!nivelOk) botao = `<button class="ev-btn" type="button" disabled>🔒 Requer nível ${d.proxima.nivel_minimo}</button>`;
            else if (!e.pode_pagar) botao = '<button class="ev-btn" type="button" disabled>Faltam materiais ou ouro</button>';
            else if (confirmando === e.id) botao = `<button class="ev-btn confirmar" type="button" data-etapa="${esc(e.id)}">Confirmar: pagar esta etapa</button>`;
            else botao = `<button class="ev-btn pagar" type="button" data-etapa="${esc(e.id)}">Pagar etapa</button>`;
            return `<div class="ev-etapa ${feita ? 'feita' : travada ? 'travada' : ''}">
                <div class="ev-etapa-titulo"><span>${i + 1}. ${esc(e.desc)}</span><span>${feita ? '✅' : travada ? '🔒' : '⏳'}</span></div>
                <div class="ev-custos">${custos}</div>${botao}</div>`;
        }).join('');
        return `<section aria-label="Etapas da ascensão"><h3>📜 Etapas da ascensão</h3>${itens}
            <div class="ev-aviso">Cada etapa é paga uma vez só. Os materiais caem de monstros e chefes; o ouro sai da sua bolsa.</div></section>`;
    }

    function render() {
        const t = tela();
        const d = dados || {};
        const topo = `<div class="ev-topo"><span style="width:40px"></span><h2>EVOLUÇÃO DE CLASSE</h2><button class="ev-fechar" type="button" aria-label="Fechar">✕</button></div>`;
        if (!d.proxima) {
            const texto = d.status === 'max_tier'
                ? `👑 ${esc(d.classe_nome)} já é o auge da sua linhagem.`
                : esc(d.mensagem || 'Nenhuma evolução disponível para a sua classe agora.');
            t.innerHTML = `<div class="ev-caixa">${topo}<div class="ev-vazio">${texto}</div></div>`;
            ligar(t);
            return;
        }
        const p = d.proxima;
        const nivelOk = d.nivel >= p.nivel_minimo;
        const etapasOk = !!d.etapas_concluidas;
        const venceu = d.prova && d.prova.status === 'won';
        let acao;
        if (venceu) acao = `<button class="ev-btn concluir" type="button" data-acao="concluir">✨ Concluir ascensão</button>`;
        else acao = `<button class="ev-btn lutar" type="button" data-acao="lutar" ${nivelOk && etapasOk && d.guardiao && d.guardiao.existe ? '' : 'disabled'}>⚔️ Enfrentar o guardião</button>`;
        t.innerHTML = `<div class="ev-caixa">${topo}
            <div class="ev-caminho"><span class="ev-classe">${esc(d.classe_nome)}</span><span class="ev-seta" aria-hidden="true">➜</span><span class="ev-classe nova">${esc(p.nome)}</span></div>
            <p class="ev-sub">Ascensão ${p.tier ? `T${p.tier}` : ''} · ${esc(p.descricao)}<br>
                <span class="ev-chip ${nivelOk ? 'ok' : 'falta'}">Nível ${d.nivel}/${p.nivel_minimo}</span>
                <span class="ev-chip ${etapasOk ? 'ok' : 'falta'}">Etapas ${(d.etapas || []).filter(e => e.status === 'complete').length}/${(d.etapas || []).length}</span>
                <span class="ev-chip ${venceu ? 'ok' : 'falta'}">Guardião ${venceu ? 'vencido' : 'pendente'}</span></p>
            ${htmlGuardiao(d.guardiao, nivelOk, etapasOk, d.prova)}
            ${htmlGanhos(d)}
            ${htmlEtapas(d, nivelOk)}
            <div class="ev-acao">${acao}<p class="ev-msg" role="status" aria-live="polite"></p></div>
        </div>`;
        ligar(t);
    }

    function ligar(t) {
        t.querySelector('.ev-fechar')?.addEventListener('click', fechar);
        t.querySelectorAll('[data-etapa]').forEach(b => b.addEventListener('click', () => pagarEtapa(b.dataset.etapa)));
        t.querySelector('[data-acao="lutar"]')?.addEventListener('click', enfrentar);
        t.querySelector('[data-acao="concluir"]')?.addEventListener('click', concluir);
    }

    async function carregar() {
        const r = await fetch(`/api/personagem/evolucao/${encodeURIComponent(meuId())}`, { credentials: 'same-origin', cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.sucesso) throw new Error(j.erro || 'Não foi possível carregar a evolução.');
        dados = j.painel || { status: j.status, mensagem: j.mensagem, classe_nome: j.classe };
    }

    async function abrir() {
        const t = tela();
        t.innerHTML = '<div class="ev-caixa"><div class="ev-vazio">Consultando os antigos registros… ⏳</div></div>';
        try {
            await carregar();
            confirmando = null;
            render();
        } catch (e) {
            t.innerHTML = `<div class="ev-caixa"><div class="ev-topo"><span style="width:40px"></span><h2>EVOLUÇÃO DE CLASSE</h2><button class="ev-fechar" type="button" aria-label="Fechar">✕</button></div><div class="ev-vazio">${esc(e.message)}</div></div>`;
            ligar(t);
        }
    }

    async function pagarEtapa(id) {
        if (ocupado) return;
        if (confirmando !== id) { confirmando = id; render(); return; }
        ocupado = true;
        try {
            const r = await fetch('/api/personagem/evolucao/etapa', {
                method: 'POST', credentials: 'same-origin', headers: await cabecalhos(),
                body: JSON.stringify({ user_id: meuId(), node_id: id })
            });
            const j = await r.json().catch(() => ({}));
            confirmando = null;
            await carregar();
            render();
            mensagem(j.sucesso ? (j.mensagem || 'Etapa concluída!') : (j.erro || j.mensagem || 'Não foi possível pagar.'), j.sucesso);
        } catch (e) {
            mensagem('Sem conexão. Tente de novo.');
        } finally { ocupado = false; }
    }

    async function enfrentar() {
        if (ocupado) return;
        ocupado = true;
        const botao = document.querySelector('#evolucao-tela [data-acao="lutar"]');
        if (botao) botao.disabled = true;
        try {
            const r = await fetch('/api/personagem/evolucao/prova', {
                method: 'POST', credentials: 'same-origin', headers: await cabecalhos(),
                body: JSON.stringify({ user_id: meuId() })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || !j.sucesso) { mensagem(j.erro || 'Não foi possível abrir a prova.'); if (botao) botao.disabled = false; return; }
            fechar();
            lutaDaProva = true;
            if (typeof window.iniciarCacadaApp === 'function') {
                window.iniciarCacadaApp(j.spawn_id, { mobData: { evolution_trial: true, monster_id: dados?.guardiao?.id } });
            }
        } catch (e) {
            mensagem('Sem conexão. Tente de novo.');
            if (botao) botao.disabled = false;
        } finally { ocupado = false; }
    }

    async function concluir() {
        if (ocupado || !dados || !dados.proxima) return;
        ocupado = true;
        const botao = document.querySelector('#evolucao-tela [data-acao="concluir"]');
        if (botao) botao.disabled = true;
        try {
            const r = await fetch('/api/personagem/evolucao/finalizar', {
                method: 'POST', credentials: 'same-origin', headers: await cabecalhos(),
                body: JSON.stringify({ user_id: meuId(), target_class: dados.proxima.para })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || !j.sucesso) { mensagem(j.erro || j.mensagem || 'Não foi possível concluir.'); if (botao) botao.disabled = false; return; }
            if (!reduz()) {
                const b = document.createElement('div');
                b.className = 'evolucao-brilho';
                document.body.appendChild(b);
                b.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 1400 }).finished.then(() => b.remove(), () => b.remove());
            }
            const nome = dados.proxima.nome;
            fechar();
            if (window.alertaEldora) window.alertaEldora('Ascensão concluída!', j.mensagem || `Você agora é ${nome}.`, 'sucesso');
            if (typeof window.carregarMeuPerfil === 'function') window.carregarMeuPerfil();
            else if (typeof carregarMeuPerfil === 'function') carregarMeuPerfil();
        } catch (e) {
            mensagem('Sem conexão. Tente de novo.');
            if (botao) botao.disabled = false;
        } finally { ocupado = false; }
    }

    // Ao sair da arena da prova, a tela de evolução volta com o resultado.
    let emCombateAntes = false;
    setInterval(() => {
        const emCombate = !!window.combateAbertoBloqueandoMapa;
        if (lutaDaProva && emCombateAntes && !emCombate) { lutaDaProva = false; abrir(); }
        emCombateAntes = emCombate;
    }, 700);

    window.Evolucao = { abrir, fechar };
})();
