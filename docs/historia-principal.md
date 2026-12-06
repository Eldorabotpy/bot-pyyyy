# História principal de Eldora

Roteiro aprovado em 2026-12-06. As missões ficam em `modules/missoes.py` (`QUESTS_DATA`).
Missões com `requer_monstros_na_regiao: True` aparecem como "em breve" até a região ter
monstros em `modules/game_data/map_spawns.py`; ao adicionar os spawns, elas se liberam sozinhas.

## O mistério central

Os mortos sussurram porque estão presos. Há trezentos anos, os fundadores de Eldora traíram
o Rei Eskel (o Rei Caído das Catacumbas), abriram as portas de Valdhar, a capital dele, e
levaram o povo de Valdhar até o Cristal de Mana. As almas presas no Cristal mantêm a Capital
próspera. A ordem de Selene guarda o Cristal desde a fundação.

**Vilão: Malvoren, o Arauto.** Era o conselheiro de Eskel e jurou voltar "pelas fendas do
mundo". Ele quer quebrar o Cristal para libertar as almas, e por isso parece ter razão.
O chefe da Fenda Dimensional (o "Arauto do Vazio") é a forma que ele assume quando o Vazio
o usa: o evento de raid já existente passa a fazer parte da história.

**Reviravolta 1 (fim do Ato II):** Selene sempre soube das almas presas.
**Reviravolta 2 (Ato IV):** o Cristal é mais antigo que Eldora. Ele sela o Vazio, que fica
além das Fendas. As almas foram presas para servir de guardiãs do selo. Malvoren é usado
pelo Vazio sem saber.

Sinais da jornada (`jornada.sinais`: compaixão, proteção, dever, curiosidade, prudência,
coragem, determinação, vínculo espiritual) são somados desde a caravana e decidem o final.

## Ato I: Os Sussurros (nv 1 a 25) — implementado

| Missão | NPC | Nível | Região | Resumo |
|---|---|---|---|---|
| q1 a q3 | Varek | 1 a 5 | Pradaria | Primeiros sussurros; caravana e a alma do guardião |
| q4 | Selene | 5 | Capital | Despertar de classe |
| q5 | Thorek | 7 | Capital | Ofício |
| q5b_varek_ecos_floresta | Varek | 11 | Floresta Sombria | Espectros andam para a Capital; xamãs tentam prendê-los |
| q6 | Selene | 17 | Floresta Sombria | Grimório |
| q7 | Selene | 20 | Pedreira | Reconhecimento da Capital |
| q8 (opcional) | Selene | 25 | Catacumbas | Ritual do Necromante |

## Ato II: A Coroa Partida (nv 25 a 45) — implementado

Começa em q7 (e não no ritual opcional), para que todas as classes sigam.

| Missão | NPC | Nível | Região | Alvos | Revelação |
|---|---|---|---|---|---|
| q9_varek_palavras_do_rei | Varek | 25 | Campos de Linho | 6 Banshees, 6 Espantalhos | Os mortos dos Campos eram camponeses de Eskel (brasão da coroa partida) |
| q10_selene_linho_e_cinzas | Selene | 28 | Campos de Linho | 8 Lobisomens Camponeses, 6 Vermes de Seda | O Cristal pulsa quando um espírito se dissolve; Selene pede silêncio |
| q11_varek_registro_apagado | Varek | 31 | Campos de Linho | 4 Pássaros Roc, 6 Gnomos | Registro do moleiro: a traição de Valdhar e o juramento de Malvoren |
| q12_thorek_estrada_antiga | Thorek | 35 | Pico do Grifo | 8 Harpias, 4 Grifos Jovens | Anéis de ferro com a marca do clã de Thorek |
| q13_varek_oferta_do_arauto | Varek | 39 | Pico do Grifo | 6 Corvos, 5 Elementais do Ar | Malvoren aparece e oferece aliança |
| q14_selene_o_que_ela_guardava | Selene | 43 (entrega no 45) | Pico do Grifo | 3 Wyverns Filhotes, 1 Abelha Rainha | Reviravolta 1: Selene confessa; pista para a Mina de Ferro |

## Ato III: O Coração de Ferro (nv 45 a 65) — aguardando mapas

Monstros já definidos em `monsters.py`. Quando os mapas tiverem spawns, as missões abaixo
podem entrar no mesmo formato (cadeia a partir de q14).

