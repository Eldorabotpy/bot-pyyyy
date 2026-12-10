const NOMES_REGIOES = {
    "reino_eldora": "Capital do Reino",
    "pradaria_inicial": "Pradaria Inicial",
    "floresta_sombria": "Floresta Sombria",
    "pedreira_granito": "Pedreira de Granito",
    "campos_linho": "Campos de Linho",
    "pico_grifo": "Pico do Grifo",
    "mina_ferro": "Mina de Ferro",
    "forja_abandonada": "Forja Abandonada",
    "pantano_maldito": "Pântano Maldito",
    "deserto_ancestral": "Deserto Ancestral",
    "picos_gelados": "Picos Gelados"
};

// 👇 COLOQUE OS LINKS DAS SUAS IMAGENS AQUI 👇
const IMAGENS_DAS_REGIOES = {
    "reino_eldora": "https://github.com/user-attachments/assets/a9d487d1-8d12-4dcf-8681-0c7fd4ef8d98",
    "pradaria_inicial": "https://github.com/user-attachments/assets/04217592-0102-4e08-ae26-99a4d6aca905",
    "floresta_sombria": "https://github.com/user-attachments/assets/70a315c5-15c2-4277-af98-1ee79c7dc5a8", 
    "pedreira_granito": "https://github.com/user-attachments/assets/76e836d2-3a23-4564-9810-678408c520b9",
    "campos_linho": "https://github.com/user-attachments/assets/24ced0e5-ab12-4a60-9962-c7efed362de5",
    "pico_grifo": "https://github.com/user-attachments/assets/1978a416-381b-4dda-a819-bd3eaf23c894",
    "mina_ferro": "https://github.com/user-attachments/assets/f3652694-9788-4676-bec1-2415b45be939",
    "forja_abandonada": "https://github.com/user-attachments/assets/4aa66f7c-25eb-4b85-a060-24598520d049",
    "pantano_maldito": "https://github.com/user-attachments/assets/28fb041c-7ec1-4d69-9d26-3b3001f1eb8e",
    "deserto_ancestral": "https://github.com/user-attachments/assets/bbb9415b-c709-430b-9994-ff0d1dbfe58d",
    "picos_gelados": "https://github.com/user-attachments/assets/18a87067-9158-4304-a9a7-3b71a8977263"
};

const COORDENADAS_MAPA = {
    "reino_eldora": { top: 48, left: 50 },
    "pradaria_inicial": { top: 33, left: 62 },
    "floresta_sombria": { top: 25, left: 82 },
    "pedreira_granito": { top: 45, left: 85 },
    "campos_linho": { top: 58, left: 78 },
    "pico_grifo": { top: 72, left: 75 },
    "mina_ferro": { top: 82, left: 58 },
    "forja_abandonada": { top: 78, left: 35 },
    "pantano_maldito": { top: 60, left: 20 },
    "deserto_ancestral": { top: 32, left: 22 },
    "picos_gelados": { top: 15, left: 50 }
};

const CONEXOES_MAPA = {
    "reino_eldora": ["pradaria_inicial", "pedreira_granito", "forja_abandonada", "deserto_ancestral"],
    "pradaria_inicial": ["reino_eldora", "floresta_sombria", "picos_gelados"],
    "floresta_sombria": ["pradaria_inicial", "pantano_maldito"],
    "pedreira_granito": ["reino_eldora", "campos_linho"],
    "campos_linho": ["pedreira_granito", "pico_grifo"],
    "pico_grifo": ["campos_linho", "mina_ferro"],
    "mina_ferro": ["pico_grifo", "forja_abandonada"],
    "forja_abandonada": ["reino_eldora", "mina_ferro", "pantano_maldito"],
    "pantano_maldito": ["floresta_sombria", "forja_abandonada", "deserto_ancestral"],
    "deserto_ancestral": ["pantano_maldito", "picos_gelados", "reino_eldora"],
    "picos_gelados": ["deserto_ancestral", "pradaria_inicial"]
};

let _intervaloViagem = null;
window.dadosViagemAtual = {};

