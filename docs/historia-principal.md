# História principal de Eldora

Versão 2 do roteiro (2026-12-06), proposta para aprovação. A versão 1 já está no ar até o Ato II.
As missões ficam em `modules/missoes.py` (`QUESTS_DATA`). Missões com
`requer_monstros_na_regiao: True` aparecem como "em breve" até a região ter monstros em
`modules/game_data/map_spawns.py`; ao adicionar os spawns, elas se liberam sozinhas.

## A história em uma página

Há trezentos anos existia o reino de Valdhar, do Rei Eskel. Os fundadores de Eldora o traíram:
abriram as portas da cidade à noite e levaram o povo até o Cristal de Mana, que hoje brilha na
Capital. As almas presas no Cristal mantêm Eldora próspera, e por isso os mortos sussurram.

Mas o Cristal não foi criado por Eldora. Ele veio pelo mar, trazido por um povo antigo que fugiu
de uma terra destruída pelo Vazio, a força que existe além das Fendas. O Cristal é um selo, e as
almas foram presas para servir de guardiãs. Os fundadores de Eldora sabiam disso e escolheram o
povo de Eskel como sacrifício.

**Vilão: Malvoren, o Arauto.** Conselheiro de Eskel, jurou voltar "pelas fendas do mundo". Quer
quebrar o Cristal para libertar as almas e parece ter razão, mas o Vazio o usa sem que ele saiba.
O chefe da Fenda Dimensional (Arauto do Vazio) é a forma dele tomada pelo Vazio, e as invasões
são o Vazio testando as defesas do mundo.

**O mar.** Parte do povo de Valdhar fugiu de navio levando metade da chave do selo. O povo que
trouxe o Cristal também veio do outro lado do mar. No fim, o jogador descobre outros selos além do
oceano, nas **Terras de Além-Bruma**, e o epílogo é reconstruir o navio de Valdhar e partir: o novo território.

**Elenco fixo.** Varek (soldado leal à coroa que descobre a traição), Selene (guardiã do Cristal
que escondeu a verdade), Thorek (descendente dos ferreiros que forjaram as correntes), Eskel (o
rei traído, que vira aliado) e Malvoren (o vilão trágico).

## Escolhas com consequência

As respostas das missões somam sinais (compaixão, proteção, dever, curiosidade, prudência,
coragem, determinação, vínculo espiritual). Hoje elas não mudam nada visível. Proposta:

1. **Na hora:** cada resposta das 3 primeiras missões dá um prêmio diferente. Proteger dá poções
   de cura, observar dá XP extra e avançar dá ouro.
2. **Traço da jornada:** o sinal mais forte vira um título no perfil (Protetor, Estudioso,
   Destemido, Ouvinte dos Mortos) e muda falas de Varek, Selene e Thorek nos atos seguintes.
3. **A alma da caravana:** quem ajudou ou escutou a alma da estrada (q3) a reencontra no Ato IV.
   Ela era um soldado de Eskel e passa a guiar o jogador dentro do Cristal.
4. **O Necromante** continua liberado pelas escolhas da caravana (já funciona assim).
5. **O final** depende do traço mais forte e de ter ouvido Malvoren no Pico.

## Ato I: Os Sussurros (nv 1 a 25)

Correções propostas: objetivos reais em vez de só subir de nível, prêmio na conversa com Selene,
menos material na missão 6 e missões novas para cobrir os buracos de 7 a 11, 11 a 17 e 20 a 25.