| Missão sugerida | NPC | Nível | Região | Alvos | Enredo |
|---|---|---|---|---|---|
| q15_thorek_veio_do_cristal | Thorek | 45 | Mina de Ferro | Kobolds Capatazes, Morcegos das Minas | O túnel de onde o Cristal foi arrancado |
| q16_selene_mineiros_sem_descanso | Selene | 48 | Mina de Ferro | Fantasmas de Mineiro, Slimes de Ferrugem | Os mineiros foram selados vivos para esconder o segredo |
| q17_varek_o_troll_e_o_selo | Varek | 52 | Mina de Ferro | Trolls da Caverna, Caranguejos de Rocha | Um selo antigo, anterior a Eldora, no fundo da mina |
| q18_thorek_bigorna_das_correntes | Thorek | 55 | Forja Abandonada | Golens de Ferro Incompletos, Autômatos | Thorek encontra a bigorna onde as correntes foram feitas |
| q19_thorek_ferreiros_fantasmas | Thorek | 59 | Forja Abandonada | Anões Ferreiros Fantasmas, Salamandras de Fogo | Os ancestrais de Thorek pedem perdão; escolha: reforjar as correntes ou quebrá-las |
| q20_selene_fogo_que_guarda | Selene | 62 (entrega no 65) | Forja Abandonada | Elementais de Fogo, Cães de Caça de Metal | Malvoren rouba a chave forjada para abrir Valdhar |

## Interlúdio: As Ruínas de Valdhar (nv 65 a 75) — região nova a criar

Região ainda sem mapa nem monstros. Sugestão de monstros: cavaleiros da guarda de Eskel,
espectros da corte, estandartes vivos e o Espectro do Rei Caído como chefe (já existe arte
de "espectro_rei_caido" e "cavaleiro_caido" na dungeon_01).

- q21: entrar em Valdhar com a chave da forja e ver a cidade congelada no instante da traição.
- q22: libertar a corte de Eskel; as escolhas de compaixão e vínculo espiritual mudam as falas.
- q23: enfrentar o Espectro de Eskel. Ao vencer, Eskel recupera a consciência e se torna aliado.
  Ele revela que Malvoren não é mais o conselheiro que conheceu.

## Ato IV: O Véu (nv 75 a 100) — aguardando mapas

| Região | Nível | Enredo |
|---|---|---|
| Pântano Maldito | 75 a 85 | Onde os traidores foram enterrados. Carniçais e espectros são os fundadores de Eldora, amaldiçoados pelo próprio Cristal. Eskel e Varek entendem que a coroa também foi vítima de algo maior. |
| Picos Gelados | 85 a 95 | Santuário da ordem de Selene. Reviravolta 2: o Cristal sela o Vazio. Gigantes Congelados e Golens de Gelo são os primeiros guardiões. Selene decide de que lado fica. |
| Deserto Ancestral | 95 a 100 | Origem do Cristal, criado pela civilização do deserto. O Faraó Maldito foi o primeiro guardião do selo, já corrompido pelo Vazio. Malvoren chega para quebrar o selo e é tomado pelo Vazio na frente do jogador. Chefe final: o Faraó com o Vazio por trás. |

**Finais (pelos sinais da jornada):**
- **Renovar o selo com almas voluntárias** (proteção, dever, prudência): as almas presas são
  libertadas e substituídas por espíritos que escolhem ficar, entre eles Eskel. Eldora continua.
- **Libertar todas as almas e enfrentar o Vazio** (compaixão, coragem, vínculo espiritual):
  o Cristal se apaga, a Capital perde a magia e o jogador sela as Fendas pela própria força.
- Malvoren pode ser salvo no fim se o jogador o ouviu no Pico (escolha `ouvir_malvoren` em q13).

## Observações para implementar os próximos atos

- Use `requer_monstros_na_regiao` e `regiao_objetivo` para que as missões esperem o mapa.
- A arte de mapa dos monstros vai em `static-img/assets/mob/<regiao>/<id>.png` (tira de 6
  quadros de 256 px) e a de combate em `assets/mob/combate/<regiao>/<id>.png` (600x548).
- Thorek abre a janela de missões pelo servidor sempre que tiver uma etapa disponível.
