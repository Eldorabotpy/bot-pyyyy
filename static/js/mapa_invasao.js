// ==========================================
// MOTOR DE INVASÕES E MONSTROS - MUNDO DE ELDORA
// ==========================================

// ==========================================
// VISUAL DA INVASÃO (estilos injetados uma vez)
// ==========================================
const SVG_INVASAO_ESCUDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 4 5.2v6.1c0 5 3.4 8.9 8 10.7 4.6-1.8 8-5.7 8-10.7V5.2z"/></svg>';
const SVG_INVASAO_ESPADAS = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l11 11M20 4 9 15"/><path d="M13 17l4 4M11 17l-4 4M15 15l3-3M9 15l-3-3"/></g></svg>';

function eldoraEstiloInvasao() {
    if (document.getElementById('estilo-invasao-eldora')) return;
    const estilo = document.createElement('style');
    estilo.id = 'estilo-invasao-eldora';
    estilo.textContent = `
.inv-painel{position:fixed;z-index:90;box-sizing:border-box;pointer-events:none;color:#f4ead2;padding:5px 9px 6px;
  border:1px solid rgba(202,138,4,.85);border-radius:10px;background:linear-gradient(180deg,rgba(46,9,14,.95),rgba(7,10,24,.95));
  box-shadow:0 4px 14px rgba(0,0,0,.55),inset 0 1px rgba(254,215,170,.08);font-family:'Segoe UI',Arial,sans-serif;}
.inv-topo{display:flex;align-items:center;justify-content:space-between;gap:6px;}
.inv-titulo{display:flex;align-items:center;gap:5px;min-width:0;color:#fcd34d;font:800 10px/1.15 Cinzel,Georgia,serif;letter-spacing:.7px;
  text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.inv-titulo svg{width:13px;height:13px;flex:none;color:#fbbf24;filter:drop-shadow(0 0 4px rgba(251,191,36,.5));}
.inv-tempo{flex:none;color:#fff;font:800 16px/1 'Segoe UI',Arial,sans-serif;font-variant-numeric:tabular-nums;text-shadow:0 0 8px rgba(248,113,113,.65);}
.inv-barra{height:4px;margin-top:5px;border-radius:3px;background:rgba(148,163,184,.2);overflow:hidden;}
.inv-barra i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#b91c1c,#f59e0b);transition:width 1s linear;}
.inv-dica{margin-top:4px;color:#cbd5e1;font:600 10px/1.25 'Segoe UI',Arial,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.inv-painel.estreito .inv-rotulo{display:none;}
.inv-painel.urgente{border-color:#f87171;animation:invPulso 1s ease-in-out infinite;}
.inv-painel.urgente .inv-tempo{color:#fecaca;}
.inv-painel.urgente .inv-dica{color:#fca5a5;}
@keyframes invPulso{0%,100%{box-shadow:0 4px 14px rgba(0,0,0,.55)}50%{box-shadow:0 4px 14px rgba(0,0,0,.55),0 0 16px rgba(239,68,68,.8)}}
.inv-frentes{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;}
.inv-frente{display:inline-flex;align-items:center;gap:4px;max-width:100%;box-sizing:border-box;padding:2px 7px 2px 5px;border-radius:999px;
  border:1px solid var(--c);background:rgba(15,23,42,.88);color:#e2e8f0;font:700 10px/1.25 'Segoe UI',Arial,sans-serif;white-space:nowrap;overflow:hidden;}
.inv-frente b{flex:none;width:7px;height:7px;border-radius:50%;background:var(--c);box-shadow:0 0 6px var(--c);}
.inv-frente span{overflow:hidden;text-overflow:ellipsis;}
.inv-frente em{font-style:normal;font-weight:800;color:var(--c);}
.inv-faixa{position:fixed;left:0;right:0;top:32%;z-index:20050;display:flex;justify-content:center;pointer-events:none;}
.inv-faixa > div{position:relative;box-sizing:border-box;width:94%;max-width:460px;padding:12px 18px 13px;text-align:center;
  background:linear-gradient(90deg,rgba(8,4,10,0),rgba(8,4,10,.93) 14%,rgba(8,4,10,.93) 86%,rgba(8,4,10,0));
  animation:invFaixa 3.2s cubic-bezier(.2,.8,.3,1) both;}
.inv-faixa > div::before,.inv-faixa > div::after{content:'';position:absolute;left:10%;right:10%;height:2px;background:linear-gradient(90deg,transparent,var(--cor),transparent);}
.inv-faixa > div::before{top:0}.inv-faixa > div::after{bottom:0}
.inv-faixa h3{margin:0;color:var(--cor);font:900 clamp(18px,5.6vw,26px)/1.15 Cinzel,Georgia,serif;letter-spacing:1px;text-shadow:0 0 14px var(--brilho),0 2px 0 #000;}
.inv-faixa p{margin:6px 0 0;color:#f1f5f9;font:600 12px/1.35 'Segoe UI',Arial,sans-serif;letter-spacing:.3px;text-shadow:0 1px 2px #000;}
@keyframes invFaixa{0%{opacity:0;transform:scaleX(.35)}12%{opacity:1;transform:scaleX(1.03)}18%{transform:scaleX(1)}84%{opacity:1;transform:scaleX(1)}100%{opacity:0;transform:scaleY(.5)}}
.inv-vinheta{position:fixed;inset:0;z-index:20040;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 42%,var(--v) 100%);
  animation:invVinheta 2.8s ease-out both;}
@keyframes invVinheta{0%{opacity:0}15%{opacity:1}100%{opacity:0}}
@media (prefers-reduced-motion: reduce){
  .inv-faixa > div{animation:invFade 3.2s both}
  .inv-vinheta{animation:invFade 2.8s both}
  .inv-painel.urgente{animation:none}
  .inv-barra i{transition:none}
}
@keyframes invFade{0%,100%{opacity:0}12%,85%{opacity:1}}`;
    document.head.appendChild(estilo);
}

