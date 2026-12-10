// Confere o caminho da Auto Caçada: desvia de paredes, não escolhe monstro
// cercado, evita zonas de troca de mapa e respeita a camada de colisão.
// Uso: node tools/check_auto_cacada_caminho.cjs
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync('static/js/mapa_cacada.js', 'utf8');
const Phaser = {
    Physics: { Arcade: { STATIC_BODY: 1, DYNAMIC_BODY: 0 } },
    Math: { Distance: { Between: (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay) } },
};
const contexto = { Phaser, window: {}, document: {}, localStorage: { getItem: () => null }, console };
vm.createContext(contexto);
vm.runInContext(source + '\nthis.MotorCacada = MotorCacada;', contexto);
const { MotorCacada } = contexto;

const OFF_Y = 20; // o corpo (pés) fica 20 px abaixo do centro do sprite
const CORPO = { w: 20, h: 16 };

function parede(x, y, w, h) {
    return { body: { physicsType: 1, x, y, width: w, height: h } };
}

function montar({ paredes = [], transicoes = [], camada = null, hx = 100, hy = 300 }) {
    const player = {
        x: hx,
        y: hy,
        body: {
            get center() { return { x: player.x, y: player.y + OFF_Y }; },
            width: CORPO.w,
            height: CORPO.h,
        },
    };
    const grupo = { getChildren: () => paredes };
    const colisores = [{ object1: player, object2: grupo, overlapOnly: false }];
    if (camada) colisores.push({ object1: player, object2: camada, overlapOnly: false });
    // Sobreposição não é obstáculo.
    colisores.push({ object1: player, object2: parede(0, 0, 640, 640), overlapOnly: true });
    const scene = {
        player,
        physics: { world: { bounds: { width: 640, height: 640 }, colliders: { getActive: () => colisores } } },
        tilemap: {
            widthInPixels: 640,
            heightInPixels: 640,
            getObjectLayer: nome => (nome === 'Transicoes' ? { objects: transicoes } : null),
        },
    };
    const motor = Object.create(MotorCacada.prototype);
    Object.assign(motor, { scene, autoCacadaDistanciaAtaque: 80, autoCacadaGrade: null });
    return motor;
}

function corpoBate(x, y, rect) {
    const cx = x, cy = y + OFF_Y;
    return (
        cx + CORPO.w / 2 > rect.x && cx - CORPO.w / 2 < rect.x + rect.w &&
        cy + CORPO.h / 2 > rect.y && cy - CORPO.h / 2 < rect.y + rect.h
    );
}

function percorrer(motor, caminho, obstaculos) {
    let ax = motor.scene.player.x, ay = motor.scene.player.y;
    for (const ponto of caminho) {
        const passos = Math.ceil(Math.hypot(ponto.x - ax, ponto.y - ay) / 2) || 1;
        for (let k = 0; k <= passos; k++) {
            const x = ax + (ponto.x - ax) * k / passos;
            const y = ay + (ponto.y - ay) * k / passos;
            for (const r of obstaculos) assert.ok(!corpoBate(x, y, r), `caminho atravessa obstáculo em ${x},${y}`);
        }
        ax = ponto.x; ay = ponto.y;
    }
    return { x: ax, y: ay };
}

// 1. Parede no meio com passagem embaixo: contorna e chega ao alcance.
{
    const muro = { x: 300, y: 0, w: 32, h: 560 };
    const motor = montar({ paredes: [parede(muro.x, muro.y, muro.w, muro.h)] });
    const mob = { x: 500, y: 300, spawn_id: 'm1' };
    const escolha = motor.autoCacadaEscolherAlvoAlcancavel([mob]);
    assert.ok(escolha && escolha.mob === mob, 'mob atrás do muro deveria ser alcançável');
    assert.ok(escolha.caminho.length >= 2, 'caminho deveria ter curva');
    assert.ok(escolha.caminho.some(p => p.y + OFF_Y > 560), 'caminho deveria passar pela abertura');
    const fim = percorrer(motor, escolha.caminho, [muro]);
    assert.ok(Math.hypot(fim.x - mob.x, fim.y - mob.y) <= 80, 'fim do caminho fora do alcance de ataque');
    assert.equal(motor.autoCacadaObterGrade(), motor.autoCacadaObterGrade(), 'grade deveria ser reaproveitada');
}

// 2. Mob cercado é ignorado; escolhe o alcançável mesmo mais longe em linha reta.
{
    const caixa = [parede(380, 200, 120, 16), parede(380, 330, 120, 16), parede(380, 200, 16, 146), parede(484, 200, 16, 146)];
    const motor = montar({ paredes: caixa });
    const preso = { x: 440, y: 250, spawn_id: 'preso' };
    const livre = { x: 100, y: 600, spawn_id: 'livre' };
    assert.equal(motor.autoCacadaEscolherAlvoAlcancavel([preso]), null, 'mob cercado não é alcançável');
    const escolha = motor.autoCacadaEscolherAlvoAlcancavel([preso, livre]);
    assert.equal(escolha.mob, livre);
}

// 3. Zona de troca de mapa fechando a passagem: mob fica inalcançável.
{
    const motor = montar({
        paredes: [parede(300, 0, 32, 560)],
        transicoes: [{ x: 280, y: 520, width: 80, height: 120 }],
    });
    assert.equal(motor.autoCacadaEscolherAlvoAlcancavel([{ x: 500, y: 300, spawn_id: 'm' }]), null);
}

// 4. Camada de colisão em tiles também bloqueia.
{
    const tiles = [];
    for (let r = 0; r < 20; r++) {
        const linha = [];
        for (let c = 0; c < 20; c++) {
            const solido = c === 10 && r < 18;
            linha.push({
                index: solido ? 5 : -1,
                collides: solido,
                getLeft: () => c * 32, getTop: () => r * 32,
                getRight: () => c * 32 + 32, getBottom: () => r * 32 + 32,
            });
        }
        tiles.push(linha);
    }
    const camada = { isTilemap: true, layer: { data: tiles }, getTileAt() {} };
    const motor = montar({ camada });
    const escolha = motor.autoCacadaEscolherAlvoAlcancavel([{ x: 500, y: 300, spawn_id: 'm' }]);
    assert.ok(escolha, 'deveria contornar a coluna de tiles');
    percorrer(motor, escolha.caminho, [{ x: 320, y: 0, w: 32, h: 576 }]);
}

// 5. Mapa aberto: vai em linha reta (um ponto só).
{
    const motor = montar({});
    const escolha = motor.autoCacadaEscolherAlvoAlcancavel([{ x: 500, y: 300, spawn_id: 'm' }]);
    assert.equal(escolha.caminho.length, 1);
}

console.log('OK: Auto Caçada contorna paredes e tiles, ignora mob cercado e zonas de troca de mapa.');
