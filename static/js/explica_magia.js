// Explicação das magias: cartão com o que a habilidade faz, custo, recarga,
// dano, duração e o que ela consome, nos números da raridade do jogador.
// Usado no Grimório (perfil) e na tela de Magias do combate.
(function () {
    const NOMES_RARIDADE = { comum: 'Comum', incomum: 'Incomum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', mitica: 'Mítica' };
    const CORES_RARIDADE = { comum: '#cbd5e1', incomum: '#22c55e', rara: '#3b82f6', epica: '#c084fc', lendaria: '#facc15', mitica: '#f472b6' };
    const TIPOS = { active: 'Ativa', passive: 'Passiva', support: 'Suporte' };

    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function num(v) {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
    }

    function pct(v) {
        return `${Math.round(num(v) * 100)}%`;
    }

    // Raridade que o jogador tem dessa habilidade.
    function raridadeDe(skillId, perfil) {
        const p = perfil || window.perfilDadosGlobais || {};
        const fontes = [window._skillsPossuidasTemp, p.skills_desbloqueadas, p.skills];
        for (const f of fontes) {
            const inst = f && f[skillId];
            if (inst && typeof inst === 'object' && inst.rarity) {
                const r = String(inst.rarity).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
                if (NOMES_RARIDADE[r]) return r;
            }
        }
        return 'comum';
    }

    function nivelDe(skillId, perfil) {
        const p = perfil || window.perfilDadosGlobais || {};
        const fontes = [window._skillsPossuidasTemp, p.skills_desbloqueadas, p.skills];
        for (const f of fontes) {
            const inst = f && f[skillId];
            if (inst && typeof inst === 'object' && inst.level) return Math.max(1, num(inst.level));
        }
        return 1;
    }

    function dadosRaridade(info, raridade) {
        const efeitos = (info && info.rarity_effects) || {};
        const chave = raridade === 'mitica' ? 'lendaria' : raridade; // mítica usa a lendária até ter efeitos próprios
        return efeitos[chave] || efeitos.comum || {};
    }

    // Mana e recarga já na raridade do jogador (o combate e o Grimório usam isto).
    function custos(info, raridade) {
        const r = dadosRaridade(info, raridade);
        const ef = r.effects || {};
        return {
            mana: num(r.mana_cost ?? r.mp_cost ?? (info || {}).mana_cost ?? (info || {}).mp_cost ?? 0),
            recarga: num(ef.cooldown_turns ?? (info || {}).cooldown_turns ?? 0),
            hpPct: num(r.hp_cost_percent || 0),
        };
    }

    // Troca siglas da tabela por palavras do jogo.
    function textoSimples(t) {
        let s = String(t || '');
        // O prefixo "Lendária (CD 3, Mana 20):" vira linha própria no cartão.
        s = s.replace(/^\s*(Comum|Épica|Epica|Lendária|Lendaria|Passiva)\s*(\([^)]*\))?\s*:\s*/i, '');
        s = s.replace(/^\s*(CD\s*\d+[^:]*):\s*/i, '');
        const trocas = [
            [/Acumula (\d+)x/gi, 'acumula até $1 vezes'],
            [/'Ignore Death'/g, "'Ignorar a Morte'"],
            [/\bbuffs?\b/g, 'bônus'],
            [/\bskill\b/gi, 'habilidade'],
            [/\bRed\.\s*/g, 'redução '],
            [/\bM\.Ataque\b/g, 'Ataque Mágico'],
            [/\bBoss\b/g, 'chefe'],
            [/'efeitos negativos'/g, 'efeitos negativos'],
            [/(\d+(?:[.,]\d+)?)x\s*Dano/gi, (m, n) => `${Math.round(parseFloat(n.replace(',', '.')) * 100)}% de dano`],
            [/Dano\s*(\d+(?:[.,]\d+)?)x/gi, (m, n) => `dano de ${Math.round(parseFloat(n.replace(',', '.')) * 100)}%`],
            [/\((\d+(?:[.,]\d+)?)x\)/g, (m, n) => `(${Math.round(parseFloat(n.replace(',', '.')) * 100)}% de dano)`],
            [/(\d+(?:[.,]\d+)?)x\b/g, (m, n) => `${Math.round(parseFloat(n.replace(',', '.')) * 100)}%`],
            [/\bAoE\b/g, 'em área'],
            [/\bStun\b/gi, 'atordoar'],
            [/\bSlow\b/gi, 'lentidão'],
            [/\bDodge\b/gi, 'esquiva'],
            [/\bM\.Atk\b/g, 'Ataque Mágico'],
            [/\bM\.Def\b/g, 'Defesa Mágica'],
            [/\bM\.RES\b/gi, 'Resistência Mágica'],
            [/\bATK\b|\bAtk\b/g, 'Ataque'],
            [/\bDEF\b/g, 'Defesa'],
            [/\bAgi\b/g, 'Agilidade'],
            [/\bIni\b/g, 'Iniciativa'],
            [/\bCrit\b/g, 'Crítico'],
            [/\bResists\b/g, 'Resistências'],
            [/\bResist\.\s*/g, 'Resistência '],
            [/\bRes\.\s*/g, 'Resistência '],
            [/\bPen\.\s*/g, 'Penetração de '],
            [/\bReg\.?\s/g, 'Regenera '],
            [/HP Máx\.?/g, 'HP máximo'],
            [/HP\/turno/g, 'HP por turno'],
            [/\bCDR\b/g, 'recarga mais rápida'],
            [/\bCooldown\b/gi, 'recarga'],
            [/\bCD\b/g, 'recarga'],
            [/\bdebuffs?\b/gi, 'efeitos negativos'],
            [/\bBuff\b/g, 'Bônus'],
            [/\bParty\b/gi, 'grupo'],
            [/\bSelf\b/g, 'em você'],
            [/\bBosses\b/g, 'chefes'],
            [/\((\d+)t\)/g, '($1 turnos)'],
            [/\b(\d+)t\b/g, '$1 turnos'],
            [/\bStatus\b/g, 'atributos'],
        ];
        for (const [re, por] of trocas) s = s.replace(re, por);
        s = s.replace(/\bM\.Ataque\b/g, 'Ataque Mágico').replace(/\bo recarga\b/g, 'a recarga')
            .replace(/'efeitos negativos'/g, 'efeitos negativos').replace(/\s{2,}/g, ' ').trim();
        return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
    }

    function quantoEctoplasma() {
        if (typeof window.contarEctoplasmaPerfil === 'function') return window.contarEctoplasmaPerfil();
        const p = window.perfilDadosGlobais || {};
        const inv = p.inventory || p.inventario || {};
        const e = inv && inv.ectoplasma;
        if (e && typeof e === 'object') return num(e.quantity ?? e.qtd ?? 0);
        return num(e || 0);
    }

    // Linhas do cartão, a partir dos efeitos da raridade do jogador.
    function linhas(skillId, info, raridade) {
        const r = dadosRaridade(info, raridade);
        const ef = r.effects || {};
        const c = custos(info, raridade);
        const tipo = (info || {}).type;
        const out = [];
        if (tipo !== 'passive') {
            if (c.mana) out.push(['💧', 'Mana', `${c.mana}`]);
            if (c.hpPct) out.push(['❤️', 'Custa HP', `${Math.round(c.hpPct * (c.hpPct <= 1 ? 100 : 1))}% do HP`]);
            out.push(['⏳', 'Recarga', c.recarga ? `${c.recarga} turno${c.recarga > 1 ? 's' : ''}` : 'nenhuma']);
        }
        if (ef.damage_multiplier) {
            const base = ef.damage_type === 'magic' ? 'Ataque Mágico' : 'Ataque';
            let dano = `${pct(ef.damage_multiplier)} do seu ${base}`;
            if (ef.multi_hit) dano += `, ${ef.multi_hit} golpes`;
            else if (ef.multi_hit_min && ef.multi_hit_max) dano += `, ${ef.multi_hit_min} a ${ef.multi_hit_max} golpes`;
            out.push(['⚔️', 'Dano', dano]);
        }
        if (ef.aoe) out.push(['🎯', 'Alvo', 'todos os inimigos']);
        if (ef.chance_to_stun) out.push(['💫', 'Atordoar', `${pct(ef.chance_to_stun)} de chance`]);
        if (ef.duration_turns) out.push(['⌛', 'Duração', `${ef.duration_turns} turno${ef.duration_turns > 1 ? 's' : ''}`]);
        if (ef.necro_praga) {
            const pr = ef.necro_praga;
            out.push(['☣️', 'Praga', `${pct(pr.scale || 0)} do Ataque Mágico por turno, por ${pr.turns || 4} turnos`]);
        }
        if (ef.summon_skeletons) {
            const s = ef.summon_skeletons;
            out.push(['💀', 'Legião', `até ${s.cap || 4} esqueletos; cada um causa ${pct(s.attack_scale || 0.18)} do Ataque Mágico`]);
            out.push(['👻', 'Consome', `1 Ectoplasma por esqueleto (o 1º de cada luta é grátis). Você tem ${quantoEctoplasma()}.`]);
            out.push(['🦴', 'Permanente', 'cada esqueleto tem vida própria (25% da sua) e fica com você entre as lutas, seguindo você no mapa']);
            out.push(['🛡️', 'Proteção', 'o esqueleto da frente apara metade de cada golpe do inimigo; com a vida em zero, ele se desfaz']);
            out.push(['⚰️', 'Derrota', 'se você cair, metade da legião se desfaz']);
            out.push(['✨', 'Restaurar', 'fora da luta, toque num esqueleto no mapa: 1 Ectoplasma devolve a vida cheia a um ferido']);
        }
        if (ef.corpse_explosion) out.push(['💥', 'Consome', 'esqueletos da sua legião']);
        return out;
    }

    function html(skillId, info, opcoes) {
        opcoes = opcoes || {};
        info = info || {};
        const raridade = opcoes.raridade || raridadeDe(skillId);
        const r = dadosRaridade(info, raridade);
        const nivel = opcoes.nivel || nivelDe(skillId);
        const nomeRar = NOMES_RARIDADE[raridade] || 'Comum';
        const corRar = CORES_RARIDADE[raridade] || '#cbd5e1';
        const tipo = TIPOS[info.type] || 'Habilidade';
        const oQueFaz = info.description || '';
        const detalhe = textoSimples(r.description || '');
        const itens = linhas(skillId, info, raridade).map(([ic, rot, val]) => `
            <li class="explica-magia-linha"><span class="explica-magia-ic" aria-hidden="true">${ic}</span><b>${esc(rot)}:</b> <span>${esc(val)}</span></li>`).join('');
        return `
            <div class="explica-magia">
                <div class="explica-magia-selos">
                    <span class="explica-magia-selo">${esc(tipo)}</span>
                    <span class="explica-magia-selo" style="color:${corRar};border-color:${corRar}">${esc(nomeRar)}</span>
                    <span class="explica-magia-selo">Nível ${nivel}${nivel > 1 ? ` · +${(nivel - 1) * 4}%` : ''}</span>
                </div>
                ${oQueFaz ? `<p class="explica-magia-texto">${esc(oQueFaz)}</p>` : ''}
                ${itens ? `<ul class="explica-magia-lista">${itens}</ul>` : ''}
                ${detalhe ? `<div class="explica-magia-rar"><b style="color:${corRar}">Na sua raridade (${esc(nomeRar)}):</b> ${esc(detalhe)}</div>` : ''}
            </div>`;
    }

    function estilos() {
        if (document.getElementById('explica-magia-css')) return;
        const st = document.createElement('style');
        st.id = 'explica-magia-css';
        st.textContent = `
.explica-magia{text-align:left;color:#e2e8f0;font-size:12.5px;line-height:1.4}
.explica-magia-selos{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}
.explica-magia-selo{border:1px solid #475569;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;color:#cbd5e1;background:rgba(15,23,42,.6)}
.explica-magia-texto{margin:0 0 8px;color:#f1f5f9}
.explica-magia-lista{list-style:none;margin:0 0 8px;padding:0;display:flex;flex-direction:column;gap:4px}
.explica-magia-linha{background:rgba(30,41,59,.7);border:1px solid #334155;border-radius:7px;padding:4px 7px}
.explica-magia-linha b{color:#a5b4fc;font-weight:700}
.explica-magia-ic{display:inline-block;width:18px}
.explica-magia-rar{background:rgba(88,28,135,.25);border:1px solid #6d28d9;border-radius:8px;padding:6px 8px;color:#ede9fe}
.explica-magia-fundo{position:absolute;inset:0;z-index:10001;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center}
.explica-magia-caixa{width:min(92vw,340px);max-height:84%;overflow:auto;background:linear-gradient(180deg,rgba(15,23,42,.98),rgba(2,6,23,.98));border:2px solid #8b5cf6;border-radius:12px;padding:14px;box-shadow:0 10px 30px rgba(0,0,0,.9)}
.explica-magia-topo{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.explica-magia-topo img{width:44px;height:44px;border-radius:8px;object-fit:cover;background:#000}
.explica-magia-topo h3{margin:0;color:#facc15;font-size:16px;font-family:'Cinzel',serif}
.explica-magia-botoes{display:flex;gap:8px;margin-top:12px}
.explica-magia-botoes button{flex:1;padding:9px;border-radius:9px;font-weight:800;font-size:13px;cursor:pointer;border:1px solid #475569;background:#1e293b;color:#e2e8f0}
.explica-magia-botoes button.usar{background:#6d28d9;border-color:#a78bfa;color:#fff}
.explica-magia-botoes button:disabled{opacity:.5;cursor:not-allowed}
.explica-magia-info{position:absolute;top:-6px;left:-6px;width:20px;height:20px;border-radius:50%;border:1px solid #fff;background:#0ea5e9;color:#fff;font-size:12px;font-weight:900;line-height:18px;text-align:center;z-index:11;box-shadow:0 0 5px #000;cursor:pointer;padding:0}
`;
        document.head.appendChild(st);
    }

    // Cartão sobre a arena do combate, com "Usar" e "Voltar".
    function abrirNoCombate(skillId, info, opcoes) {
        opcoes = opcoes || {};
        estilos();
        const arena = document.getElementById(opcoes.palco || 'combate-arena') || document.body;
        document.getElementById('explica-magia-combate')?.remove();
        const fundo = document.createElement('div');
        fundo.id = 'explica-magia-combate';
        fundo.className = 'explica-magia-fundo';
        const icone = (info && info.icon) || 'default_skill';
        const base = 'https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/sprites/skills/';
        fundo.innerHTML = `
            <div class="explica-magia-caixa" role="dialog" aria-label="Explicação da magia">
                <div class="explica-magia-topo">
                    <img src="${base}${esc(icone)}.png" onerror="this.onerror=null;this.src='${base}default_skill.png'" alt="">
                    <h3>${esc((info && (info.display_name || info.name)) || skillId)}</h3>
                </div>
                ${html(skillId, info, opcoes)}
                <div class="explica-magia-botoes">
                    <button type="button" class="voltar">Voltar</button>
                    ${opcoes.aoUsar ? `<button type="button" class="usar" ${opcoes.bloqueio ? 'disabled' : ''}>${esc(opcoes.bloqueio || 'Usar')}</button>` : ''}
                </div>
            </div>`;
        fundo.addEventListener('click', e => { if (e.target === fundo) fundo.remove(); });
        fundo.querySelector('.voltar').onclick = () => { fundo.remove(); if (opcoes.aoVoltar) opcoes.aoVoltar(); };
        const usar = fundo.querySelector('.usar');
        if (usar) usar.onclick = () => { fundo.remove(); opcoes.aoUsar(); };
        arena.appendChild(fundo);
    }

    window.ExplicaMagia = { html, custos, raridadeDe, nivelDe, textoSimples, abrirNoCombate, estilos };
})();
