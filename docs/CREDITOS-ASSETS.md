# Créditos de assets — Strike War Team 2 Beta

Todos os assets novos desta fase são **grátis e próprios**, gerados proceduralmente
em código (sem downloads externos), pelo que não há custos nem licenças de terceiros:

- **Texturas 3D** (asfalto, betão, tijolo, passeio, céu, madeira, perigo):
  geradas em `src/game/proceduralMaterials.ts` — obra própria do projeto.
- **Padrões de skins de armas** (Areia Tática, Gelo Ártico, Vulcão):
  gerados em `src/game/soldierModel.ts` (`getSkinPatternTexture`) — obra própria.
- **Tecido/metal dos soldados e armas**: texturas canvas em `src/game/soldierModel.ts`.
- **Sons**: síntese procedural Web Audio em `src/game/audioEngine.ts`
  (tiros, recargas, passos, granadas, explosão, rádio, ambiente) — sem ficheiros de áudio.
- **Imagens de menu/loading/facções** (`src/assets/images/*.webp`):
  imagens do próprio projeto (geradas no Google AI Studio pelo autor),
  otimizadas para WebP; originais guardados em `docs/referencias/imagens-originais/`.
- **Ícones de interface**: biblioteca `lucide-react` já incluída no projeto
  (licença ISC, uso livre).

Se no futuro forem adicionados assets externos, usar apenas fontes com licença
clara CC0/equivalente (ex.: Kenney.nl, ambientCG, Poly Haven) e registar aqui
fonte, autor e licença de cada ficheiro.
- **Soldado tático Blender** (`docs/blender/soldado-tatico.blend`):
  modelado proceduralmente por script próprio do projeto
  (`docs/blender/criar_soldado.py`, Blender 4.2) — obra própria, sem
  modelos/texturas externos. A versão web leve é gerada pelo mesmo script
  para `src/game/blenderSoldierData.ts` (primitivas parametrizadas) e
  reconstruída por `src/game/blenderSoldier.ts`; JSON intermédio em
  `docs/blender/soldado-tatico.json`.

## Áudio — música, SFX e vozes de rádio (2026-12-09)

- **Método: 100% procedural/próprio, 0 KB de ficheiros de áudio, sem
  downloads nem assets externos** (logo sem licenças de terceiros a registar).
  Tudo é gerado em tempo real em `src/game/audioEngine.ts` com Web Audio:
  - **Música de menu** (composição original em Ré menor, 88 BPM, loop de
    8 compassos Dm–Dm–Bb–Gm–Dm–Dm–Bb–A: baixo pulsante, pad detunado,
    percussão suave, arpejo com delay pontuado, motivo melódico) e
    **variante de loja** mais calma (76 BPM, Dm–Bb–F–Gm), sequenciadas por
    lookahead scheduler, com bus próprio, fades e reverb de convolução cujo
    impulso é gerado por código.
  - **SFX sintetizados**: tiros por arma (estalo + corpo + cauda, dentro do
    áudio espacial/oclusão), recarga mecânica, passos por superfície,
    salto/aterragem, granada/explosão, dano/abate, UI (clique/compra/erro),
    bip de rádio, ambiente.
  - **Vozes de rádio de soldados em pt-PT**: `speechSynthesis` do navegador/
    sistema operativo do próprio telemóvel (voz instalada no aparelho, sem
    ficheiros nem custos), com beeps/estática procedurais à volta. Sem voz
    portuguesa disponível, fica só o texto do feed. Nenhuma gravação de
    terceiros é incluída ou descarregada pelo jogo.

## Variantes de personagens/facções e props de mapa Blender (2026-12-09)

