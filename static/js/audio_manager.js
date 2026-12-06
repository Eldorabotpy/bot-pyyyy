// audio_manager.js - Central de Áudio do Mundo de Eldora

const AudioManager = {
    // Configurações Iniciais
    isMuted: localStorage.getItem("eldora_muted") === "true",

    musicaAtual: null,
    chaveAtual: null,
    srcAtual: null,

    listaSfx: [],

    audioDesbloqueado: false,
    audioUnlock: null,

    // 🎵 DICIONÁRIO DE SONS (Centralizado)
    assets: {
        bgm_batalha: [
            "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/batalha/battle1.mp3",
            "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/batalha/battle2.mp3",
            "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/batalha/battle3.mp3",
            "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/batalha/battle4.mp3",
        ],
        // ⚔️ GUERRA DE CLÃS
        bgm_guerra_clans: [
            "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/sons_guerra_clan/guerra_batalha1.mp3",
            "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/sons_guerra_clan/guerra_batalha2.mp3",
            "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/sons_guerra_clan/guerra_batalha3.mp3",
        ],

        bgm_capital: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/regioes/capital.mp3",
        bgm_pradaria: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/regioes/pradaria.mp3",
        bgm_floresta: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/regioes/floresta.mp3",
        som_spawn: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/regioes/som_spawn.mp3",
        som_espada: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/ataque/attack.mp3",
        som_critico: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_critico.mp3",
        som_monstro: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/ataque/monster-bite.mp3",
        som_vitoria: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_vitoria.mp3",
        som_magia: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/ataque/magic.mp3",
        som_fogo: "https://raw.githubusercontent.com/Eldorabotpy/static-img/refs/heads/main/assets/game_sons/ataque/fire.mp3",
        // Efeitos CC0 do Kenney (créditos em static-img/assets/game_sons/efeitos/CREDITOS.md)
        som_level_up: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_level_up.mp3",
        som_missao: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_missao.mp3",
        som_cura: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_cura.mp3",
        som_coleta: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_coleta.mp3",
        som_moeda: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_moeda.mp3",
        som_compra_item: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_compra_item.mp3",
        som_turno: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_turno.mp3",
        som_notificacao: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_notificacao.mp3",
        som_clique: "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/game_sons/efeitos/som_clique.mp3",
    },
    // ========================================================
    // 🔓 DESBLOQUEAR ÁUDIO NO TELEGRAM / WEBVIEW
    // ========================================================

    desbloquearAudio() {

        if (
            this.isMuted
            ||
            this.audioDesbloqueado
        ) {
            return;
        }


        try {

            if (!this.audioUnlock) {

                this.audioUnlock =
                    new Audio(
                        "data:audio/wav;base64,"
                        +
                        "UklGRiwAAABXQVZFZm10IBAAAAABAAEA"
                        +
                        "QB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA=="
                    );


                this.audioUnlock.volume =
                    0.01;
            }


            const tentativa =
                this.audioUnlock.play();


            if (
                tentativa
                &&
                typeof tentativa.then ===
                    "function"
            ) {

                tentativa
                    .then(
                        () => {

                            this.audioDesbloqueado =
                                true;


                            this.audioUnlock.pause();


                            this.audioUnlock.currentTime =
                                0;


                            console.log(
                                "🔊 [ÁUDIO] Desbloqueado."
                            );
                        }
                    )
                    .catch(
                        erro => {

                            console.warn(
                                "⚠️ [ÁUDIO] "
                                + "Ainda bloqueado:",
                                erro
                            );
                        }
                    );


            } else {

                this.audioDesbloqueado =
                    true;
            }


        } catch (
            erro
        ) {

            console.warn(
                "⚠️ [ÁUDIO] "
                + "Falha ao desbloquear:",
                erro
            );
        }
    },
    // 🔊 FUNÇÃO PARA TOCAR EFEITOS (SFX)
    tocarSFX(chave) {
        if (this.isMuted || !this.assets[chave]) return;

        let sfx = new Audio(this.assets[chave]);
        sfx.volume = ({ som_clique: 0.3, som_coleta: 0.5, som_moeda: 0.5, som_turno: 0.45 })[chave] ?? 0.6;
        sfx.play().catch(e => console.warn("Áudio bloqueado:", e));
        this.listaSfx.push(sfx);

        // Limpa a memória quando o som acabar
        sfx.onended = () => {
            this.listaSfx = this.listaSfx.filter(s => s !== sfx);
        };
    },

    // 🎼 FUNÇÃO PARA MÚSICA DE FUNDO (BGM)
    tocarMusica(chave) {

        // ====================================================
        // 🎵 A MESMA CATEGORIA JÁ ESTÁ TOCANDO
        //
        // Importantíssimo para listas aleatórias:
        // não sorteia outra música se a categoria
        // atual já estiver ativa.
        // ====================================================

        if (
            this.chaveAtual === chave
            &&
            this.musicaAtual
        ) {

            return;
        }


        let linkMusica =
            this.assets[chave];


        if (
            Array.isArray(
                linkMusica
            )
        ) {

            if (
                !linkMusica.length
            ) {

                return;
            }


            const indexAleatorio =
                Math.floor(
                    Math.random()
                    *
                    linkMusica.length
                );


            linkMusica =
                linkMusica[
                    indexAleatorio
                ];
        }


        if (
            this.isMuted
            ||
            !linkMusica
        ) {

            return;
        }


        this.pararMusica();


        this.chaveAtual =
            chave;


        this.srcAtual =
            linkMusica;


        this.musicaAtual =
            new Audio(
                linkMusica
            );


        this.musicaAtual.loop =
            true;


        this.musicaAtual.volume =
            0.3;


        this.musicaAtual
            .play()
            .catch(
                e =>
                    console.warn(
                        "BGM bloqueada:",
                        e
                    )
            );
    },

    pararMusica() {
        if (this.musicaAtual) {
            this.musicaAtual.pause();
            this.musicaAtual.currentTime = 0;
            this.musicaAtual.removeAttribute('src'); // Limpeza profunda para evitar vazamentos
            this.musicaAtual.load();
            this.musicaAtual = null;
            this.chaveAtual = null;
            this.srcAtual = null;
        }
    },

    pararTudo() {
        this.pararMusica();
        this.listaSfx.forEach(s => {
            s.pause();
            s.src = "";
        });
        this.listaSfx = [];
    },

    // 🔕 BOTÃO MESTRE: LIGA/DESLIGA
    toggleMute() {
        this.isMuted = !this.isMuted;
        this.atualizarIconeBotao();

        try {
            localStorage.setItem("eldora_muted", this.isMuted);
        } catch (erro) {
            console.warn("Não foi possível salvar a preferência de som:", erro);
        }
        
        if (this.isMuted) {
            this.pararTudo();
        } else {
            // Se o jogador religou o som, verifica onde ele está e volta a tocar!
            if (window.jogoEldora) {
                let cenaMapa = window.jogoEldora.scene.getScene('MapaScene');
                if (cenaMapa && cenaMapa.regiaoAtual === 'capital_eldora') {
                    this.tocarMusica('bgm_capital');
                }
            }
        }
        
        return this.isMuted;
    },

    atualizarIconeBotao() {
        const img = document.getElementById("img-mute-icon");
        const botao = document.getElementById("btn-mute-global");
        if (img) {
            const iconeLigado = "/static/images/ui/icone_som_ligado.png?v=1";
            const iconeDesligado = "/static/images/ui/icone_som_desligado.png?v=1";

            img.src = this.isMuted ? iconeDesligado : iconeLigado;
            img.style.opacity = "1";
        }

        if (botao) {
            botao.setAttribute("aria-pressed", String(this.isMuted));
            botao.setAttribute("aria-label", this.isMuted ? "Som desligado. Clique para ligar" : "Som ligado. Clique para desligar");
            botao.title = this.isMuted ? "Som desligado — clique para ligar" : "Som ligado — clique para desligar";
        }
    }
};

// Exporta para ser usado em qualquer lugar (combate.js ou mapa.js)
window.AudioManager = AudioManager;

// Clique suave nos botões da interface (respeita o mudo; ignora o loot do mapa, que tem som próprio).
(function () {
    let ultimoClique = 0;
    document.addEventListener('pointerdown', (e) => {
        const alvo = e.target && e.target.closest && e.target.closest('button, .modern-btn, [role="button"]');
        if (!alvo || alvo.disabled || alvo.closest('.loot-mapa-item')) return;
        const agora = performance.now();
        if (agora - ultimoClique < 90) return;
        ultimoClique = agora;
        AudioManager.tocarSFX('som_clique');
    }, { capture: true, passive: true });
})();
const botaoMuteGlobal = document.getElementById("btn-mute-global");
if (botaoMuteGlobal) {
    botaoMuteGlobal.addEventListener("click", () => AudioManager.toggleMute());
}
AudioManager.atualizarIconeBotao();