function exibirAlertaCustom(titulo, mensagem, isSuccess=true) {
    const corBase = isSuccess ? '#2ecc71' : '#e74c3c';
    const icone = isSuccess ? '✨' : '❌';
    
    const modalHtml = `
    <div id="modal-alerta" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center; backdrop-filter: blur(3px);">
        <div style="background: linear-gradient(180deg, #1e293b, #0f172a); border: 2px solid ${corBase}; border-radius: 16px; padding: 20px; width: 75%; max-width: 280px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.8), inset 0 0 15px rgba(${isSuccess ? '46,204,113' : '231,76,60'}, 0.2);">
            <h3 style="color: ${corBase}; margin: 0 0 10px 0; font-size: 1.2em; text-transform: uppercase; letter-spacing: 1px;">${icone} ${titulo}</h3>
            <p style="color: #cbd5e1; margin: 0 0 20px 0; font-size: 0.95em; line-height: 1.4;">${mensagem}</p>
            <button onclick="document.getElementById('modal-alerta').remove()" style="width: 100%; padding: 10px; background: ${corBase}; border: none; color: #000; border-radius: 8px; cursor: pointer; font-weight: 800; font-size: 1em; text-transform: uppercase;">Entendido</button>
        </div>
    </div>`;
    
    const m = document.getElementById('modal-alerta');
    if(m) m.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function confirmarViagemMapa(destino) {
    const ehVip = window.dadosViagemAtual.vip;
    const nome = NOMES_REGIOES[destino] || destino;
    const titulo = ehVip ? '🌌 Portal Místico' : '🗺️ Jornada Longa';
    const corBorda = ehVip ? '#8b5cf6' : '#f39c12';
    const corBotao = ehVip ? 'linear-gradient(90deg, #8b5cf6, #6d28d9)' : 'linear-gradient(90deg, #f59e0b, #d97706)';
    
    const msg = ehVip 
        ? `Usar magia arcana para abrir um portal direto para <b>${nome}</b>?`
        : `Deseja seguir pela estrada até <b>${nome}</b>?<br><span style="font-size:0.8em; color:#94a3b8; display:block; margin-top:8px;">⏳ A viagem levará 6 minutos.</span>`;

    const modalHtml = `
    <div id="modal-viagem" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center; backdrop-filter: blur(3px);">
        <div style="background: linear-gradient(180deg, #1e293b, #0f172a); border: 2px solid ${corBorda}; border-radius: 16px; padding: 20px; width: 75%; max-width: 280px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.8), 0 0 20px rgba(${ehVip ? '139,92,246' : '243,156,18'}, 0.3);">
            <h3 style="color: ${corBorda}; margin: 0 0 10px 0; font-size: 1.2em; text-transform: uppercase; letter-spacing: 1px; text-shadow: 0 0 8px ${corBorda};">${titulo}</h3>
            <p style="color: #e2e8f0; margin: 0 0 20px 0; font-size: 0.95em; line-height: 1.4;">${msg}</p>
            <div style="display: flex; gap: 10px;">
                <button onclick="document.getElementById('modal-viagem').remove()" style="flex: 1; padding: 10px; background: #0f172a; border: 1px solid #334155; color: #94a3b8; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 0.9em;">Cancelar</button>
                <button onclick="document.getElementById('modal-viagem').remove(); iniciarViagemServidor('${destino}');" style="flex: 1.2; padding: 10px; background: ${corBotao}; border: none; color: white; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 0.95em; box-shadow: 0 4px 10px rgba(0,0,0,0.3);">Viajar</button>
            </div>
        </div>
    </div>`;
    
    const m = document.getElementById('modal-viagem');
    if(m) m.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function carregarReino() {
    const conteudo = document.getElementById('aba-reino');
    const charId = localStorage.getItem("jogadorEldoraID");

    if (!charId) return;

    conteudo.innerHTML = '<p style="text-align: center; color: #888; padding: 40px;">Conectando ao reino... 🐎</p>';

    try {
        const resposta = await fetch(`/api/personagem/${charId}`);
        const p = await resposta.json();
        
        if (p.erro) {
            conteudo.innerHTML = `<p style="color: #e74c3c; text-align: center; padding: 40px;">${p.erro}</p>`;
            return;
        }

        p.local_atual = p.local_atual || "reino_eldora";
        p.estado = p.estado || { action: "idle" };

        // 1. Verifica se está viajando no mapa
        if (p.estado.action === 'travel') {
            abrirMapaEldora();
            return;
        }

        // 👇 ADICIONE ISTO AQUI: Verifica se a internet caiu no meio do Auto-Hunt 👇
        if (p.estado.action === 'auto_hunting') {
            const dataFim = new Date(p.estado.finish_time);
            const qtd = p.estado.details.hunt_count || 10;
            const regiao = p.estado.details.region || p.local_atual;
            
            // Reabre a tela travada do cronômetro!
            mostrarTelaAutoHunt(dataFim, qtd, regiao);
            return;
        }
        // 👆 ================================================================ 👆

        if (p.local_atual === "reino_eldora") {
            renderizarCidade(conteudo, p);
        } else {
            renderizarSelva(conteudo, p);
        }

    } catch (e) {
        conteudo.innerHTML = '<p style="color: red; text-align: center; padding: 40px;">Erro de conexão com os servidores do Reino.</p>';
    }
}

function renderizarCidade(conteudo, p) {
    const imgCidade = IMAGENS_DAS_REGIOES["reino_eldora"] || "/static/regions/reino_eldora.jpg";
    
    conteudo.innerHTML = `
        <div class="home-banner" style="border-color: #f39c12; margin-bottom: 15px; border-radius: 12px; overflow: hidden; position: relative;">
            <img src="${imgCidade}" onerror="this.src='https://placehold.co/600x600/111/333?text=A+Capital+de+Eldora'" style="width: 100%; aspect-ratio: 1 / 1; display: block; object-fit: cover;">
            <div style="position: absolute; bottom: 0; left: 0; width: 100%; height: 35%; background: linear-gradient(to bottom, transparent, rgba(0,0,0,0.9));"></div>
            <div style="position: absolute; bottom: 15px; width: 100%; text-align: center;">
                <h2 style="color: #f8fafc; margin: 0 0 5px 0; font-size: 1.6em; text-shadow: 2px 2px 5px #000;">A Capital</h2>
                <p style="color: #f39c12; font-size: 0.9em; font-weight: bold; margin: 0; text-shadow: 1px 1px 3px #000;">O coração do mundo.</p>
            </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px;">
            <button onclick="abrirMapaEldora()" style="background: #1e293b; border: 1px solid #334155; border-bottom: 3px solid #22c55e; padding: 15px; border-radius: 10px; cursor: pointer; display: flex; flex-direction: column; align-items: center; transition: 0.2s;">
                <span style="font-size: 2em; margin-bottom: 5px;">🗺️</span>
                <strong style="color: #f8fafc; font-size: 0.95em;">Viajar / Mapa</strong>
            </button>
            <button onclick="typeof abrirMercado === 'function' ? abrirMercado() : navegarMenuHeroi('aba-wiki')" style="background: #1e293b; border: 1px solid #334155; border-bottom: 3px solid #f59e0b; padding: 15px; border-radius: 10px; cursor: pointer; display: flex; flex-direction: column; align-items: center;">
                <span style="font-size: 2em; margin-bottom: 5px;">🏪</span><strong style="color: #f8fafc; font-size: 0.95em;">Mercado</strong>
            </button>
            <button onclick="typeof window.abrirColiseuPvP === 'function' ? window.abrirColiseuPvP() : exibirAlertaCustom('Coliseu', 'Abra o Jogo para acessar o Coliseu.', true)" style="background: #1e293b; border: 1px solid #334155; border-bottom: 3px solid #ef4444; padding: 15px; border-radius: 10px; cursor: pointer; display: flex; flex-direction: column; align-items: center;">
                <span style="font-size: 2em; margin-bottom: 5px;">⚔️</span><strong style="color: #f8fafc; font-size: 0.95em;">Coliseu PvP</strong>
            </button>
            <button onclick="navegarMenuHeroi('aba-perfil')" style="background: #1e293b; border: 1px solid #334155; border-bottom: 3px solid #8b5cf6; padding: 15px; border-radius: 10px; cursor: pointer; display: flex; flex-direction: column; align-items: center;">
                <span style="font-size: 2em; margin-bottom: 5px;">👤</span><strong style="color: #f8fafc; font-size: 0.95em;">Meu Herói</strong>
            </button>
        </div>
    `;
}

function renderizarSelva(conteudo, p) {
    const nomeRegiao = NOMES_REGIOES[p.local_atual] || "Terras Selvagens";
    const imagemLink = IMAGENS_DAS_REGIOES[p.local_atual] || ''; 
    
    // 👇 ISSO AQUI GERA A FOTO EXATA DA SUA CLASSE PARA A TELA DE COMBATE! 👇
    const classeFormatada = (p.classe || 'aventureiro').toLowerCase().replace(/ /g, '_');
    const playerAvatar = `/static/classes/${classeFormatada}.png`;
    
    conteudo.innerHTML = `
        <div class="home-banner" style="border-color: #2ecc71; margin-bottom: 15px; position: relative; border-radius: 12px; overflow: hidden;">
            <img src="${imagemLink}" onerror="this.src='https://placehold.co/600x600/111/333?text=${nomeRegiao}'" style="width: 100%; aspect-ratio: 1 / 1; display: block; object-fit: cover;">
            <div style="position: absolute; bottom: 0; left: 0; width: 100%; height: 35%; background: linear-gradient(to bottom, transparent, rgba(0,0,0,0.95));"></div>
            <div style="position: absolute; bottom: 12px; left: 15px;">
                <h3 style="color: #fff; margin: 0; font-size: 1.4em; text-shadow: 2px 2px 5px #000;">📍 ${nomeRegiao}</h3>
                <p style="color: #2ecc71; margin: 0; font-size: 0.9em; font-weight: bold; text-shadow: 1px 1px 3px #000;">Área de Exploração</p>
            </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
            <button onclick="iniciarCacadaApp()" style="background: linear-gradient(180deg, #1e293b, #0f172a); border: 1px solid #334155; border-bottom: 3px solid #e74c3c; padding: 12px; border-radius: 8px; cursor: pointer; color: white; font-weight: bold; font-size: 1.05em; display: flex; align-items: center; justify-content: center; gap: 8px;">
                <span style="font-size: 1.2em;">⚔️</span> Caçar
            </button>
            <button id="btn-calabouco" onclick="tentarAbrirCalabouco()" style="background: linear-gradient(180deg, #1e293b, #0f172a); border: 1px solid #334155; border-bottom: 3px solid #9b59b6; padding: 12px; border-radius: 8px; cursor: pointer; color: white; font-weight: bold; font-size: 1.05em; display: flex; align-items: center; justify-content: center; gap: 8px;">
                <span style="font-size: 1.2em;">🏰</span> Calabouço
            </button>
        </div>

        <div id="painel-auto-cacada" style="background: linear-gradient(135deg, #0f172a, #1e293b); border: 1px solid #334155; border-bottom: 3px solid #3b82f6; border-radius: 10px; padding: 14px; margin-bottom: 10px;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px;">
                <span style="font-size: 1.4em;">🤖</span>
                <div>
                    <strong style="color: #e2e8f0; font-size: 0.95em; display: block;">Caçada Automática</strong>
                    <span style="color: #64748b; font-size: 0.75em;">Premium · Caça e coleta sozinho</span>
                </div>
            </div>
            <div style="display: flex; gap: 6px; margin-bottom: 10px;" id="opcoes-auto-cacada">
                <button onclick="selecionarQtdCacada(this, 10)" data-qtd="10" class="btn-qtd-cacada" style="flex:1; background:#1e293b; border:1px solid #334155; border-bottom:2px solid #3b82f6; padding:8px 4px; border-radius:6px; color:#cbd5e1; font-weight:bold; font-size:0.85em; cursor:pointer; transition:0.15s;">10×<br><span style="font-size:0.75em; color:#64748b;">5 min</span></button>
                <button onclick="selecionarQtdCacada(this, 25)" data-qtd="25" class="btn-qtd-cacada" style="flex:1; background:#1e293b; border:1px solid #334155; border-bottom:2px solid #8b5cf6; padding:8px 4px; border-radius:6px; color:#cbd5e1; font-weight:bold; font-size:0.85em; cursor:pointer; transition:0.15s;">25×<br><span style="font-size:0.75em; color:#64748b;">12 min</span></button>
                <button onclick="selecionarQtdCacada(this, 35)" data-qtd="35" class="btn-qtd-cacada" style="flex:1; background:#1e293b; border:1px solid #334155; border-bottom:2px solid #f59e0b; padding:8px 4px; border-radius:6px; color:#cbd5e1; font-weight:bold; font-size:0.85em; cursor:pointer; transition:0.15s;">35×<br><span style="font-size:0.75em; color:#64748b;">17 min</span></button>
            </div>
            <div id="previa-cacada" style="background: rgba(0,0,0,0.3); border-radius:6px; padding:8px; margin-bottom:10px; font-size:0.82em; color:#94a3b8; display:none;">
                <span id="previa-xp"></span> &nbsp;·&nbsp; <span id="previa-gold"></span>
            </div>
            <button id="btn-iniciar-cacada" onclick="iniciarCacadaAutomatica()" style="width:100%; background:linear-gradient(135deg,#1d4ed8,#1e40af); border:none; border-bottom:3px solid #60a5fa; padding:10px; border-radius:8px; color:#fff; font-weight:bold; font-size:0.9em; cursor:pointer; display:none;">⚡ Iniciar Caçada Automática</button>
            <p id="aviso-sem-premium" style="margin:0; color:#64748b; font-size:0.8em; text-align:center; display:none;">👑 Exclusivo do <strong style="color:#f59e0b;">Eldora Premium</strong></p>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px;">
            <button onclick="abrirMapaEldora()" style="background: #1e293b; border: 1px solid #334155; padding: 10px; border-radius: 6px; color: #94a3b8; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;">🗺️ Mapa</button>
            <button onclick="exibirAlertaCustom('Info', 'Use a aba Wiki para estudar os monstros.', true)" style="background: #1e293b; border: 1px solid #334155; padding: 10px; border-radius: 6px; color: #94a3b8; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;">ℹ️ Info</button>
        </div>
    `;
    // Verifica Premium para mostrar ou travar o painel de caçada
    carregarPainelAutoCacada(p.local_atual || 'pradaria_inicial');
}

// ==================================================
// 🤖 CAÇADA AUTOMÁTICA — SELEÇÃO E CONTROLE
// ==================================================
let _qtdCacadaSelecionada = 0;
const _PREVIA_REGIOES = {
    pradaria_inicial:  { xp: 12, gold: 7  },
    floresta_sombria:  { xp: 16, gold: 3  },
    pedreira_granito:  { xp: 15, gold: 1  },
    campos_linho:      { xp: 18, gold: 1  },
    pico_grifo:        { xp: 20, gold: 1  },
    mina_ferro:        { xp: 22, gold: 1  },
    dungeon_01:        { xp: 24, gold: 10 },
};

function selecionarQtdCacada(btn, qtd) {
    _qtdCacadaSelecionada = qtd;
    document.querySelectorAll('.btn-qtd-cacada').forEach(b => {
        b.style.opacity = '0.55';
        b.style.transform = 'scale(1)';
    });
    btn.style.opacity = '1';
    btn.style.transform = 'scale(1.07)';

    const previaDIV = document.getElementById('previa-cacada');
    const previaXP  = document.getElementById('previa-xp');
    const previaGold = document.getElementById('previa-gold');
    const btnIniciar = document.getElementById('btn-iniciar-cacada');
    if (!previaDIV) return;

    // Pega a região da URL ou da última carregada
    const regiao = window._regiaoAtualReinoCaçada || 'pradaria_inicial';
    const avg = _PREVIA_REGIOES[regiao] || { xp: 15, gold: 3 };
    const minXP  = Math.round(avg.xp * qtd * 0.85);
    const maxXP  = Math.round(avg.xp * qtd * 1.15);
    const minG   = Math.round(avg.gold * qtd * 0.85);
    const maxG   = Math.round(avg.gold * qtd * 1.15);

    previaXP.textContent  = `✨ ${minXP}–${maxXP} XP`;
    previaGold.textContent = `💰 ${minG}–${maxG} ouro`;
    previaDIV.style.display = 'block';
    if (btnIniciar) btnIniciar.style.display = 'block';
}

async function iniciarCacadaAutomatica() {
    const charId = localStorage.getItem("jogadorEldoraID");
    if (!charId || !_qtdCacadaSelecionada) return;

    const btn = document.getElementById('btn-iniciar-cacada');
    if (btn) { btn.disabled = true; btn.textContent = 'Preparando...'; }

    try {
        const res = await fetch('/api/autohunt/iniciar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: charId, quantidade: _qtdCacadaSelecionada }),
        });
        const dados = await res.json();
        if (dados.erro) {
            exibirAlertaCustom('Aviso', dados.erro, false);
            if (btn) { btn.disabled = false; btn.textContent = '⚡ Iniciar Caçada Automática'; }
            return;
        }
        mostrarTelaAutoHunt(new Date(dados.finish_time), dados.quantidade, dados.regiao);
    } catch (e) {
        exibirAlertaCustom('Erro', 'Falha de conexão com o servidor.', false);
        if (btn) { btn.disabled = false; btn.textContent = '⚡ Iniciar Caçada Automática'; }
    }
}

async function tentarAbrirCalabouco() {
    const charId = localStorage.getItem("jogadorEldoraID");
    if (!charId) return;
    try {
        const res  = await fetch(`/api/personagem/${charId}`);
        const p    = await res.json();
        const loc  = p.local_atual || '';
        // Catacumbas do Rei Caído ficam acessíveis a partir da floresta ou da Capital
        if (['floresta_sombria', 'dungeon_01', 'capital_eldora'].includes(loc)) {
            exibirAlertaCustom('Catacumbas', 'Entre no Jogo e procure a entrada das Catacumbas no mapa da Floresta Sombria.', true);
        } else {
            exibirAlertaCustom('Calabouço', 'Viaje para a Floresta Sombria para acessar as Catacumbas do Rei Caído.', true);
        }
    } catch {
        exibirAlertaCustom('Calabouço', 'Viaje para a Floresta Sombria para acessar as Catacumbas do Rei Caído.', true);
    }
}

async function carregarPainelAutoCacada(regiao) {
    window._regiaoAtualReinoCaçada = regiao;
    const charId = localStorage.getItem("jogadorEldoraID");
    if (!charId) return;
    try {
        const res   = await fetch(`/api/premium/catalogo/${encodeURIComponent(charId)}?t=${Date.now()}`, { cache: 'no-store' });
        const dados = await res.json();
        const temPremium = res.ok && dados.success && dados.eldora_premium?.ativo === true && dados.premium?.auto_cacada === true;
        const aviso   = document.getElementById('aviso-sem-premium');
        const opcoes  = document.getElementById('opcoes-auto-cacada');
        if (temPremium) {
            if (aviso)  aviso.style.display  = 'none';
            if (opcoes) opcoes.style.display = 'flex';
        } else {
            if (aviso)  aviso.style.display  = 'block';
            if (opcoes) opcoes.style.display = 'none';
        }
    } catch { /* silently */ }
}

async function abrirMapaEldora() {
    const conteudo = document.getElementById('aba-reino');
    const charId = localStorage.getItem("jogadorEldoraID");

    conteudo.innerHTML = '<p style="text-align: center; color: #888; padding: 40px;">Abrindo pergaminho... 🗺️</p>';

    try {
        const resposta = await fetch(`/api/personagem/${charId}`);
        const p = await resposta.json();
        if (p.erro) return;

        p.local_atual = p.local_atual || "reino_eldora";
        p.tier = p.tier || "free";
        p.estado = p.estado || { action: "idle" };

        let ehVIP = ["lenda", "vip", "premium", "admin"].includes(p.tier);
        window.dadosViagemAtual = { local: p.local_atual, vip: ehVIP };
        
        let infoPainel = '';
        let pinosHtml = '';

        if (p.estado && p.estado.action === 'travel') {
            const dataFim = new Date(p.estado.finish_time);
            const destinoNome = NOMES_REGIOES[p.estado.details.destination] || "Região Desconhecida";
            
            infoPainel = `
                <style>
                    @keyframes pulseRing { 0% { transform: scale(0.9); opacity: 1; } 100% { transform: scale(1.3); opacity: 0; } }
                    @keyframes spin { 100% { transform: rotate(360deg); } }
                </style>
                <div style="background: linear-gradient(180deg, #0f172a, #020617); border: 2px solid #f39c12; border-radius: 12px; padding: 25px 15px; text-align: center; margin-bottom: 15px; box-shadow: 0 8px 20px rgba(0,0,0,0.6);">
                    <h3 style="color: #f39c12; margin: 0 0 5px 0; text-transform: uppercase; letter-spacing: 1px;">🐎 Na Estrada</h3>
                    <p style="color: #94a3b8; font-size: 0.9em; margin: 0 0 20px 0;">Caminhando para <b>${destinoNome}</b></p>
                    
                    <div style="position: relative; width: 60px; height: 60px; margin: 0 auto 20px auto;">
                        <div style="position: absolute; top:0; left:0; width:100%; height:100%; border-radius:50%; border: 3px dashed #f59e0b; animation: spin 4s linear infinite;"></div>
                        <div style="position: absolute; top:0; left:0; width:100%; height:100%; border-radius:50%; border: 3px solid #d97706; animation: pulseRing 1.5s ease-out infinite;"></div>
                        <div style="position: absolute; top:50%; left:50%; transform: translate(-50%, -50%); font-size: 1.5em;">🏇</div>
                    </div>
                    
                    <div style="font-size: 2.8em; color: #fff; font-weight: 800; font-family: monospace; text-shadow: 0 0 10px rgba(243,156,18,0.8);" id="timer-viagem">00:00</div>
                </div>
            `;
            iniciarCronometroViagem(dataFim);

            let coord = COORDENADAS_MAPA[p.estado.details.destination];
            if(coord) pinosHtml += `<div class="map-pin accessible" style="top: ${coord.top}%; left: ${coord.left}%;"></div>`;

        } else {
            let locaisPossiveis = ehVIP ? Object.keys(NOMES_REGIOES).filter(r => r !== p.local_atual) : (CONEXOES_MAPA[p.local_atual] || []);

            for (const regiaoId in COORDENADAS_MAPA) {
                let coord = COORDENADAS_MAPA[regiaoId];
                let classePino = 'map-pin';
                let cliqueAcao = `exibirAlertaCustom('Distante', 'Você precisa viajar para uma região vizinha primeiro.', false)`;

                if (regiaoId === p.local_atual) {
                    classePino += ' current';
                    cliqueAcao = `exibirAlertaCustom('Local Atual', 'Você já está acampado aqui.', true)`;
                } else if (locaisPossiveis.includes(regiaoId)) {
                    classePino += ' accessible';
                    cliqueAcao = `confirmarViagemMapa('${regiaoId}')`;
                }

                pinosHtml += `<div class="${classePino}" style="top: ${coord.top}%; left: ${coord.left}%;" onclick="${cliqueAcao}"><div class="map-pin-label">${NOMES_REGIOES[regiaoId]}</div></div>`;
            }

            infoPainel = `
                <div style="background: #020617; padding: 15px; border-radius: 12px; margin-bottom: 15px; border: 1px solid #1e293b; box-shadow: 0 4px 10px rgba(0,0,0,0.5);">
                    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #1e293b; padding-bottom: 8px; margin-bottom: 8px;">
                        <span style="color: #94a3b8; font-size: 0.85em; font-weight: bold; text-transform: uppercase;">Você está em:</span>
                        <strong style="color: #f1c40f; font-size: 1.1em;">📍 ${NOMES_REGIOES[p.local_atual] || p.local_atual}</strong>
                    </div>
                    <div style="font-size: 0.8em; color: #cbd5e1; display: flex; flex-direction: column; gap: 4px;">
                        <div><span style="display:inline-block; width:10px; height:10px; background:#2ecc71; border-radius:50%; margin-right:5px; box-shadow: 0 0 5px #2ecc71;"></span> <span style="color:#2ecc71; font-weight:bold;">Verde:</span> Clique para viajar (${ehVIP ? 'Portal Instantâneo' : 'Caminhada 6 min'})</div>
                        <div><span style="display:inline-block; width:10px; height:10px; background:#e74c3c; border-radius:50%; margin-right:5px;"></span> <span style="color:#e74c3c; font-weight:bold;">Vermelho:</span> Muito distante / Bloqueado</div>
                    </div>
                </div>
            `;
        }

        const LINK_IMAGEM_GITHUB = 'https://github.com/user-attachments/assets/0d242135-57d0-4435-9251-d48acbd5deba'; 

        conteudo.innerHTML = `
            ${infoPainel}
            <div class="map-container" style="border: 2px solid ${p.estado && p.estado.action === 'travel' ? '#f39c12' : '#334155'}; transition: 0.3s;">
                <img src="${LINK_IMAGEM_GITHUB}" style="width: 100%; display: block;">
                ${pinosHtml}
            </div>
            <button onclick="carregarReino()" style="width: 100%; background: #0f172a; padding: 14px; border: 1px solid #334155; color: #cbd5e1; border-radius: 8px; font-weight: bold; font-size: 1em; margin-top: 10px; cursor: pointer;">⬅️ Voltar para a Região</button>
        `;

    } catch (e) {
        conteudo.innerHTML = '<p style="color: red; text-align: center;">Erro ao carregar o mapa.</p>';
    }
}

async function iniciarViagemServidor(destino) {
    const charId = localStorage.getItem("jogadorEldoraID");
    try {
        const res = await fetch('/api/viajar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: charId, destino: destino })
        });
        const dados = await res.json();
        
        if (dados.erro) { 
            exibirAlertaCustom("Magia Falhou", dados.erro, false); 
            return; 
        }

        if (dados.is_vip) {
            exibirAlertaCustom("Portal Aberto!", `A magia te transportou para ${NOMES_REGIOES[destino]}!`, true);
            carregarReino(); 
        } else {
            abrirMapaEldora(); 
        }
    } catch(e) {
        exibirAlertaCustom("Erro Obscuro", "Não foi possível conjurar a magia de viagem.", false);
    }
}

