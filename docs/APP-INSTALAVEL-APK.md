# Strike War Team 2 Beta — app instalável (PWA) e caminho para APK

Objetivo: jogar a partir do ecrã principal, sem abrir o browser, e contra bots
mesmo sem internet. Estado a 2026-12-09: **PWA implementada**; APK apenas
documentado (nada assinado nem publicado).

## 1. O que já está feito (PWA)

| Ficheiro | Para quê |
|---|---|
| `public/manifest.webmanifest` | Nome, ícones, `display: fullscreen` (com fallback standalone), cores, screenshots, `start_url`/`scope` relativos (`./`) |
| `public/icons/icon-192.png`, `icon-512.png` | Ícones de instalação (gerados do `menu-hero-retrato.webp` existente: soldado azul + vermelhos + título) |
| `public/icons/icon-maskable-512.png` | Variante maskable (arte dentro da zona segura do Android) |
| `public/icons/apple-touch-icon.png`, `favicon-32.png` | iOS / separador do browser |
| `public/screenshots/*.jpg` | Screenshots do manifest (UI de instalação rica no Android), dos assets existentes |
| `public/sw.js` | Service worker offline (ver estratégia abaixo) |
| `index.html` | Meta tags PWA/Apple + registo do SW com guardas |

Tudo com caminhos relativos: funciona servido da raiz, de uma subpasta ou da
`dist/` estática, sem tocar no servidor nem no código do jogo.

### Como instalar

- **Android (Chrome):** abrir o link do jogo (HTTPS, página de topo) e
  tocar em **INSTALAR APP** no menu do jogo quando o Chrome oferece a
  instalação; se o convite ainda não estiver disponível, o botão mostra as
  instruções (menu ⋮ → **Instalar app** / **Adicionar ao ecrã principal**).
  Fica com ícone próprio, abre fullscreen, sem barra de browser.
- **iPhone/iPad (Safari):** Partilhar → **Adicionar ao ecrã principal**.
  O iOS não mostra convite automático; é sempre manual.
- **PC (Chrome/Edge):** ícone de instalar na barra de endereço.

### Offline: o que funciona e o que não

- Depois de **uma visita com rede**, o SW guarda o shell + todos os assets do
  build atual (descobre-os do `index.html` e do bundle JS no install).
  A partir daí, **contra bots (e modos locais) joga-se sem internet**.
- **Salas online com amigos continuam a precisar de rede e do servidor** —
  o SW nunca interceta `socket.io` nem `/api/`.
- Fontes do Google: ficam em cache depois da primeira visita; sem elas, o
  jogo usa fontes do sistema (não parte).
- Espaço guardado: ~2–3 MB (o tamanho da `dist/`), com tecto de 120 ficheiros
  em cache (os mais antigos de builds anteriores são apagados).

### Atualizações sem ficar preso em cache velha

- Navegação **network-first** (timeout 4 s): com rede entra sempre a versão
  nova; sem rede/rede lenta abre a última guardada e atualiza em segundo plano.
- Assets com hash do Vite: **cache-first** (nome novo = ficheiro novo, nunca
  conteúdo velho com nome novo).
- Sem reload forçado a meio de uma partida: a versão nova entra no próximo
  arranque. O SW verifica atualizações ao voltar à app (`visibilitychange`).
- Válvula de escape de suporte: abrir o jogo com **`?nosw`** desregista o SW
  e limpa a cache do jogo.

### Guardas (para não partir o que está bem)

- O SW **só regista em página de topo e contexto seguro** (HTTPS/localhost).
  Dentro de um iframe embutido (ex.: o espaço Muse) não regista — não mexe
  na cache nem nas atualizações desse espaço. Consequência honesta: **a
  instalação faz-se a partir do link direto do jogo, não de dentro do espaço
  embutido**; o browser não oferece instalar PWAs de dentro de iframes.
- **Nunca em dev** do Vite (bundle servido de `/src/`): HMR intacto.
- Botão **INSTALAR APP** no menu principal: usa `beforeinstallprompt`
  quando o browser o oferece e, quando não oferece (iframe, iOS ou critérios
  ainda não cumpridos), abre instruções Android/iPhone. Some quando a app já
  está instalada/standalone.

### Limites honestos da PWA

1. Precisa de estar servida por **HTTPS num endereço estável** para instalar
   (localhost só para testes). Sem domínio/hosting próprio, o link tem de ser
   o que já serve o jogo em página de topo.