| Missão | NPC | Nível | Região | Objetivo | Status |
|---|---|---|---|---|---|
| q1 O Primeiro Dever | Varek | 1 | Pradaria | Derrotar 5 Slimes Verdes (antes: só subir ao nv 2) | mudar |
| q2 As Defesas da Fronteira | Varek | 2 a 4 | Pradaria | Derrotar 8 slimes variados na estrada da caravana | mudar |
| q3 O Sinal da Caravana | Varek | 4 | Pradaria | Proteger a caravana (como hoje) | manter |
| q4 O Despertar da Centelha | Selene | 5 | Capital | Despertar de classe, agora com ouro e poções | mudar |
| q5 A Voz do Aço e da Terra | Thorek | 7 | Capital | Escolher ofício | manter |
| q5a A Coroa das Gosmas | Varek | 8 | Pradaria | Derrotar o Rei Slime, que engoliu um fragmento de cristal caído da caravana; o fragmento sussurra | nova |
| q5b Ecos sob as Árvores | Varek | 11 | Floresta | Espectros andam para a Capital | no ar |
| q5c Túmulos sem Nome | Selene | 14 | Floresta | 5 Ents Jovens e 3 Lobos Alfa; os Ents guardam túmulos sem nome no coração da floresta. Selene estuda o fragmento e fica inquieta | nova |
| q6 O Grimório | Selene | 17 | Floresta | 10 Ectoplasmas e 10 Couros de Lobo Alfa (antes: 15 e 30) | mudar |
| q7 Reconhecimento da Capital | Selene | 20 | Pedreira | Como hoje | manter |
| q7b Muralhas de Lápides | Varek | 22 | Pedreira | 3 Basiliscos Jovens e 4 Gárgulas; as pedras das muralhas da Capital eram lápides arrancadas daqui, e o buraco leva às Catacumbas | nova |
| q7c A Última Palavra do Rei | Varek | 24 | Catacumbas | Derrotar o Rei Caído, obrigatório para todas as classes; ele diz "fui traído pela coroa que vocês servem" | nova |
| q8 Ritual do Necromante | Selene | 25 | Catacumbas | Opcional, como hoje | manter |

## Ato II: A Coroa Partida (nv 25 a 45) — no ar

Campos de Linho e Pico do Grifo. Ajuste proposto só no texto: o registro do moleiro (q11) passa a
contar também que "os últimos navios de Valdhar partiram para o oeste, além do Mar das Brumas".

| Missão | NPC | Nível | Região | Revelação |
|---|---|---|---|---|
| q9 As Palavras de um Rei Morto | Varek | 25 | Campos | Os mortos dos Campos eram camponeses de Eskel |
| q10 Linho e Cinzas | Selene | 28 | Campos | O Cristal pulsa quando um espírito se dissolve |
| q11 O Registro Apagado | Varek | 31 | Campos | A traição de Valdhar, o juramento de Malvoren e os navios |
| q12 Asas sobre a Estrada Antiga | Thorek | 35 | Pico | Correntes com a marca do clã de Thorek |
| q13 A Oferta do Arauto | Varek | 39 | Pico | Malvoren oferece aliança |
| q14 O Que a Arquimaga Guardava | Selene | 43 a 45 | Pico | Selene confessa que sempre soube |

## Ato III: O Coração de Ferro (nv 45 a 65) — Mina no ar; Forja pronta, "em breve" até ter mapa

| Missão | NPC | Nível | Região | Enredo |
|---|---|---|---|---|
| q15 O Veio do Cristal | Thorek | 45 | Mina de Ferro | O túnel de onde o Cristal foi tirado... mas o Cristal não nasceu ali: foi enterrado |
| q16 Mineiros sem Descanso | Selene | 48 | Mina | Os mineiros foram selados vivos para esconder o segredo |
| q17 O Selo Mais Antigo | Varek | 52 | Mina | Inscrições de um povo que "veio do mar fugindo da escuridão" |
| q18 A Bigorna das Correntes | Thorek | 55 | Forja Abandonada | A bigorna onde as correntes foram feitas |
| q19 Ferreiros Fantasmas | Thorek | 59 | Forja | Os ancestrais de Thorek pedem perdão; Thorek jura forjar algo que liberte em vez de prender |
| q20 O Fogo que Guarda | Selene | 62 a 65 | Forja | Malvoren rouba a chave de Valdhar forjada ali |

## Interlúdio: As Ruínas de Valdhar (nv 65 a 75) — região nova a criar