let _intervaloAutoHunt = null;

async function acionarAutoHuntApp(quantidade) {
    // Redireciona para o novo sistema de seleção
    _qtdCacadaSelecionada = quantidade;
    const btn = document.querySelector(`.btn-qtd-cacada[data-qtd="${quantidade}"]`);
    if (btn) selecionarQtdCacada(btn, quantidade);
    await iniciarCacadaAutomatica();
}

// NOVA TELA DE AUTO-HUNT COM O VISUAL DA SUA IMAGEM
// NOVA TELA DE AUTO-HUNT COM ANIMAÇÕES EXTERNAS E BARRA DE PROGRESSO
function mostrarTelaAutoHunt(dataFim, quantidade, regiaoChave) {
    const conteudo = document.getElementById('aba-reino');
    const nomeRegiao = NOMES_REGIOES[regiaoChave] || "Selva Fechada";
    
    // Calcula o tempo total para a barra de progresso (30s por mob)
    const tempoTotalMS = (quantidade * 30) * 1000;
    
    conteudo.innerHTML = `
        <div class="autohunt-container">
            <div class="autohunt-mist"></div>
            <div class="firefly ff-1"></div>
            <div class="firefly ff-2"></div>
            <div class="firefly ff-3"></div>
            <div class="firefly ff-4"></div>

            <div class="autohunt-content">
                <h2 style="color: #e2e8f0; margin: 0 0 15px 0; font-size: 1.1em; text-transform: uppercase; letter-spacing: 1px; text-shadow: 2px 2px 4px rgba(0,0,0,0.8);">
                    MUNDO DE ELDORA<br><span style="font-size: 0.8em; color: #94a3b8;">${nomeRegiao}</span>
                </h2>
                
                <hr style="border-color: #243621; margin-bottom: 20px;">

                <div style="font-size: 2em; margin-bottom: 15px;">
                    ⚔️ <span class="neon-text" style="font-size: 0.8em; font-weight: 900; letter-spacing: 2px; vertical-align: middle;">AUTO-HUNT</span> 🛡️
                </div>
                
                <div style="background: rgba(0, 0, 0, 0.4); border: 1px solid #1a2e1d; padding: 15px; border-radius: 8px; display: inline-block; width: 100%; max-width: 320px; margin-bottom: 25px; box-sizing: border-box;">
                    <p style="margin: 0 0 12px 0; color: #cbd5e1; font-weight: 700; font-size: 0.95em; text-transform: uppercase;">
                        Estado: <span class="neon-text">Em Caça</span> <span class="combat-pulse">❤️🔥</span>
                    </p>
                    <p style="margin: 0 0 12px 0; color: #cbd5e1; font-weight: 700; font-size: 0.95em; text-transform: uppercase;">
                        Tempo Restante: <strong id="timer-autohunt" class="neon-text" style="font-family: monospace; font-size: 1.2em;">--:--</strong>
                    </p>
                    <p style="margin: 0; color: #cbd5e1; font-weight: 700; font-size: 0.9em; text-transform: uppercase;">
                        Matando ${quantidade || 'Vários'} Monstros
                    </p>
                    
                    <div class="ah-progress-bg">
                        <div id="ah-barra" class="ah-progress-fill"></div>
                    </div>
                </div>
                
                <div style="display: flex; flex-direction: column; gap: 12px;">
                    <button onclick="exibirAlertaCustom('Em breve', 'O sistema de pular tempo usando Gemas será liberado em breve!', false)" style="background: linear-gradient(180deg, #166534 0%, #14532d 100%); border: 2px solid #22c55e; padding: 12px; border-radius: 8px; color: #f0fdf4; font-weight: 800; font-size: 0.85em; text-transform: uppercase; cursor: pointer; box-shadow: 0 4px 10px rgba(0,0,0,0.5);">
                        Concluir Caça Manualmente<br>
                        <span style="font-size: 0.8em; color: #86efac; font-weight: normal;">(Pagar Taxa)</span>
                    </button>
                    
                    <button onclick="cancelarAutoCacada()" style="background: linear-gradient(180deg, #451a03 0%, #290f02 100%); border: 2px solid #b45309; padding: 12px; border-radius: 8px; color: #ffedd5; font-weight: 800; font-size: 0.9em; text-transform: uppercase; cursor: pointer; box-shadow: 0 4px 10px rgba(0,0,0,0.5);">
                        Cancelar Caça
                    </button>
                </div>
            </div>
        </div>
    `;

    // Lógica do Cronômetro e da Barra de Progresso
    if (_intervaloAutoHunt) clearInterval(_intervaloAutoHunt);
    
    _intervaloAutoHunt = setInterval(() => {
        const timerVisor = document.getElementById("timer-autohunt");
        const barraVisor = document.getElementById("ah-barra");
        
        if(!timerVisor) { clearInterval(_intervaloAutoHunt); return; }

        const diffMS = dataFim - new Date();

        if (diffMS <= 0) {
            clearInterval(_intervaloAutoHunt);
            timerVisor.innerHTML = "00:00";
            if(barraVisor) barraVisor.style.width = "100%";
            finalizarAutoHuntApp(); 
            return;
        }

        // Atualiza os Textos
        const m = Math.floor((diffMS / 1000) / 60).toString().padStart(2, '0');
        const s = Math.floor((diffMS / 1000) % 60).toString().padStart(2, '0');
        timerVisor.innerHTML = `${m}:${s}`;
        
        // Atualiza a Barra Verde de Progresso
        if(barraVisor) {
            const progressoAtual = Math.max(0, tempoTotalMS - diffMS);
            let porcentagem = (progressoAtual / tempoTotalMS) * 100;
            
            // 👇 TRAVA DE SEGURANÇA: Nunca deixa a barra passar do limite! 👇
            if (porcentagem > 100) porcentagem = 100; 
            
            barraVisor.style.width = `${porcentagem}%`;
        }

    }, 1000);
}