2. No iOS, a cache pode ser apagada pelo sistema se a app não for usada
   durante muito tempo; volta a descarregar na visita seguinte com rede.
3. Não aparece na Play Store/App Store nem gera ficheiro `.apk` para enviar
   por WhatsApp etc. Para isso, ver a secção 2.
4. O desempenho é o do browser/WebView do aparelho (igual ao jogo web atual).

## 2. Caminho para APK / loja (não executado)

Duas vias reais. Recomendação: **Capacitor**, porque o objetivo é jogar sem
ir à web — empacota a `dist/` dentro da app (offline desde o primeiro
arranque, sem depender de hosting). A TWA só faz sentido se houver um domínio
HTTPS estável e se quiserem atualizações instantâneas via web.

| | Capacitor (recomendado) | TWA (Bubblewrap/PWABuilder) |
|---|---|---|
| O que é | App Android nativa com WebView + `dist/` embutida | Casca fina que abre a PWA do vosso domínio em fullscreen |
| Offline | Total desde a instalação (bots) | Depois da 1.ª visita com rede (via SW) |
| Requer hosting HTTPS | Não (só para o modo online) | **Sim, domínio próprio estável** + `/.well-known/assetlinks.json` |
| Atualizações | Nova versão na loja (revisão) | Instantâneas ao publicar a web |
| Tamanho | ~dist + runtime (poucos MB) | Muito pequeno |
| iOS depois | Sim, mesma base (precisa de Mac/Xcode) | Não |

### 2.1 Capacitor — passos (quando o João aprovar)

Pré-requisitos na máquina de build: Node, JDK e Android Studio (SDK Android
atual). Nada disto foi instalado nem adicionado ao projeto nesta fase, para
não colidir com o trabalho em curso nem pesar o repositório.

```bash
npm run build                       # gera dist/ (já funciona standalone)
npm i @capacitor/core @capacitor/android
npm i -D @capacitor/cli
npx cap init "Strike War Team 2 Beta" <APP_ID> --web-dir=dist
npx cap add android
npx cap sync android
npx cap open android                # Android Studio: correr/assinar/gerar AAB
```

`capacitor.config.ts` resultante (exemplo — o `appId` é **permanente** na
loja, escolher com calma um domínio invertido que o João controle, ex.:
`pt.<dominio-dele>.strikewarteam`):

```ts
import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'pt.EXEMPLO.strikewarteam',
  appName: 'Strike War Team 2 Beta',
  webDir: 'dist',
  backgroundColor: '#0b0d12',
};
export default config;
```

Notas de integração a tratar nessa fase:

- **Ícones/splash Android**: gerar todas as densidades a partir de
  `public/icons/icon-512.png` + maskable (ex.: `@capacitor/assets`); splash
  com o fundo `#0b0d12` a combinar com o loading atual.
- **Orientação/fullscreen**: decidir retrato+paisagem (como hoje) ou bloquear
  paisagem em partida; esconder barras do sistema (immersive) e tratar o
  botão **Voltar** do Android (pausa/menu, nunca fechar a meio sem confirmar).
- **Online dentro da app**: o cliente socket.io aponta para caminho relativo
  `/socket.io/`; na app não há servidor local — tem de apontar para o URL
  público do servidor de salas (variável de build), com CORS/origem da app
  (`https://localhost`) permitidos no servidor. Contra bots não precisa de nada.
- **SW dentro do Capacitor**: não é necessário (assets locais); o registo já
  está guardado por contexto/iframe, mas confirmar que não regista no
  WebView da app para não duplicar caches.
- Guardar progresso/XP/loja: hoje vive no browser (localStorage); na app fica
  no WebView (persiste entre aberturas, perde-se ao desinstalar). Avaliar
  `@capacitor/preferences` se quiserem mais robustez.

### 2.2 Assinatura (keystore) — a parte que não pode correr mal

- Gerar **uma** keystore de upload e guardá-la fora do repositório, com
  backup (ex.: gestor de passwords + cópia offline). **Nunca** fazer commit
  da keystore nem das passwords; adicionar `*.keystore`, `*.jks` e
  `key.properties` ao `.gitignore` antes de gerar o que quer que seja.