Antiga capital portuária de Eskel. Cobre o buraco de nível entre a Forja e o Pântano. O navio real
está afundado no cais. Sugestão de monstros: guardas de Eskel,
espectros da corte, estandartes vivos; chefe Espectro de Eskel (já há arte de
`espectro_rei_caido` e `cavaleiro_caido`).

- q21 A Cidade Parada no Tempo: Valdhar congelada no instante da traição.
- q22 A Corte que Ficou: libertar a corte; o traço da jornada muda as falas.
- q23 O Rei Desperto: vencer o Espectro de Eskel, que recupera a consciência e vira aliado. Ele
  conta que a rainha partiu de navio com metade da chave do selo, e que Malvoren mudou.

## Ato IV: O Véu (nv 75 a 100) — aguardando spawns

| Região | Nível | Enredo |
|---|---|---|
| Pântano Maldito | 75 a 85 | Onde os fundadores de Eldora foram enterrados, amaldiçoados pelo próprio Cristal. Varek precisa decidir se a coroa merece perdão. |
| Picos Gelados | 85 a 95 | Santuário da ordem de Selene. Revelação: o Cristal é um selo sobre o Vazio. A alma da caravana reaparece. Selene escolhe de que lado fica. |
| Deserto Ancestral | 95 a 100 | Ruínas do povo que trouxe o Cristal pelo mar. O Faraó Maldito foi o primeiro guardião, corrompido pelo Vazio. Malvoren é tomado pelo Vazio diante do jogador. Chefe final: o Faraó com o Vazio por trás. |

**Finais** (pelo traço mais forte):
- **Renovar o selo com almas voluntárias** (proteção, dever, prudência): as almas presas são
  libertadas e substituídas por espíritos que escolhem ficar, entre eles Eskel.
- **Libertar as almas e enfrentar o Vazio** (compaixão, coragem, vínculo espiritual): o Cristal se
  apaga e a Capital perde parte da magia, mas os mortos descansam.
- Quem ouviu Malvoren no Pico consegue arrancá-lo do Vazio no último momento.

Nos dois finais o selo só segura o Vazio por um tempo: a raiz dele está do outro lado do mar.

## Epílogo e gancho: a viagem de barco (nv 100)

- Depois do final, Selene descobre que o Cristal de Eldora é só um de vários selos, e que os
  outros ficam do outro lado do oceano, nas **Terras de Além-Bruma**, para onde a rainha fugiu.
- **O navio de Valdhar:** o jogador resgata o navio real afundado em Valdhar e o reconstrói no Cais da Bruma, com
  madeira da Floresta, velas de linho dos Campos, ferro da Mina forjado por Thorek e a bênção de
  Eskel. É uma missão de coleta que passa pelas profissões e pelas regiões do jogo inteiro.
- Varek, Selene e Eskel embarcam com o herói. A partida abre o novo território.
- Os dois finais continuam valendo: mudam quem embarca de bom humor e o que o selo deixou para trás.
- Para o novo território passar do nível 100 será preciso aumentar o `MAX_LEVEL`. Essa decisão
  fica para quando o território for criado.

**Porto (decidido em 2026-12-07):** a partida acontece num mapa pequeno só de porto, o **Cais da
Bruma**, ao lado das Ruínas de Valdhar. O navio real é resgatado do fundo do cais de Valdhar e
reconstruído no Cais da Bruma, onde também ficam o estaleiro, o embarque e os NPCs da partida.

## Observações para implementar

- Use `requer_monstros_na_regiao` e `regiao_objetivo` para que as missões esperem o mapa.
- Arte de mapa dos monstros: `static-img/assets/mob/<regiao>/<id>.png` (tira de 6 quadros de
  256 px). Arte de combate: `assets/mob/combate/<regiao>/<id>.png` (600x548).
- Thorek abre a janela de missões pelo servidor sempre que tiver uma etapa disponível.
- A morte do Rei Caído só conta hoje para a missão q8 (`modules/player/stats.py`); a q7c precisa
  que esse registro passe a valer para qualquer missão que peça o Rei Caído.
