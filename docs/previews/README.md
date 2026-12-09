# Previews — Strike War Team 2 Beta

Imagens geradas por `docs/blender/render_previews.py` (Blender 4.2.3,
Cycles CPU, luz de estúdio, fundo limpo). São **renders Blender** dos
modelos próprios do projeto — **não são screenshots do jogo** (menu, loja
e HUD reais devem ser capturados do jogo, noutra frente).

Regenerar tudo (a partir da raiz do repositório):

```sh
blender -b --python docs/blender/render_previews.py
# ou só um grupo: -- --so soldado|personagens|folha|faccoes|props|props-folha|mapa
```

## Soldado base (aprovado)
- `render-soldado-frente.png` · `render-soldado-costas.png`

## Personagens (11 operadores, variantes sobre a base)
- `render-personagens-folha.png` — folha com os 11 + base, etiquetada
- `render-personagem-operador_alpha.png` — Vasco "Alpha" (ASSALTO)
- `render-personagem-espectro_silva.png` — Diogo "Espectro" (RECON, capuz + supressor)
- `render-personagem-sentinela_kosta.png` — Helena "Sentinela" (ATIRADORA, arma longa/mira)
- `render-personagem-nomada_vega.png` — Mateus "Nómada" (BREACHER, máscara + placa)
- `render-personagem-fantasma_zero.png` — Unidade "Zero" (ELITE OPS, visor/placas)
- `render-personagem-falcao_mendes.png` — Inês "Falcão" (SNIPER, boné + arma longa)
- `render-personagem-muralha_rocha.png` — Rui "Muralha" (SUPORTE, ombreiras + tambor)
- `render-personagem-capitao_ramos.png` — Capitão Ramos (COMANDO, boina + antena)
- `render-personagem-sargento_lima.png` — Sargento Lima (ASSALTO PESADO, máscara + ombreiras)
- `render-personagem-medica_costa.png` — Marta "Costa" (MÉDICA, cruz + mochila branca)
- `render-personagem-atirador_reis.png` — Tomás "Reis" (MARKSMAN, visor + arma longa)

## Facções (sobre o Alpha)
- `render-faccoes-folha.png` — Humanos · Cyborgs (visor/placas/núcleo) ·
  Mercenários (máscara/ombreiras/bandoleira)

## Props de mapa
- `render-props-folha.png` — folha com os 8 props, etiquetada
- `render-prop-caixa_militar.png` · `render-prop-barreira.png` ·
  `render-prop-barril.png` · `render-prop-cone.png` ·
  `render-prop-placa_sinalizacao.png` · `render-prop-modulo_ponte.png` ·
  `render-prop-portal_tunel.png` · `render-prop-sacos_areia.png`

## Mapa (composição)
- `render-mapa-composicao.png` — diorama simples (avenida, portal de túnel,
  módulo de ponte, barreiras, caixas, barris, cones, placa, sacos de areia
  e 3 soldados) para mostrar as peças juntas; não é um mapa do jogo.

## Bazuca (composição)
- `composicao-bazuca-loja.png` — composição ilustrativa (PIL) da bazuca/loja:
  tubo ao ombro com ogiva, cartão de stats (6000 PTS, 1+3 foguetes/partida,
  recarga 3,5 s, dano 165/raio 6,5 m) e grelha das 6 armas. Não é screenshot
  do jogo nem render do modelo 3D.

## Mapas e rota secreta (composições esquemáticas PIL)
- `composicao-tunel-secreto.png` — passagem de serviço: entrada escondida na
  parede oeste do túnel (z=20) → saída atrás de barreira junto ao portão
  vermelho (z=-34), desenhada com as coordenadas reais do `mapData`.
- `composicao-lugar-abandonado.png` — Oficina Abandonada (SE, carro queimado)
  e espelho NE Armazém em Ruínas.
- `composicao-mapa-atualizado.png` — mapa completo com props novos e waypoints.
- `composicao-mapa-porto-docas.png` — mapa novo Porto das Docas (amanhecer).
- `composicao-mapa-vila-abandonada.png` — mapa novo Vila Abandonada (crepúsculo).