```bash
keytool -genkeypair -v -keystore strike-war-upload.keystore \
  -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

- Ativar **Play App Signing**: a Google guarda a chave final; a vossa é só de
  upload e pode ser reposta se se perder. Sem isto, perder a keystore =
  nunca mais atualizar a app.
- Para a Play gera-se **AAB** (Android App Bundle), não APK solto. APK
  assinado serve para testes/sideload direto (instalar fora da loja), com o
  aviso do Android de "app desconhecida".
- Cada release: subir `versionCode` (inteiro, sempre a crescer) e
  `versionName` (ex.: `1.0.0`).

### 2.3 Google Play — requisitos e custos

- Conta de developer: **US$25 uma vez**, verificação de identidade. Contas
  pessoais criadas depois de 2023-11-13 têm de correr **teste fechado com
  ≥12 testers durante 14 dias seguidos** antes de poder publicar em produção
  — planear isto no calendário (recrutar testers com antecedência).
- **Target API 36 (Android 16) ou superior** obrigatório para apps novas e
  atualizações desde 2026-08-31
  (https://developer.android.com/google/play/requirements/target-sdk).
  Usar Capacitor/Android Studio atuais e confirmar `targetSdkVersion` no
  projeto Android gerado; testar edge-to-edge (barras do sistema) e botão
  Voltar, que mudam com o API 36.
- Ficha da loja: ícone 512, feature graphic 1024×500, screenshots telemóvel
  (e tablet, opcional), descrição PT-PT, categoria Jogos/Ação.
- Formulários obrigatórios: **política de privacidade** (URL público — mesmo
  sem recolher dados, a Play pede), **Data safety** (declarar o que o modo
  online envia ao servidor), **classificação etária** por questionário (um
  shooter 3D com violência tende para 12+/16+, o questionário decide),
  público-alvo (não direcionar a crianças), anúncios (nenhum, declarar).
- Permissões: manter mínimas (internet para o online; vibração se for usada).
  Nada de localização/contactos/etc.
- Revisão: primeira publicação pode demorar dias; recusas comuns em wrappers
  web são app "vazia"/sem funcionalidade — aqui o jogo completo offline joga
  a favor, mas convém a ficha mostrar gameplay real.

### 2.4 TWA (alternativa, só com domínio próprio)

```bash
npm i -g @bubblewrap/cli
bubblewrap init --manifest=https://<dominio>/manifest.webmanifest
bubblewrap build   # gera AAB/APK assinado com a vossa keystore
```

Exige publicar `/.well-known/assetlinks.json` no domínio com o fingerprint
SHA-256 da chave de assinatura (senão abre com barra de browser) e manter o
site sempre no ar: sem site, a "app" não abre (excepto o que o SW tiver em
cache). Mesmos requisitos de loja/assinatura da secção 2.2–2.3.

### 2.5 iOS (se um dia)

Capacitor + Mac com Xcode + conta Apple Developer (US$99/ano). A revisão da
Apple é mais dura com wrappers web (diretriz 4.2): o jogo completo e offline
ajuda, mas contar com possíveis pedidos de funcionalidades nativas
(notificações, Game Center, etc.). A PWA instalável já cobre o iPhone sem loja.

## 3. O que falta, por prioridade

1. **Servir a build atual em HTTPS página de topo** (o link direto do jogo) e
   testar instalar no Android do João: instalar → modo avião → jogar contra
   bots → voltar com rede e confirmar que entra a versão nova.
2. Decidir se querem **botão "Instalar"** dentro do menu (UI; fora deste
   âmbito) — aumenta muito as instalações vs. depender do menu do Chrome.
3. Se APK for mesmo para avançar: escolher **appId definitivo**, decidir
   Capacitor vs TWA (depende de haver domínio próprio), e criar a conta
   Play cedo por causa dos **14 dias de teste fechado**.
4. Gerar keystore de upload + backups + `.gitignore` (antes de qualquer build
   assinado); ativar Play App Signing na primeira submissão.
5. Apontar o modo online da app para o servidor público (URL + CORS) e
   tratar botão Voltar/immersive/orientação no Android.
6. Materiais de loja: feature graphic, screenshots de gameplay, política de
   privacidade pública, textos PT-PT.
7. (Opcional) Ícone/splash finais desenhados de propósito — os atuais são
   derivados do herói do menu e servem bem para já.

## 4. Verificação feita nesta fase

- `npm run build` e inspeção da `dist/` (manifest/SW/ícones copiados,
  caminhos relativos) — ver relatório da tarefa.
- Sem commit, sem push, sem publicação, sem APK gerado.