- **Origem 100% própria, sem assets externos nem licenças de terceiros.**
  Tudo modelado proceduralmente por scripts do projeto no Blender 4.2.3:
  - **Variantes dos 11 operadores e 3 facções**
    (`docs/blender/criar_variantes.py` → `docs/blender/variantes.blend` +
    `variantes.json` + `src/game/blenderSoldierVariants.ts`): peças extra
    (arma longa/mira de sniper, cruz/mochila da médica, ombreiras do pesado,
    capuz do recon, visor/placas do cyborg, máscara do mercenário, boina,
    boné, bandoleira…), paleta e escala de silhueta sobre o soldado base
    aprovado — sem ficheiros pesados por personagem. Reconstruídas na web
    por `src/game/blenderSoldier.ts`
    (`buildBlenderSoldierPreview(team, accent, { characterId, faction })`),
    usadas no preview «Modelo Blender» do arsenal.
  - **Props de mapa** (`docs/blender/criar_props.py` →
    `docs/blender/props.blend` + `props.json` +
    `src/game/blenderPropsData.ts`): caixa militar, barreira de betão,
    barril, cone, placa de sinalização, módulo de ponte, portal de túnel e
    sacos de areia, em primitivas parametrizadas leves reconstruídas por
    `src/game/blenderProps.ts` (geometrias/materiais partilhados). No jogo
    entram, por agora, os barris detalhados e caixas militares nos cantos
    mortos do perímetro dos mapas (`buildMapPolish` em
    `src/game/worldBuilder.ts`), sem colisões nem layout novos; os restantes
    props estão prontos para colocação futura.
  - **Previews** (`docs/previews/render-*.png`, gerados por
    `docs/blender/render_previews.py`): renders Blender de estúdio do
    soldado (frente/costas), de cada operador, folha de personagens, folha
    de facções, cada prop, folha de props e uma composição simples de mapa.
    São **renders**, não screenshots do jogo; menu/loja/HUD reais ficam para
    capturas do jogo noutra frente. Índice em `docs/previews/README.md`.

## Texturas fotográficas CC0 — ambientCG (2026-12-09)

A pedido do João («se está grátis para uso, devemos usá-lo»), as superfícies
principais dos 3 mapas passaram a usar **texturas fotográficas reais livres**,
em vez de só procedural. Fonte única: **ambientCG** (Lennart Demes), todos os
assets sob **Creative Commons CC0 1.0 Universal** (domínio público: uso
comercial e redistribuição permitidos, sem atribuição obrigatória — registada
aqui na mesma). Nenhum mapa/textura de CS:GO ou de outro jogo comercial foi
copiado; as referências de lugar são genéricas (bairro europeu, armazém
industrial, estação/túnel azulejado).

Descarregados os packs 1K-JPG oficiais (`ambientcg.com/get?file=<ID>_1K-JPG.zip`)
e otimizados para telemóvel em `src/assets/textures/` (**~164 KB no total**,
18 ficheiros WebP): cor a 512px, normal OpenGL + ORM empacotado
(R=AO, G=roughness, B=metalness) a 256px, roughness dos dielétricos
remapeada para não parecer molhado. No jogo entram por cima do canvas
procedural (que fica como fallback instantâneo se um ficheiro falhar),
mantendo repeat/wrap/anisotropia e a qualidade automática.