São **composições esquemáticas geradas por PIL** a partir das coordenadas do
código — não são screenshots do jogo nem renders 3D.

## Identidade por mapa (arte gerada do projeto + composição)
Painéis da folha de mapas gerada para o projeto (originais
`media-generation-*.webp` nesta pasta), recortados sem o texto/moldura
gerados e usados nos cartões do seletor de mapas
(`src/assets/images/mapa-*.webp`, 640×400). Marco/clima de
`mapConfigs.ts`. **Não são screenshots do jogo.**
- `composicao-identidade-bairro.png` — Torre do Relógio, avenida ao entardecer.
- `composicao-identidade-industrial.png` — hangar, contentores e grua.
- `composicao-identidade-labirinto.png` — torre de vigia ciano, lua e névoa.
- `composicao-identidade-porto.png` — farol, gruas e docas ao amanhecer.
- `composicao-identidade-vila.png` — capela em ruínas com sino, árvores mortas.

## Menu principal e loading (composições com os assets reais)
- `menu-principal.png` — hero do menu em retrato (telemóvel) e paisagem
  (PC/horizontal) com os cartões dos 5 mapas. Não é screenshot.
- `loading-mapa.png` — loading após selecionar o mapa: cena recortada da
  imagem gerada (sem painéis/textos fictícios), nome do mapa, dica e barra
  de progresso da UI. Não é screenshot.
- `minimapa.png` — réplica PIL do minimapa em jogo (fundo tático detalhado,
  marcadores azul/vermelho) em tamanho telemóvel e PC. Não é screenshot.
- Regenerar assets/previews: `python3 docs/previews/gerar_identidade_menu.py`
  (a partir da raiz; escreve também os WebP em `src/assets/images/`).

## Arma/morte/física (composição)
- `composicao-arma-morte-fisica.png` — composição (projeção ortográfica
  das bounding boxes reais do rig, não screenshot nem render Blender):
  mirar sem a arma atravessar o torso, levantamento da arma junto a uma
  parede (weapon clearance), corrida, salto e quedas de morte
  direcionais (de costas e lateral) assentes no chão.

## Arsenal — preview do operador (composição)
- `composicao-arsenal-preview-melhorado.png` — composição ilustrativa
  (PIL, identificada na própria imagem; **não é screenshot do jogo**):
  render Blender do Operador Alpha de corpo inteiro com margem sobre
  pedestal/anel, halo de estúdio, botões Modelo Blender/Ver Arma,
  arrastar 360°, grelha das 6 armas com preços reais (MPX-9 1800 PTS,
  SCAR-H 3200 PTS, Bazuca 6000 PTS) e painel da bazuca. Representa o
  enquadramento/luz novos do preview 3D do arsenal; a captura real deve
  ser feita no jogo.

Nota: PNGs quantizados para 256 cores (qualidade visual mantida, ~3× mais
leves para o repositório); regenerar com o script acima volta a produzir
os renders originais sem quantização.

## Pickups, escudo, cobertura GTA e zoom (composições esquemáticas)
Geradas por `python3 docs/previews/gerar_pickups_cobertura.py` a partir das
regras/coordenadas reais (`src/game/pickups.ts`, `mapData.ts`). São
**composições esquemáticas identificadas na própria imagem — não são
screenshots nem renders do jogo**; a captura real deve ser feita em jogo.
- `composicao-caixa-misterio.png` — caixa mistério: interação E/ABRIR,
  canal 0,55 s, cooldown 45 s e tabela de raridades (comum/raro/épico/
  lendário, sem desbloqueios permanentes).
- `composicao-escudo.png` — escudo de energia: pickup +40 (máx. 50),
  bolha ciano no soldado, barra no HUD e percentagens de absorção.
- `composicao-vida-central.png` — vida central na ponte (0, 3,4, -2,2),
  +55 vida/+15 colete, cooldown 20 s, disputada entre as duas bases.
- `composicao-cobertura-gta.png` — encostar à parede (X/botão COBERTURA),
  deslizar ao longo dela e espreitar (peek) ao mirar/disparar.
- `composicao-zoom-mira.png` — zoom ADS ajustável 0,8x–1,5x (+/- e roda
  do rato), persistido.