async function cancelarAutoCacada() {
    const charId = localStorage.getItem("jogadorEldoraID");
    if (!charId) return;
    if (!confirm('Cancelar a caçada? Você não receberá nenhuma recompensa.')) return;
    try {
        await fetch('/api/autohunt/cancelar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: charId }),
        });
    } catch {}
    if (_intervaloAutoHunt) { clearInterval(_intervaloAutoHunt); _intervaloAutoHunt = null; }
    carregarReino();
}

async function finalizarAutoHuntApp() {
    const charId = localStorage.getItem("jogadorEldoraID");
    document.getElementById("timer-autohunt").innerHTML = "Coletando...";
    
    try {
        const res = await fetch('/api/autohunt/finalizar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: charId })
        });
        const dados = await res.json();

        if (dados.erro) {
            exibirAlertaCustom("Aviso", dados.erro, false);
            carregarReino();
            return;
        }

        // Monta os itens saqueados bonitinhos
        let itensSaqueados = dados.items.length > 0 ? dados.items.join(', ') : 'Nenhum item dropado.';

        const relatorioHtml = `
            <div style="text-align: left;">
                <p style="color: #e2e8f0; margin-bottom: 10px;">A carnificina terminou! Aqui está o que você conseguiu:</p>
                <div style="background: #020617; padding: 10px; border-radius: 6px; border: 1px solid #334155;">
                    <span style="color: #2ecc71; display: block; margin-bottom: 5px;">✨ <b>XP Ganho:</b> +${dados.xp}</span>
                    <span style="color: #f1c40f; display: block; margin-bottom: 5px;">💰 <b>Ouro:</b> +${dados.gold}</span>
                    <span style="color: #9b59b6; display: block;">🎒 <b>Loot:</b> ${itensSaqueados}</span>
                </div>
            </div>
        `;

        exibirAlertaCustom("Relatório da Caçada", relatorioHtml, true);
        carregarReino(); // Volta para a selva

    } catch (e) {
        exibirAlertaCustom("Erro", "Os monstros roubaram seu loot no caminho de volta.", false);
        carregarReino();
    }
}

function iniciarCronometroViagem(dataFim) {
    if (_intervaloViagem) clearInterval(_intervaloViagem);
    
    _intervaloViagem = setInterval(() => {
        const elementoTimer = document.getElementById("timer-viagem");
        if(!elementoTimer) { clearInterval(_intervaloViagem); return; } 

        const diffMS = dataFim - new Date();

        if (diffMS <= 0) {
            clearInterval(_intervaloViagem);
            elementoTimer.innerHTML = "Chegou!";
            elementoTimer.style.color = "#2ecc71";
            
            const charId = localStorage.getItem("jogadorEldoraID");
            fetch('/api/finalizar_viagem', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: charId })
            }).then(() => {
                setTimeout(() => {
                    exibirAlertaCustom("Jornada Concluída!", "Você chegou ao seu destino a salvo.", true);
                    carregarReino(); 
                }, 1000); 
            });
            return;
        }

        const m = Math.floor((diffMS / 1000) / 60).toString().padStart(2, '0');
        const s = Math.floor((diffMS / 1000) % 60).toString().padStart(2, '0');
        elementoTimer.innerHTML = `${m}:${s}`;
    }, 1000);
}