function invasaoReduzMovimento() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function invasaoEscaparTexto(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function invasaoFormatarTempo(segundos) {
    const s = Math.max(0, Math.floor(Number(segundos) || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

class MotorDeInvasao {
    constructor(scene, socket) {
        this.scene = scene;
        this.socket = socket;
        this.monstrosNaTela = {};
        this.monstrosAguardandoTextura = new Map();
        this.texturasInvasaoCarregando = new Map();
        this.statusFrentesInvasao = null;
        this.avisoPreparacaoInvasao = null;
        this.timerAvisoPreparacaoInvasao = null;

        // 👇 CONECTANDO O NOVO ARQUIVO DE HUD 👇
        this.hud = new HudInvasao();

        this.iniciarEscutas();
        this.iniciarAtaqueDosMinions();
    }

    estaNaCapital() {
        const regiao =
            (this.scene?.regiaoAtual ||
            window.regiaoAtual ||
            localStorage.getItem("regiaoAtual") ||
            localStorage.getItem("eldora_lastRegiao") ||
            "").toLowerCase();

        return regiao.includes("capital");
    }

    estaNaTelaDoMapa() {
        return Boolean(document.querySelector("#aba-reino.active #game-container"));
    }

    observarTelaDoMapa() {
        const abaMapa = document.getElementById("aba-reino");
        if (!abaMapa || typeof MutationObserver === "undefined") return;

        this.observadorTelaMapa?.disconnect();
        this.observadorTelaMapa = new MutationObserver(() => {
            if (this.statusFrentesInvasao) {
                this.atualizarPainelFrentesInvasao(this.statusFrentesInvasao);
            } else {
                this.esconderPainelFrentesInvasao();
            }
            this.renderizarAvisoPreparacaoInvasao();
        });
        this.observadorTelaMapa.observe(abaMapa, {
            attributes: true,
            attributeFilter: ["class"]
        });

        this.scene?.events?.once?.("shutdown", () => {
            this.observadorTelaMapa?.disconnect();
            this.esconderAvisoPreparacaoInvasao();
        });
    }

    esconderPainelFrentesInvasao() {
        const painel = document.getElementById("painel-frentes-invasao");
        if (painel) painel.style.display = "none";
        if (!this.statusFrentesInvasao?.ativo && this.timerPainelInvasao) {
            clearInterval(this.timerPainelInvasao);
            this.timerPainelInvasao = null;
        }
    }

    mostrarAvisoPreparacaoInvasao(segundos) {
        const restante = Number(segundos);
        if (!Number.isFinite(restante) || restante <= 0) {
            this.esconderAvisoPreparacaoInvasao();
            return;
        }

        const anterior = this.avisoPreparacaoInvasao;
        this.avisoPreparacaoInvasao = {
            expiraEm: Date.now() + restante * 1000,
            // Duração total para a barra (no F5 só sabemos o que falta).
            total: Math.max(600, restante, anterior?.total || 0)
        };
        this.renderizarAvisoPreparacaoInvasao();

        if (this.timerAvisoPreparacaoInvasao) {
            clearInterval(this.timerAvisoPreparacaoInvasao);
        }
        this.timerAvisoPreparacaoInvasao = setInterval(
            () => this.renderizarAvisoPreparacaoInvasao(),
            1000
        );
    }

    // Encaixa o painel entre o HUD do herói (esquerda) e os botões (direita).
    // Em telas estreitas, desce para baixo do HUD ocupando a largura.
    posicionarPainelInvasao(painel) {
        if (!painel) return;
        const vw = window.innerWidth || document.documentElement.clientWidth || 390;
        const hud = document.getElementById('hud-moderno');
        const rHud = hud && hud.getClientRects().length > 0 ? hud.getBoundingClientRect() : null;
        const icones = ['btn-abrir-menu', 'btn-passe-mapa', 'btn-chat-mapa']
            .map(id => document.getElementById(id))
            .filter(el => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
            .map(el => el.getBoundingClientRect().left)
            .filter(x => x > vw / 2);
        const esquerda = rHud && rHud.width ? Math.round(rHud.right + 6) : 10;
        const direita = icones.length ? Math.round(Math.min(...icones) - 6) : vw - 10;
        let largura = Math.min(236, direita - esquerda);
        let left;
        let top;
        if (largura >= 150) {
            left = esquerda + Math.round((direita - esquerda - largura) / 2);
            top = 80;
        } else {
            largura = Math.min(320, vw - 20);
            left = Math.round((vw - largura) / 2);
            top = rHud ? Math.round(rHud.bottom + 6) : 78;
        }
        painel.style.left = left + 'px';
        painel.style.top = top + 'px';
        painel.style.width = largura + 'px';
        painel.classList.toggle('estreito', largura < 200);
    }

    renderizarAvisoPreparacaoInvasao() {
        if (!this.avisoPreparacaoInvasao) return;

        eldoraEstiloInvasao();
        const painelId = "aviso-preparacao-invasao";
        let painel = document.getElementById(painelId);
        if (!painel) {
            painel = document.createElement("div");
            painel.id = painelId;
            painel.className = "inv-painel";
            painel.setAttribute("role", "status");
            painel.innerHTML = `
                <div class="inv-topo">
                    <div class="inv-titulo">${SVG_INVASAO_ESCUDO}<span>Invasão em</span></div>
                    <div class="inv-tempo" id="aviso-invasao-contagem">10:00</div>
                </div>
                <div class="inv-barra"><i></i></div>
                <div class="inv-dica">Defenda a Capital!</div>`;
            document.body.appendChild(painel);
        }

        const restante = Math.ceil((this.avisoPreparacaoInvasao.expiraEm - Date.now()) / 1000);
        if (restante <= 0) {
            this.esconderAvisoPreparacaoInvasao();
            return;
        }

        if (!this.estaNaCapital() || !this.estaNaTelaDoMapa()) {
            painel.style.display = "none";
            return;
        }

        const total = Math.max(1, this.avisoPreparacaoInvasao.total || 600);
        const contador = painel.querySelector("#aviso-invasao-contagem");
        if (contador) contador.textContent = invasaoFormatarTempo(restante);
        const barra = painel.querySelector(".inv-barra i");
        if (barra) barra.style.width = Math.min(100, Math.max(0, (1 - restante / total) * 100)).toFixed(1) + "%";
        const urgente = restante <= 60;
        painel.classList.toggle("urgente", urgente);
        const dica = painel.querySelector(".inv-dica");
        if (dica) dica.textContent = urgente ? "Corra para os portões!" : "Defenda a Capital!";
        painel.style.display = "block";
        this.posicionarPainelInvasao(painel);
    }

    esconderAvisoPreparacaoInvasao() {
        this.avisoPreparacaoInvasao = null;
        if (this.timerAvisoPreparacaoInvasao) {
            clearInterval(this.timerAvisoPreparacaoInvasao);
            this.timerAvisoPreparacaoInvasao = null;
        }
        const painel = document.getElementById("aviso-preparacao-invasao");
        if (painel) painel.style.display = "none";
    }

    mostrarAvisoInvasao(texto, cor = "#facc15") {
        if (!this.scene || !this.scene.add || !this.scene.player) return;

        const aviso = this.scene.add.text(
            this.scene.player.x,
            this.scene.player.y - 55,
            texto,
            {
                fontSize: "12px",
                fontFamily: "Cinzel, Arial",
                color: cor,
                stroke: "#000",
                strokeThickness: 4,
                align: "center"
            }
        ).setOrigin(0.5).setDepth(5000);

        this.scene.tweens.add({
            targets: aviso,
            y: aviso.y - 25,
            alpha: 0,
            duration: 1800,
            onComplete: () => aviso.destroy()
        });
    }

    atualizarPainelFrentesInvasao(dados) {
        this.statusFrentesInvasao = dados && typeof dados === "object"
            ? { ...dados }
            : null;

        if (!dados || !dados.ativo || !this.estaNaCapital() || !this.estaNaTelaDoMapa()) {
            this.esconderPainelFrentesInvasao();
            return;
        }

        eldoraEstiloInvasao();
        let painel = document.getElementById("painel-frentes-invasao");

        if (!painel) {
            painel = document.createElement("div");
            painel.id = "painel-frentes-invasao";
            painel.className = "inv-painel";
            painel.setAttribute("role", "status");
            document.body.appendChild(painel);
        }

        const frentes = Array.isArray(dados.frentes) ? dados.frentes : [];
        const estados = {
            aberta: { cor: "#facc15", texto: "Aberta" },
            em_combate: { cor: "#38bdf8", texto: "Em luta" },
            defendida: { cor: "#4ade80", texto: "Defendida" },
            perdida: { cor: "#f87171", texto: "Caiu" }
        };
        const umaSo = frentes.length <= 1;
        const frentesHtml = frentes.map(f => {
            const estado = estados[String(f.status || "aberta")] || estados.aberta;
            const nome = String(f.nome || f.id || "Frente");
            // Com várias frentes, só o último nome (Sul, Leste...) para caber na linha.
            const nomeCurto = umaSo ? nome : nome.split(" ").slice(-1)[0];
            return `<div class="inv-frente" style="--c:${estado.cor}" title="${invasaoEscaparTexto(nome)}: ${estado.texto}">` +
                `<b></b><span>${invasaoEscaparTexto(nomeCurto)}</span>${umaSo ? ` <em>· ${estado.texto}</em>` : ""}</div>`;
        }).join("");

        painel.innerHTML = `
            <div class="inv-topo">
                <div class="inv-titulo">${SVG_INVASAO_ESPADAS}<span><span class="inv-rotulo">Invasão · </span>Onda ${invasaoEscaparTexto(dados.onda || "?")}</span></div>
                <div class="inv-tempo" id="painel-invasao-tempo"></div>
            </div>
            <div class="inv-frentes">${frentesHtml}</div>`;

        this.atualizarTempoPainelInvasao();
        if (!this.timerPainelInvasao) {
            this.timerPainelInvasao = setInterval(() => this.atualizarTempoPainelInvasao(), 1000);
        }
        painel.style.display = "block";
        this.posicionarPainelInvasao(painel);
    }

    atualizarTempoPainelInvasao() {
        const painel = document.getElementById("painel-frentes-invasao");
        if (!painel || painel.style.display === "none" && !this.statusFrentesInvasao?.ativo) {
            if (this.timerPainelInvasao) clearInterval(this.timerPainelInvasao);
            this.timerPainelInvasao = null;
            return;
        }
        const tempo = painel.querySelector("#painel-invasao-tempo");
        if (!tempo) return;
        if (!this.fimInvasaoEm) {
            tempo.textContent = "";
            return;
        }
        const restante = Math.ceil((this.fimInvasaoEm - Date.now()) / 1000);
        tempo.textContent = invasaoFormatarTempo(restante);
        painel.classList.toggle("urgente", restante > 0 && restante <= 120);
    }

    // Faixa grande no centro da tela (início, nova onda, vitória, derrota).
    mostrarFaixaInvasao(titulo, subtitulo, tema = "perigo") {
        const chave = `${titulo}|${subtitulo}`;
        const agora = Date.now();
        if (this.ultimaFaixaInvasao && this.ultimaFaixaInvasao.chave === chave && agora - this.ultimaFaixaInvasao.em < 6000) return;
        this.ultimaFaixaInvasao = { chave, em: agora };

        eldoraEstiloInvasao();
        const temas = {
            perigo: { cor: "#fca5a5", brilho: "rgba(220,38,38,.85)", vinheta: "rgba(127,29,29,.55)" },
            onda: { cor: "#fdba74", brilho: "rgba(234,88,12,.8)", vinheta: "rgba(124,45,18,.45)" },
            vitoria: { cor: "#fde68a", brilho: "rgba(234,179,8,.85)", vinheta: "rgba(161,98,7,.4)" },
            derrota: { cor: "#f87171", brilho: "rgba(185,28,28,.9)", vinheta: "rgba(69,10,10,.7)" }
        };
        const t = temas[tema] || temas.perigo;
        document.querySelectorAll(".inv-faixa, .inv-vinheta").forEach(el => el.remove());

        const vinheta = document.createElement("div");
        vinheta.className = "inv-vinheta";
        vinheta.style.setProperty("--v", t.vinheta);

        const faixa = document.createElement("div");
        faixa.className = "inv-faixa";
        faixa.setAttribute("role", "status");
        faixa.style.setProperty("--cor", t.cor);
        faixa.style.setProperty("--brilho", t.brilho);
        const caixa = document.createElement("div");
        const h = document.createElement("h3");
        h.textContent = titulo;
        caixa.appendChild(h);
        if (subtitulo) {
            const p = document.createElement("p");
            p.textContent = subtitulo;
            caixa.appendChild(p);
        }
        faixa.appendChild(caixa);
        document.body.append(vinheta, faixa);
        setTimeout(() => { vinheta.remove(); faixa.remove(); }, 3400);
    }

    iniciarEscutas() {
        this.observarTelaDoMapa();

        // Isso vai escutar TODOS os eventos que o servidor enviar
        this.socket.on('spawnMonstroInvasao', (dados) => {
            // Se o Python esquecer a região, assumimos que é a Capital!
            let regiaoMob = dados.regiao || 'capital_eldora';
            if (regiaoMob === this.scene.regiaoAtual) {
                this.desenharMonstro(dados);
            }
        });

        // 2. Escuta de Onda de Monstros (O Grande Conserto!)
        this.socket.on('spawnMonstrosInvasao', (listaMonstros) => {
            // 👇 Converte Dicionário do Python para Lista do Javascript automaticamente! 👇
            let monstros = Array.isArray(listaMonstros) ? listaMonstros : Object.values(listaMonstros);

            monstros.forEach(dados => {
                let regiaoMob = dados.regiao || 'capital_eldora';
                if (regiaoMob === this.scene.regiaoAtual) {
                    this.desenharMonstro(dados);
                }
            });
        });

        this.socket.on('removerMonstrosInvasao', (ids) => {
            const lista = Array.isArray(ids) ? ids : Object.values(ids || {});

            lista.forEach(id => this.removerMonstroInvasao(id));

            if (this.hud && typeof this.hud.atualizarContador === "function") {
                this.hud.atualizarContador(Object.keys(this.monstrosNaTela).length);
            }
        });
        
        this.socket.on('statusInvasaoFrentes', (dados) => {
            if (dados?.ativo) this.esconderAvisoPreparacaoInvasao();
            this.atualizarPainelFrentesInvasao(dados);
        });

        this.socket.on('eventoEncerrado', (dados = {}) => {
            this.ultimoEncerramentoInvasao = dados || {};
            this.fimInvasaoEm = null;
            this.esconderAvisoPreparacaoInvasao();

            const resultado = String(
                dados.resultado || ""
            ).toLowerCase();

            this.limparMonstrosInvasao();
            this.atualizarPainelFrentesInvasao({
                ativo: false
            });

            if (
                this.hud &&
                typeof this.hud.esconder === "function"
            ) {
                this.hud.esconder();
            }

            if (resultado === "vitoria") {
                this.tocarCinematicaVitoria(dados);
                return;
            }

            if (resultado === "derrota") {
                this.tocarCinematicaDerrota();
            }
        });
        
         this.socket.on('erroGeral', (dados) => {
            const msg = dados?.mensagem || "Ação bloqueada.";
            this.mostrarAvisoInvasao(msg, "#ef4444");
            window.__invasaoCliqueTravado = false;
        });

        // 🔥 A MÁGICA DO ATAQUE EM ÁREA (AoE) 🔥
        this.socket.on('bossPreparandoAtaque', (dados) => {
            if (!this.estaNaCapital()) return;
            // 1. Desenha a "Área de Perigo" (um círculo vermelho semitransparente) no chão
            let zonaPerigo = this.scene.add.circle(dados.x, dados.y, dados.raio, 0xdc2626, 0.26)
                .setStrokeStyle(3, 0xfca5a5, 0.9).setDepth(16);

            // Faz o círculo pulsar para assustar o jogador
            this.scene.tweens.add({ targets: zonaPerigo, alpha: 0.6, yoyo: true, repeat: -1, duration: 250 });

            // 2. Coloca o nome do golpe flutuando
            let txtGolpe = this.scene.add.text(dados.x, dados.y - dados.raio, dados.nome_ataque, {
                fontFamily: 'Cinzel, Georgia, serif', fontSize: '15px', color: '#fecaca', stroke: '#450a0a', strokeThickness: 5, fontStyle: 'bold',
                shadow: { offsetX: 0, offsetY: 0, color: '#dc2626', blur: 10, fill: true }
            }).setOrigin(0.5).setDepth(200).setResolution(2);

            // 3. O Relógio Tiquetaqueia... (2.5 segundos de Cast)
            this.scene.time.delayedCall(dados.tempo_cast, () => {
                // A EXPLOSÃO ACONTECE! Limpa os desenhos da tela
                zonaPerigo.destroy();
                txtGolpe.destroy();
                this.scene.cameras.main.shake(300, 0.02); // Treme a tela inteira

                // 4. A VERIFICAÇÃO: O jogador foi burro de ficar no círculo?
                let distancia = Phaser.Math.Distance.Between(this.scene.player.x, this.scene.player.y, dados.x, dados.y);

                if (distancia <= dados.raio) {
                    // TOMOU DANO! Pisca vermelho e avisa o Python!
                    this.scene.player.setTint(0xff0000);
                    this.scene.time.delayedCall(300, () => this.scene.player.clearTint());

                    let meuId = localStorage.getItem("jogadorEldoraID");
                    let meuNome = localStorage.getItem("jogadorEldoraNome");
                    if (meuId) {
                        this.socket.emit('jogadorLevouDanoBoss', { player_id: meuId, player_nome: meuNome });
                    }
                }
                
            });
        }); // 🛑 A CHAVE DO BOSS FECHA AQUI!

        // ========================================================
        // 📺 AVISA O HUD PARA LIGAR OU DESLIGAR A TELA (AGORA SOLTO)
        // ========================================================
        this.socket.on('alertaInvasao', (dados) => {
            dados = dados && typeof dados === "object" ? dados : {};
            const mensagem = String(dados.mensagem || "");
            const msg = mensagem.toUpperCase();

            if (!this.estaNaCapital()) {
                if (this.hud && typeof this.hud.esconder === "function") {
                    this.hud.esconder();
                }
                this.esconderAvisoPreparacaoInvasao();
                this.esconderPainelFrentesInvasao();
                return;
            }

            if (dados.tempo_restante) {
                let ondaAtual = dados.onda || (msg.includes('10 MINUTOS') ? 0 : 1);
                if (Number(ondaAtual) > 0) this.fimInvasaoEm = Date.now() + Number(dados.tempo_restante) * 1000;
                this.hud.mostrar(ondaAtual, dados.tempo_restante);
            }

            let resultado = String(dados.resultado || "").toLowerCase();
            const avisoDePreparacao = msg.includes("INVASÃO COMEÇARÁ") || msg.includes("INVASAO COMECARA");

            if (avisoDePreparacao) {
                this.mostrarAvisoPreparacaoInvasao(dados.tempo_restante);
            } else if (dados.resultado || msg.includes("ONDA") || msg.includes("COMEÇOU")) {
                this.esconderAvisoPreparacaoInvasao();
            }

            const ehDerrota =
                resultado === "derrota" ||
                msg.includes("DERROTA") ||
                msg.includes("TEMPO ESGOTOU") ||
                msg.includes("CAPITAL CAIU") ||
                msg.includes("UMA OU MAIS FRENTES CAÍRAM") ||
                msg.includes("UMA OU MAIS FRENTES CAIRAM");

            const ehVitoria =
                resultado === "vitoria" ||
                resultado === "vitória" ||
                msg.includes("REPELIDA") ||
                msg.includes("SUCESSO") ||
                msg.includes("VITÓRIA") ||
                msg.includes("VITORIA");

            if (ehDerrota) {
                this.hud.esconder();
                this.tocarCinematicaDerrota();
            }
            else if (msg.includes('ONDA 1 COMEÇOU')) {
                this.tocarCinematicaStart();
                this.hud.mostrar(1);
            }
            else if (msg.includes('COMEÇOU') || msg.includes('COMEÇA')) {
                let ondaMatch = msg.match(/ONDA (\d+)/);
                let numeroOnda = ondaMatch ? ondaMatch[1] : 1;
                this.hud.mostrar(numeroOnda);
                if (ondaMatch && Number(numeroOnda) > 1) {
                    if (!invasaoReduzMovimento()) this.scene?.cameras?.main?.shake(500, 0.005);
                    this.mostrarFaixaInvasao(`ONDA ${numeroOnda}`, "Novos inimigos avançam sobre os portões", "onda");
                }
            }

            else if (msg.includes('CAIU') || msg.includes('SUCUMBIU')) {
                this.hud.esconder();
            }
        });
        // 🔄 SOLUÇÃO PARA O F5:
        // Assim que conectar, pergunta ao servidor se tem evento rolando
        this.socket.emit('checarStatusInvasao');

        this.socket.on('statusInvasaoAtual', (dados) => {
            if (dados.ativo && this.estaNaCapital()) {
                if (Number(dados.onda) > 0 && dados.tempo_restante) {
                    this.fimInvasaoEm = Date.now() + Number(dados.tempo_restante) * 1000;
                }
                this.hud.mostrar(dados.onda, dados.tempo_restante);
                if (Number(dados.onda) === 0) {
                    this.mostrarAvisoPreparacaoInvasao(dados.tempo_restante);
                } else {
                    this.esconderAvisoPreparacaoInvasao();
                }
            } else {
                this.esconderAvisoPreparacaoInvasao();
                if (this.hud && typeof this.hud.esconder === "function") {
                    this.hud.esconder();
                }
                this.esconderPainelFrentesInvasao();
            }
        });

        // ========================================================
        // 🩸 ESCUTANDO O DANO NO JOGADOR (AGORA SOLTO)
        // ========================================================
        this.socket.on('atualizarHUDVida', (dados) => {
            const meuId = localStorage.getItem("jogadorEldoraID");

            if (dados.player_id === meuId) {
                // 1. Treme a tela e pisca de vermelho
                this.scene.cameras.main.shake(150, 0.005);
                this.scene.player.setTint(0xff0000);
                this.scene.time.delayedCall(200, () => this.scene.player.clearTint());

                // 2. Faz o número vermelho voar da sua cabeça!
                let danoText = this.scene.add.text(this.scene.player.x, this.scene.player.y - 40, `-${dados.dano}`, {
                    fontSize: '17px', fontFamily: 'Cinzel, Georgia, serif', color: '#fca5a5', stroke: '#450a0a', strokeThickness: 5, fontStyle: 'bold'
                }).setOrigin(0.5).setDepth(200).setResolution(2);

                this.scene.tweens.add({ targets: danoText, y: danoText.y - 40, alpha: 0, duration: 1000, onComplete: () => danoText.destroy() });

                // 3. Força as bolhas de HP do HUD a descerem na hora!
                if (typeof window.atualizarHudCircular === 'function') window.atualizarHudCircular();
                if (typeof carregarDadosDoHUD === 'function') carregarDadosDoHUD();
            }
        });

        // ========================================================
        // Mantemos os eventos de dano e morte normais
        // ========================================================
        this.socket.on('danoMonstroInvasao', (dados) => {
            const m = this.monstrosNaTela[dados.id];
            const pendente = this.monstrosAguardandoTextura.get(String(dados.id));
            if (!m && pendente) {
                pendente.dados.hp = dados.hp;
                if (dados.hp <= 0) this.monstrosAguardandoTextura.delete(String(dados.id));
                return;
            }
            if (m) {
                let pct = Math.max(0, dados.hp / m.max_hp);
                m.atualizarBarra(pct);

                let danoText = this.scene.add.text(m.sprite.x + Phaser.Math.Between(-8, 8), m.sprite.y - 40, `-${dados.dano}`, {
                    fontSize: '16px', fontFamily: 'Cinzel, Georgia, serif', color: '#fff1c2', stroke: '#7c2d12', strokeThickness: 5, fontStyle: 'bold'
                }).setOrigin(0.5).setDepth(200).setResolution(2).setScale(0.6);

                this.scene.tweens.add({ targets: danoText, scale: 1, duration: 140, ease: 'Back.easeOut' });
                this.scene.tweens.add({ targets: danoText, y: danoText.y - 30, alpha: 0, duration: 900, delay: 120, onComplete: () => danoText.destroy() });
                m.sprite.setTint(0xff0000);
                this.scene.time.delayedCall(150, () => m.sprite.clearTint());

                if (dados.hp <= 0) {
                    m.bgBar.destroy(); m.hpBar.destroy(); m.textoNome.destroy();
                    if (m.auraFrente) m.auraFrente.destroy();
                    if (m.sombra) m.sombra.destroy();
                    if (this.scene.anims.exists('anim_explosao')) {
                        m.sprite.play('anim_explosao');
                        m.sprite.on('animationcomplete', () => m.sprite.destroy());
                    } else { m.sprite.destroy(); }

                    delete this.monstrosNaTela[dados.id];
                    // 👇 A LINHA QUE FALTAVA PARA O NÚMERO DESCER 👇
                    this.hud.atualizarContador(Object.keys(this.monstrosNaTela).length);
                }
            }
        });

        this.socket.on('monstroInvasaoMorreu', (id) => {
            this.removerMonstroInvasao(id);

            if (this.hud && typeof this.hud.atualizarContador === "function") {
                this.hud.atualizarContador(Object.keys(this.monstrosNaTela).length);
            }
        });
    }

    // 🎬 EFEITO DE INÍCIO DA INVASÃO
    tocarCinematicaStart() {
        if (!this.scene || !this.scene.cameras) return;
        if (!invasaoReduzMovimento()) this.scene.cameras.main.shake(900, 0.006);
        this.scene.cameras.main.flash(450, 120, 10, 10);
        this.mostrarFaixaInvasao("A INVASÃO COMEÇOU", "Onda 1 · Defenda os portões da Capital", "perigo");
    }

        // 💀 EFEITO DE DERROTA DA INVASÃO
    tocarCinematicaDerrota() {
        if (this.hud && typeof this.hud.esconder === "function") {
            this.hud.esconder();
        }

        if (!this.scene || !this.scene.cameras || !this.scene.add) return;
        // O servidor avisa a derrota por dois eventos; a cena toca uma vez só.
        if (this.derrotaTocadaEm && Date.now() - this.derrotaTocadaEm < 8000) return;
        this.derrotaTocadaEm = Date.now();

        if (!invasaoReduzMovimento()) this.scene.cameras.main.shake(700, 0.008);
        this.scene.cameras.main.flash(700, 120, 0, 0);
        this.mostrarFaixaInvasao("DERROTA", "A Capital sofreu perdas. Prepare-se para a próxima!", "derrota");
    }

    carregarSpriteResultadoInvasao(nomeDoArquivo, x, y, ehBoss = true) {
        if (!nomeDoArquivo) {
            return null;
        }

        const tamanhoOriginal = ehBoss ? 128 : 48;
        const chaveTextura = `resultado_invasao_${nomeDoArquivo}_${ehBoss ? "boss128" : "mob48"}`;
        const urlImagem = `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/invasao/${nomeDoArquivo}.png`;

        const criarSprite = () => {
            let sprite = this.scene.add.sprite(x, y, chaveTextura, 0).setDepth(15);
            sprite.setDisplaySize(ehBoss ? 96 : 48, ehBoss ? 96 : 48);

            try {
                const chaveAnim = 'idle_' + chaveTextura;
  
                if (!this.scene.anims.exists(chaveAnim)) {
                    this.scene.anims.create({
                        key: chaveAnim,
                        frames: this.scene.anims.generateFrameNumbers(chaveTextura, { start: 0, end: 2 }),
                        frameRate: 5,
                        repeat: -1
                    });
                }

                sprite.play(chaveAnim);
            } catch (e) {
                console.warn("Sem animação de vitória para:", chaveTextura);
            }

            return sprite;
        };

        if (this.scene.textures.exists(chaveTextura)) {
            return criarSprite();
        }

        this.scene.load.spritesheet(chaveTextura, urlImagem, {
            frameWidth: tamanhoOriginal,
            frameHeight: tamanhoOriginal
        });

        this.scene.load.once(`filecomplete-spritesheet-${chaveTextura}`, () => {
            criarSprite();
        });

        this.scene.load.start();

        return null;
    }

    // 🏆 EFEITO DE VITÓRIA (BAÚ E NPC)
    carregarNpcVitoriaRei(x, y) {
        const chave = "npc_comemoracao_rei";
        const url = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/npcs/comemoracao_rei.png";

        // AJUSTE SE NECESSÁRIO:
        // assumindo sprite sheet 3x4 = 384x512
        // então cada frame = 128x128
        const frameWidth = 128;
        const frameHeight = 128;

        const criarSprite = () => {

        // Remove um rei antigo, caso ainda exista.
        if (
            this.reiVitoriaAtual &&
            this.reiVitoriaAtual.active
        ) {
            this.reiVitoriaAtual.destroy();
        }

        const rei = this.scene.add.sprite(
            x,
            y,
            chave,
            1
        ).setDepth(this.scene.calcularProfundidadeAtor ? this.scene.calcularProfundidadeAtor({ x, y, originY: 0.5, displayHeight: 64 }) : 15);

        // Guarda uma referência real do sprite criado.
        this.reiVitoriaAtual = rei;

            // tamanho visual
            rei.setDisplaySize(64, 64);

            const animKey = "rei_comemoracao_idle";

            if (!this.scene.anims.exists(animKey)) {
                this.scene.anims.create({
                    key: animKey,

                    // primeira linha = frames 0, 1, 2
                    // faz loop frontal da comemoração
                    frames: [
                        { key: chave, frame: 0 },
                        { key: chave, frame: 1 },
                        { key: chave, frame: 2 },
                        { key: chave, frame: 1 }
                    ],

                    frameRate: 4,
                    repeat: -1
                });
            }

            rei.play(animKey);

            return rei;
        };

        if (this.scene.textures.exists(chave)) {
            return criarSprite();
        }

        this.scene.load.spritesheet(chave, url, {
            frameWidth,
            frameHeight
        });

        this.scene.load.once(`filecomplete-spritesheet-${chave}`, () => {
            criarSprite();
        });

        this.scene.load.start();
  
        return null;
    }

    tocarCinematicaVitoria(dados = {}) {
        if (this.hud && typeof this.hud.esconder === "function") {
            this.hud.esconder();
        }

        this.scene.cameras.main.flash(900, 255, 215, 0);

        const titulo = dados.titulo || "VITÓRIA!\nO Reino foi Salvo";
        const falaNpc = dados.fala_npc || "Glória aos Heróis!\nAs recompensas estão no baú!";
        const npcVitoria = String(dados.npc_vitoria || "comemoracao_rei");

        let centroX = this.scene.cameras.main.centerX;
        let centroY = this.scene.cameras.main.centerY;
        // Praça do cristal no mapa atual da Capital, logo à frente do cristal.
        const reiX = 50 * 32 + 16;
        const reiY = 44 * 32;

        const [linhaTitulo, ...resto] = String(titulo).split("\n");
        this.mostrarFaixaInvasao(linhaTitulo || "VITÓRIA!", resto.join(" ") || "O Reino foi salvo", "vitoria");

        let rei = null;

        if (npcVitoria === "comemoracao_rei") {
            rei = this.carregarNpcVitoriaRei(
                reiX,
                reiY
            );
        }

        // pequeno atraso pra garantir que o sprite já apareceu
        this.scene.time.delayedCall(200, () => {
            const balao = this.criarBalaoRei(
                reiX,
                reiY - 105,
                falaNpc
            );

            this.scene.tweens.add({
                targets: [balao.bg, balao.txt, balao.seta],
                alpha: { from: 0, to: 1 },
                duration: 250
            });

            this.scene.time.delayedCall(15000, () => {

                if (
                    this.reiVitoriaAtual &&
                    this.reiVitoriaAtual.active
                ) {
                    this.reiVitoriaAtual.destroy();
                    this.reiVitoriaAtual = null;
                }

                if (balao.bg) {
                    balao.bg.destroy();
                }

                if (balao.txt) {
                    balao.txt.destroy();
                }

                if (balao.seta) {
                    balao.seta.destroy();
                }
            });
        });
    }
    
    criarBalaoRei(x, y, texto) {
        const largura = 280;
        const altura = 84;

        const bg = this.scene.add.graphics().setDepth(210);

        bg.fillStyle(0x0b1630, 0.96);
        bg.lineStyle(3, 0xd8a431, 1);
        bg.fillRoundedRect(x - largura / 2, y - altura / 2, largura, altura, 14);
        bg.strokeRoundedRect(x - largura / 2, y - altura / 2, largura, altura, 14);

        const txt = this.scene.add.text(
            x - largura / 2 + 14,
            y - altura / 2 + 12,
            texto,
            {
                fontFamily: 'Arial',
                fontSize: '18px',
                color: '#f2f2f2',
                wordWrap: { width: largura - 28 },
                lineSpacing: 4,
                fontStyle: 'bold'
            }
        ).setDepth(211);

        // setinha amarela embaixo
        const seta = this.scene.add.graphics().setDepth(210);
        seta.fillStyle(0xe0b126, 1);
        seta.fillTriangle(
            x - 10, y + altura / 2,
            x + 10, y + altura / 2,
            x, y + altura / 2 + 14
        );

        return { bg, txt, seta };
    }

    // O monstro surge de uma fumaça sombria (o chefe com um anel maior).
    animarEntradaMonstroInvasao(sprite, sombra, ehBoss, tamanho) {
        if (!this.scene || !sprite) return;
        if (invasaoReduzMovimento()) return;
        const x = sprite.x;
        const pesY = sprite.y + tamanho * 0.42;
        const anel = this.scene.add.ellipse(x, pesY, tamanho * 0.5, tamanho * 0.14, 0x7e22ce, 0.55)
            .setStrokeStyle(2, 0xd8b4fe, 0.9).setDepth(sprite.depth - 0.01);
        this.scene.tweens.add({
            targets: anel, scaleX: ehBoss ? 3.2 : 2.4, scaleY: ehBoss ? 3.2 : 2.4, alpha: 0,
            duration: ehBoss ? 900 : 650, ease: 'Quad.easeOut', onComplete: () => anel.destroy()
        });
        for (let i = 0; i < (ehBoss ? 10 : 5); i++) {
            const fumaca = this.scene.add.circle(
                x + Phaser.Math.Between(-tamanho * 0.35, tamanho * 0.35), pesY - Phaser.Math.Between(0, 6),
                Phaser.Math.Between(3, ehBoss ? 7 : 5), 0x3b0764, 0.75
            ).setDepth(sprite.depth + 0.01);
            this.scene.tweens.add({
                targets: fumaca, y: fumaca.y - Phaser.Math.Between(14, ehBoss ? 44 : 28), alpha: 0, scale: 1.8,
                duration: Phaser.Math.Between(500, 900), onComplete: () => fumaca.destroy()
            });
        }
        const escalaX = sprite.scaleX;
        const escalaY = sprite.scaleY;
        sprite.setAlpha(0).setScale(escalaX * 0.7, escalaY * 0.7);
        this.scene.tweens.add({ targets: sprite, alpha: 1, scaleX: escalaX, scaleY: escalaY, duration: 420, ease: 'Back.easeOut' });
        if (sombra) {
            sombra.setScale(0.3);
            this.scene.tweens.add({ targets: sombra, scale: 1, duration: 420, ease: 'Quad.easeOut' });
        }
    }

    removerMonstroInvasao(id) {
        this.monstrosAguardandoTextura.delete(String(id));
        const m = this.monstrosNaTela[id];
        if (!m) return;

        if (m.bgBar) m.bgBar.destroy();
        if (m.hpBar) m.hpBar.destroy();
        if (m.textoNome) m.textoNome.destroy();
        if (m.textoFrente) m.textoFrente.destroy();
        if (m.auraFrente) m.auraFrente.destroy();
        if (m.sombra) m.sombra.destroy();
        if (m.sprite) m.sprite.destroy();

        delete this.monstrosNaTela[id];
    }

    limparMonstrosInvasao() {
        this.monstrosAguardandoTextura.clear();
        Object.keys(this.monstrosNaTela).forEach(id => {
            this.removerMonstroInvasao(id);
        });

        this.monstrosNaTela = {};

        if (this.hud && typeof this.hud.atualizarContador === "function") {
            this.hud.atualizarContador(0);
        }
    }

    iniciarAtaqueDosMinions() {
        this.scene.time.addEvent({
            delay: 1500,
            callback: () => {
                const jogadorPos = new Phaser.Math.Vector2(this.scene.player.x, this.scene.player.y);
                Object.values(this.monstrosNaTela).forEach(m => {
                    const monstroPos = new Phaser.Math.Vector2(m.sprite.x, m.sprite.y);
                    if (jogadorPos.distance(monstroPos) < 50) {
                        this.scene.time.delayedCall(150, () => this.scene.player.clearTint());
                        let meuId = localStorage.getItem("jogadorEldoraID");
                        if (meuId) {
                            this.socket.emit('sofrerDanoInvasao', { player_id: meuId, dano: Phaser.Math.Between(5, 15) });
                        }
                    }
                });
            },
            loop: true
        });
    }

    carregarTexturaMonstroInvasao(chave, url, tamanhoDoCorte) {
        if (this.scene.textures.exists(chave)) return Promise.resolve();

        const carregamentoExistente = this.texturasInvasaoCarregando.get(chave);
        if (carregamentoExistente) return carregamentoExistente;

        const loader = this.scene.load;
        let resolver;
        let rejeitar;
        const promessa = new Promise((resolve, reject) => {
            resolver = resolve;
            rejeitar = reject;
        });
        this.texturasInvasaoCarregando.set(chave, promessa);

        const eventoArquivo = `filecomplete-spritesheet-${chave}`;
        const limparListeners = () => {
            loader.off(eventoArquivo, aoCompletar);
            loader.off('loaderror', aoFalhar);
        };
        const aoCompletar = () => {
            limparListeners();
            if (this.scene.textures.exists(chave)) resolver();
            else rejeitar(new Error(`A textura ${chave} terminou sem entrar no cache.`));
        };
        const aoFalhar = (arquivo) => {
            if (arquivo && arquivo.key !== chave) return;
            limparListeners();
            rejeitar(new Error(`Falha ao carregar ${url}`));
        };

        loader.on(eventoArquivo, aoCompletar);
        loader.on('loaderror', aoFalhar);

        try {
            loader.spritesheet(chave, url, {
                frameWidth: tamanhoDoCorte,
                frameHeight: tamanhoDoCorte
            });
            if (!loader.isLoading()) loader.start();
        } catch (erro) {
            limparListeners();
            rejeitar(erro);
        }

        promessa.then(
            () => {
                if (this.texturasInvasaoCarregando.get(chave) === promessa) {
                    this.texturasInvasaoCarregando.delete(chave);
                }
            },
            () => {
                if (this.texturasInvasaoCarregando.get(chave) === promessa) {
                    this.texturasInvasaoCarregando.delete(chave);
                }
            }
        );

        return promessa;
    }

    desenharMonstro(dados) {
        const idMonstro = String(dados.id);
        if (this.monstrosNaTela[idMonstro] || this.monstrosAguardandoTextura.has(idMonstro)) return;

        // 👇 PROTEÇÃO ANTI-F5 BLINDADA (Lê o CSS real!) 👇
        let elementoHud = document.getElementById('hud-invasao');
        if (elementoHud && window.getComputedStyle(elementoHud).display === 'none') {
            // Lê o ID do monstro (ex: "onda2_soldado") para adivinhar a onda atual
            let matchOnda = (dados.id || dados.skin || '').match(/ond[a]?(\d+)/i);
            let numOnda = matchOnda ? matchOnda[1] : 1;
            this.hud.mostrar(numOnda);
        }
        let nomeDoArquivo = dados.skin || 'ond1_slime_verde';

        const ehBoss = !!dados.is_boss;
        const tamanhoDoCorteDaImagemOriginal = ehBoss ? 128 : 48;

        // importante: chave diferente para boss, senão o Phaser usa cache antigo de 48x48
        let chaveTextura = `mob_arte_${nomeDoArquivo}_${ehBoss ? "boss128" : "mob48"}`;

        // 👇 CONTROLE DE TAMANHO VISUAL NO MAPA 👇
        // Isso dita o quão grande o bicho aparece na tela (ignora o tamanho original da foto)
        let tamanhoDesejado = dados.is_boss ? 112 : 48;

        if (!this.scene.textures.exists(chaveTextura)) {
            const pendencia = { dados: { ...dados } };
            this.monstrosAguardandoTextura.set(idMonstro, pendencia);
            const urlImagem = `https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/mob/invasao/${nomeDoArquivo}.png`;

            const carregamentoTextura = this.carregarTexturaMonstroInvasao(
                chaveTextura,
                urlImagem,
                tamanhoDoCorteDaImagemOriginal
            )
                .then(() => {
                    if (this.monstrosAguardandoTextura.get(idMonstro) !== pendencia) return;
                    this.monstrosAguardandoTextura.delete(idMonstro);
                    if (Number(pendencia.dados.hp) <= 0) return;
                    this.desenharMonstro(pendencia.dados);
                })
                .catch((erro) => {
                    if (this.monstrosAguardandoTextura.get(idMonstro) === pendencia) {
                        this.monstrosAguardandoTextura.delete(idMonstro);
                    }
                    console.warn("Não foi possível preparar a imagem do monstro da invasão:", erro);
                    throw erro;
                });
            this.scene.registrarCarregamentoMobInicial?.(carregamentoTextura);
            return;
        }

        const criarSpriteMonstro = () => {
            if (this.monstrosNaTela[dados.id]) return;

            // O sprite só é criado depois que a textura já está no cache do Phaser.
            let texturaUsada = chaveTextura;
            let auraFrente = null;

            if (dados.is_boss) {
                auraFrente = this.scene.add.circle(dados.x, dados.y, 58, 0xca8a04, 0.18)
                    .setDepth(14);

                this.scene.tweens.add({
                    targets: auraFrente,
                    alpha: 0.38,
                    scale: 1.12,
                    yoyo: true,
                    repeat: -1,
                    duration: 650
                });
            }

            let sprite = this.scene.physics.add.sprite(dados.x, dados.y, texturaUsada).setDepth(16);

            if (this.hud && typeof this.hud.atualizarContador === 'function') {
                this.hud.atualizarContador(Object.keys(this.monstrosNaTela).length + 1);
            }

            sprite.setDisplaySize(tamanhoDesejado, tamanhoDesejado);
            if (typeof this.scene.calcularProfundidadeAtor === "function") {
                sprite.setDepth(this.scene.calcularProfundidadeAtor(sprite));
            }
            const sombra = this.scene.add.ellipse(
                dados.x, dados.y + tamanhoDesejado * 0.42,
                tamanhoDesejado * 0.72, Math.max(6, tamanhoDesejado * 0.16),
                0x0b0612, 0.34
            ).setDepth(sprite.depth - 0.02);
            if (auraFrente) auraFrente.setDepth(sprite.depth - 0.03);
            this.animarEntradaMonstroInvasao(sprite, sombra, dados.is_boss, tamanhoDesejado);

            if (dados.is_boss) {
                sprite.body.setSize(64, 64);
            } else {
                sprite.body.setSize(32, 32);
            }

            // 🔥 A VERDADEIRA ANIMAÇÃO DE VOLTA! 🔥
            const tentarAnimar = () => {
                if (this.scene.textures.exists(chaveTextura) && this.scene.textures.get(chaveTextura).key !== '__MISSING') {
                    try {
                        if (!this.scene.anims.exists('idle_' + chaveTextura)) {
                            this.scene.anims.create({
                                key: 'idle_' + chaveTextura,
                                frames: this.scene.anims.generateFrameNumbers(chaveTextura, { start: 0, end: 2 }),
                                frameRate: 5,
                                repeat: -1
                            });
                        }
                        sprite.play('idle_' + chaveTextura);
                    } catch (e) { console.warn("Sem animação idle para:", chaveTextura); }
                }
            };

            tentarAnimar();

            // Textos e Barras
            let offsetTextoY = dados.is_boss ? 50 : 36;
            let offsetBarraY = dados.is_boss ? 36 : 27;

            // Nome limpo: remove frente repetida do nome do boss.
            let nomeMobLimpo = String(dados.nome || dados.name || "Monstro")
                .replace(/\s*-\s*Portão\s+Norte/gi, "")
                .replace(/\s*-\s*Portão\s+Sul/gi, "")
                .replace(/\s*-\s*Muralha\s+Leste/gi, "")
                .replace(/\s*-\s*Muralha\s+Oeste/gi, "")
                .replace(/\s*-\s*Frente\s+Central/gi, "")
                .trim();

            let textoLegenda = dados.is_boss
                ? `Lv.${dados.nivel || "?"} ${nomeMobLimpo}`
                : `${nomeMobLimpo}`;

            let textoNome = this.scene.add.text(
                dados.x,
                dados.y - offsetTextoY,
                textoLegenda,
                {
                    fontSize: dados.is_boss ? "10px" : "9px",
                    color: dados.is_boss ? "#fde047" : "#fecaca",
                    stroke: dados.is_boss ? "#422006" : "#450a0a",
                    strokeThickness: 3,
                    fontFamily: "Cinzel, Georgia, serif",
                    fontStyle: "bold",
                    align: "center",
                    shadow: { offsetX: 0, offsetY: 1, color: "#000", blur: 2, fill: true }
                }
            ).setOrigin(0.5).setDepth(30).setResolution(2);

            // Limita largura para não atravessar a tela.
            textoNome.setWordWrapWidth(dados.is_boss ? 150 : 110);
            textoNome.setAlign("center");

            const larguraBarra = dados.is_boss ? 64 : 40;
            const alturaBarra = dados.is_boss ? 6 : 4;
            let bgBar = this.scene.add.rectangle(dados.x, dados.y - offsetBarraY, larguraBarra + 2, alturaBarra + 2, 0x0b0612, 0.92)
                .setStrokeStyle(1, dados.is_boss ? 0xfacc15 : 0x7f1d1d, 0.95).setOrigin(0.5).setDepth(30);
            let hpBar = this.scene.add.rectangle(dados.x - larguraBarra / 2, dados.y - offsetBarraY, larguraBarra, alturaBarra, dados.is_boss ? 0xdc2626 : 0xef4444)
                .setOrigin(0, 0.5).setDepth(30);

            const atualizarBarra = (pct) => { hpBar.setScale(Math.max(0, Math.min(1, pct)), 1); };
            // O nome fica logo acima da barra e cresce para cima se quebrar a linha.
            textoNome.setOrigin(0.5, 1).setY(dados.y - offsetBarraY - alturaBarra / 2 - 3);
            atualizarBarra(dados.hp / dados.max_hp);

            sprite.setInteractive();
            sprite.on('pointerdown', () => {
                if (window.__invasaoCliqueTravado) {
                    this.mostrarAvisoInvasao("Aguarde...", "#facc15");
                    return;
                }

                let dist = Phaser.Math.Distance.Between(this.scene.player.x, this.scene.player.y, sprite.x, sprite.y);

                if (dist < 70) {
                    this.scene.tweens.add({
                        targets: this.scene.player,
                        y: this.scene.player.y - 10,
                        yoyo: true,
                        duration: 100
                    });

                    if (dados.is_boss) {
                        window.__invasaoCliqueTravado = true;
                        this.mostrarAvisoInvasao(`Entrando na ${dados.frente_nome || "frente"}...`, "#60a5fa");

                        setTimeout(() => {
                            window.__invasaoCliqueTravado = false;
                        }, 5000);
                    }

                    this.socket.emit('atacarMonstroInvasao', {
                        monstro_id: dados.id,
                        player_nome: localStorage.getItem("jogadorEldoraNome"),
                        player_id: localStorage.getItem("jogadorEldoraID")
                    });

                } else {
                    this.scene.target.set(sprite.x, sprite.y);
                    this.scene.isMoving = true;
                    this.scene.physics.moveToObject(this.scene.player, this.scene.target, 150);
                }
            });

            this.monstrosNaTela[dados.id] = {
                sprite,
                textoNome,
                bgBar,
                hpBar,
                auraFrente,
                sombra,
                atualizarBarra,
                max_hp: dados.max_hp,
                frente_id: dados.frente_id,
                frente_nome: dados.frente_nome,
                is_boss: !!dados.is_boss,
                tentarAnimar
            };
        };

        // A textura foi preparada acima; agora o monstro pode aparecer sem o sprite de erro do Phaser.
        criarSpriteMonstro();
    }
}
