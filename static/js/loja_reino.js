// static/js/loja_reino.js

window.abrirLojaReino = function() {
    // Esconde o menu de expressões caso esteja aberto
    const menuExp = document.getElementById('menu-expressoes');
    if (menuExp) menuExp.style.display = 'none';
    
    document.getElementById('modal-loja-reino').style.display = 'flex';
};

window.fecharLojaReino = function() {
    document.getElementById('modal-loja-reino').style.display = 'none';
};

window.comprarPacoteTreinador = function() {
    if (window.eldoraSocket) {
        window.eldoraSocket.emit('comprar_pacote_treinador', {});
    } else {
        window.avisoEldora("O reino está sem conexão no momento!");
    }
};

window.comprarItemGema = function(itemId) {
    if (window.eldoraSocket) {
        window.eldoraSocket.emit('comprar_item_gema', { item: itemId });
    } else {
        window.avisoEldora("O reino está sem conexão no momento!");
    }
};

// Precisamos garantir que esse "ouvinte" só seja ativado depois que o Socket existir
// Vamos chamar essa função de dentro do mapa_multiplayer.js quando o jogador conectar!
window.configurarOuvintesLojaReino = function(socket) {
    // Remove listeners antigos para evitar compras duplicadas
    socket.off('respostaCompraGema'); 
    socket.off('respostaPacoteTreinador');
    socket.on('respostaPacoteTreinador', (dados) => {
        if (dados.sucesso) window.avisoEldora("🧰 " + dados.mensagem);
        else window.avisoEldora("❌ ERRO: " + dados.mensagem);
    });
    
    socket.on('respostaCompraGema', (dados) => {
        if (dados.sucesso) {
            window.avisoEldora("👑 SUCESSO: " + dados.mensagem);
            // Atualiza a tela de perfil se ela estiver aberta pra mostrar as gemas sumindo
            if (typeof carregarMeuPerfil === 'function') carregarMeuPerfil(); 
            if (window.eldoraSocket?.connected) window.eldoraSocket.emit('consultarCotaColiseu', {});
        } else {
            window.avisoEldora("❌ ERRO: " + dados.mensagem);
        }
    });
};