| Ficheiros em `src/assets/textures/` | Asset ambientCG (CC0) | Onde entra |
|---|---|---|
| `asphalt010_{color,normal,orm}.webp` (26+1,8+2,1 KB) | [Asphalt010](https://ambientcg.com/a/Asphalt010) | chão da avenida (bairro), tabuleiro da ponte, chão do Labirinto Noturno |
| `concrete034_{color,normal,orm}.webp` (5,4+4,3+0,4 KB) | [Concrete034](https://ambientcg.com/a/Concrete034) | paredes perimetrais, barreiras, pilares, casas do labirinto/industrial |
| `bricks097_{color,normal,orm}.webp` (34+8,1+5,4 KB) | [Bricks097](https://ambientcg.com/a/Bricks097) | casas enteráveis do bairro (tinta leve por casa) e quiosque de tijolo |
| `corrugatedsteel005_{color,normal,orm}.webp` (22+2,3+12 KB) | [CorrugatedSteel005](https://ambientcg.com/a/CorrugatedSteel005) | chapa ondulada industrial: perímetro/telhado do hangar, contentores, bidões, cacifos, `metalDark` |
| `tiles141_{color,normal,orm}.webp` (33+1+1,9 KB) | [Tiles141](https://ambientcg.com/a/Tiles141) | paredes do túnel oeste e do subterrâneo (azulejo tipo estação, tint frio) |
| `wood095_{color,normal,orm}.webp` (6,7+0,7+0,3 KB) | [Wood095](https://ambientcg.com/a/Wood095) | paletes e tampos de bancada (`woodPlank`) |

Consultados e **não** usados: Tiles074 (xadrez de mármore), Tiles093
(pedra irregular escura) e CorrugatedSteel009 (nervuras horizontais) —
descarregados para inspeção, nenhum ficheiro ficou no projeto. Poly Haven e
Kenney (também CC0) foram consultados como alternativas; não foi preciso
misturar fontes. Props/peças 3D externos não entraram nesta fase: os props
Blender próprios já cobrem barris/caixas e um modelo externo pesaria sem
mudar o layout (que está fechado).

**Continua procedural/próprio** (canvas em `proceduralMaterials.ts`):
passeio, chão das casas, diamond plate, caixa de madeira com armação,
faixas de perigo, folhagem/casca, céu, placas de callout e o novo
vestuário de lugar — placas de rua genéricas («Rua das Flores», «Rua do
Porto»), «Armazém 3», «Saída», «Setor 7», números de porta (12/27/48/63),
grafitti abstrato sem letras e setas/linhas de paragem pintadas na avenida.
Sem marcas, nomes ou arte de terceiros.

## Arte gerada do menu, mapas e loading (2026-12-09)

- **Origem própria/gerada para o projeto** (geração de imagem a pedido do
  João, sem assets de terceiros nem licenças externas). Originais guardados
  em `docs/previews/media-generation-*.webp`; os ficheiros usados no jogo são
  recortes otimizados em WebP gerados por
  `docs/previews/gerar_identidade_menu.py`:
  - **Folha de identidade dos 5 mapas** (1920×1280) →
    `src/assets/images/mapa-{bairro,industrial,labirinto,porto,vila}.webp`
    (640×400, 21–40 KB cada), usados nos cartões do seletor de mapas.
    Recortados só os painéis de cena — o texto/moldura gerados ficaram de
    fora; nomes, tags, marcos e clima vêm da UI (`mapConfigs.ts`).
  - **Hero principal do menu** (retrato 1152×2048: soldado azul, equipa
    vermelha, ponte e túnel) → `menu-hero-retrato.webp` (768×1365, 90 KB,
    fundo telemóvel) e `menu-hero-paisagem.webp` (1280×720, 42 KB, fundo
    PC/horizontal e capa do cartão do menu; composição com fundo desfocado
    da mesma imagem).
  - **Imagem de loading do mapa** (1920×1280) → `loading-mapa-retrato.webp`
    (768×1024, 59 KB) e `loading-mapa-paisagem.webp` (1280×720, 34 KB),
    usados no ecrã de loading (arranque e entrada na partida). Recortada
    só a cena central (ponte/túnel, azul vs vermelho): os painéis e textos
    fictícios da imagem gerada (nomes de jogadores, mapas inexistentes,
    percentagens) **não** entraram no jogo — mapa selecionado, dica e
    progresso são da UI.
- Previews de composição (não screenshots) em `docs/previews/`:
  `composicao-identidade-*.png`, `menu-principal.png`, `loading-mapa.png`
  e `minimapa.png`.

## Arsenal 128 RETROFLESHED — avaliado, ainda NÃO integrado (2026-12-09)

- **Fonte:** https://retrofleshed.itch.io/arsenal-128-free-3d-guns (v2.1)
- **Licença dos modelos:** gratuita para projetos comerciais e pessoais,
  sem royalties e sem crédito obrigatório (menção a RETROFLESHED
  apreciada); proibido revender/republicar os assets como pack/biblioteca
  ou dataset de treino de IA. **Áudio:** CC0 (Free Firearms SFX Library).
- **Estado:** nenhum ficheiro deste pack entrou no jogo. Downloads são
  zips únicos grandes (256px: 168 MB; áudio: 62 MB) via fluxo interativo
  do itch.io; integração fica planeada só com armas selecionadas em
  LOD2/256px e sons OGG selecionados, mantendo os nomes fictícios do
  jogo (VK-7, M870, AWP-X, MPX-9, SCAR-H, Bazuca) sem marcas na UI.

## Personagens grátis + faca + economia online (2026-12-09)

- **Imagens de menu geradas com IA** (originais em `docs/previews/`,
  otimizadas 640px WebP em `src/assets/images/`): Zorvax o Alien
  (`personagem-alien-zorvax.webp`), Núcleo-9 supercomputador
  (`personagem-robo-nucleo9.webp`) e Capitão Barbatanas peixe pirata
  (`personagem-peixe-barbatanas.webp`) — desenhos originais, sem copiar
  One Piece nem outras obras, coerentes com os modelos 3D no jogo.
- **Modelos 3D**: variantes próprias no rig articulado
  (`soldierModel.ts`) e no preview Blender (`blenderSoldierVariants.ts`,
  variantes acrescentadas à mão ao ficheiro gerado).
- **Faca**: modelo, animações e sons procedurais próprios.
- **Economia**: personagem/personalização base grátis; extras pagos com
  pontos/XP transferem do offline para o online; loja online com itens
  exclusivos e preços +18% (`onlinePrice` em `customization.ts`).
