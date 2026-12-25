# Design: Must-Play Hub (Web App Público do Catálogo Metacritic)

**Data:** 2026-12-24
**Status:** Aguardando aprovação

## 1. Intenção e Objetivo

Transformar a lista pessoal `Lista Must-Play` (atualmente um HTML estático local de 192 jogos já filtrados para um único usuário) em um **web app público gratuito** onde qualquer jogador pode:

- Consultar o catálogo atualizado e completo de jogos **Must-Play do Metacritic** (Top Críticos, Top Usuários e corte Metascore 90+).
- Alternar instantaneamente a ordenação e exibição entre **Só Críticos (Metascore)**, **Só Usuários (User Score)** ou **Os 2 juntos (Média)**.
- Ocultar ou marcar automaticamente os jogos que já zerou integrando com seu perfil de backlog, com foco principal em **Your Gamer Profile (YGP)**, **RecompLauncher / RecompAchievements**, **Steam**, **RetroAchievements** e **RankOne**.
- Filtrar livremente por gênero, estilo, plataforma, duração do **HowLongToBeat** (Main Story, Main + Sides, Completionist, All PlayStyles), presença de **Recomp/Decomp para PC** e status pessoal (Não jogado, Zerado, Jogando, Oculto).

### Não-objetivos (v1)
- Sistema de contas próprias com login/senha e banco de dados de usuários (todo progresso fica no navegador do usuário com exportação/importação JSON e link de compartilhamento).
- Reimplementar um agregador completo de PSN/Xbox/Nintendo/Epic/GOG igual ao YGP (usamos o próprio YGP como ponte para essas plataformas).
- Contornar proteções anti-bot ou CAPTCHAs do Cloudflare/Metacritic em tempo real.

### Anti-objetivos
- Nunca perder os dados ricos já curados na lista atual (capas grandes, edições múltiplas, 4 métricas do HLTB, trailers incorporados e os 100+ projetos de recomp/decomp).
- Nunca impor os filtros pessoais do Raphael (gêneros removidos ou jogos zerados dele) como padrão fixo para outros visitantes.
- Nunca quebrar a visualização em telas móveis ou exigir servidor pago.

---

## 2. Restrições Técnicas Verificadas

1. **Your Gamer Profile (`yourgamerprofile.com`):** app Next.js protegido por Cloudflare (`challenge-platform`, retorna HTTP 403 em requisições de servidor sem sessão de navegador). Por isso, um backend gratuito não consegue garantir scraping direto sem falhas ou bloqueio anti-bot.
   - **Solução adotada:** **Sync de 1 clique via Bookmarklet** (e colagem direta de texto/JSON como alternativa). O usuário abre sua página pública/logada `yourgamerprofile.com/<usuario>/games?tab=finished` no próprio navegador, clica 1 vez no favorito "Sincronizar Must-Play" e o script extrai todos os títulos zerados diretamente da página aberta e envia ao Must-Play Hub via `window.open` / `postMessage` / hash comprimido.
2. **RecompLauncher / RecompAchievements (`recompachievements.org` / `recomplauncher.com/achievements`):** possui perfis públicos com distintivos **Beaten** e **Mastered**. Na implementação, testaremos o endpoint público de perfil; se responder limpo via HTTP, sincroniza direto por username no backend; caso contrário, usa o mesmo fluxo de 1 clique.
3. **Steam e RetroAchievements:** possuem APIs web oficiais gratuitas. Funcionam 100% automaticamente no backend informando apenas o SteamID/URL pública ou username do RetroAchievements.
4. **Metacritic:** bloqueia `requests` simples (403) e não deve ser consultado ao vivo a cada visita do usuário.
   - **Solução adotada:** pipeline de atualização offline/agendado (script Python + opcional GitHub Actions semanal) usando `curl.exe` / payloads Nuxt para atualizar o arquivo `public/data/catalog.json` versionado no repositório, preservando todas as fichas ricas existentes e incorporando novos jogos 90+ ou jogos que haviam sido excluídos da versão pessoal do Raphael.

---

## 3. Abordagens Avaliadas

1. **Híbrida em camadas (Escolhida):** Frontend SPA público (React + Vite + TypeScript) + Serverless Functions gratuitas (Vercel ou Cloudflare Pages Functions) para APIs oficiais (Steam, RetroAchievements e RecompAchievements se aberto) + Bookmarklet de 1 clique para YGP e RankOne + catálogo JSON estático atualizado por pipeline.
   - *Por que venceu:* custo zero de hospedagem, rápido para qualquer visitante, sincronização automática real sem depender de scraping frágil atrás de Cloudflare, e fácil de manter.
2. **Somente agregadores (YGP/RankOne):** mais simples, mas frágil se algum dos dois mudar estrutura ou restringir acesso.
3. **Plataforma completa estilo YGP (com login, banco e sync PSN/Xbox/Nintendo):** complexidade operacional e manutenção desproporcionais ao objetivo.

---

## 4. Arquitetura do Sistema

### 4.1 Visão da Arquitetura e Decisões Principais
- **Frontend:** Vite + React 19 + TypeScript + CSS modular limpo (tema escuro moderno como padrão, com toggle para tema claro), focado em performance para renderizar 200-350+ jogos com filtros instantâneos e carregamento sob demanda (*lazy loading*) de capas e trailers.
- **Backend leve (Serverless API):** funções HTTP simples (compatíveis com **Vercel** `/api/*` e facilmente adaptáveis para Cloudflare Workers) apenas para:
  - Consultar Steam Web API sem expor a `STEAM_API_KEY` no navegador.
  - Consultar RetroAchievements API sem expor a `RA_API_KEY`.
  - Consultar RecompAchievements (se houver endpoint público direto).
- **Pipeline de Catálogo (`scripts/`):** scripts em Python que:
  1. Migram todos os 192 jogos ricos do HTML atual (`Lista unica must-play - com capas.html`) para `public/data/catalog.json` sem perder nenhuma capa, sinopse, HLTB, trailer ou projeto de recomp/decomp.
  2. Reincorporam os jogos removidos da versão pessoal (os jogos já zerados pelo Raphael no RankOne + os gêneros que ele havia excluído, como RTS, CRPGs clássicos, Stardew Valley, etc.) e fazem uma nova varredura no Metacritic (dezembro/2026) para atualizar notas e novos lançamentos 90+.
  3. Mantêm um arquivo de overrides/curadoria (`data/curated-overrides.json`) para nunca sobrescrever edições manuais de trailers, capas ou recomps.

### 4.2 Estrutura de Arquivos

```text
mustplay-hub/
├── docs/
│   └── superpowers/specs/2026-12-24-mustplay-web-design.md
├── public/
│   └── data/
│       └── catalog.json              # Catálogo completo gerado e versionado
├── data/
│   └── curated-overrides.json        # Overrides manuais (trailers, capas, recomps)
├── scripts/
│   ├── extract_legacy_html.py        # Migra o HTML atual de 192 jogos para JSON estruturado
│   ├── update_metacritic.py          # Atualiza rankings/notas do Metacritic e novos 90+
│   └── build_catalog.py              # Consolida catálogo final + estatísticas + validação
├── api/                              # Serverless Functions (Vercel)
│   ├── sync/
│   │   ├── steam.ts                  # Busca jogos jogados/zerados via Steam Web API
│   │   ├── retroachievements.ts      # Busca jogos Beaten/Mastered via RA API
│   │   └── recompachievements.ts     # Busca perfil público RecompAchievements
│   └── health.ts
├── src/
│   ├── types/catalog.ts              # Tipos TypeScript do catálogo, edições, sync e filtros
│   ├── lib/
│   │   ├── matching.ts               # Normalização e matching fuzzy de títulos (YGP/Steam/RA/RL -> Catálogo)
│   │   ├── ranking.ts                # Cálculo dinâmico de ranking (Críticos, Usuários, Média)
│   │   ├── storage.ts                # Persistência localStorage + export/import JSON + URL share
│   │   └── bookmarklet.ts            # Gerador do bookmarklet de 1 clique (YGP + RankOne)
│   ├── components/
│   │   ├── HeaderStats.tsx           # Progresso geral (% zerado, horas restantes HLTB)
│   │   ├── FilterBar.tsx             # Modo de ranking, busca, gênero, plataforma, HLTB, recomps, ocultar zerados
│   │   ├── SyncModal.tsx             # Painel de integrações (YGP 1-clique, RecompLauncher, Steam, RA, RankOne, Backup)
│   │   ├── GameCard.tsx              # Card do jogo com status, notas, edições, capas grandes, 4 cartões HLTB e trailers
│   │   └── MatchReviewDrawer.tsx     # Revisão rápida de matches incertos após sync automático
│   ├── App.tsx
│   └── main.tsx
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### 4.3 Esquema de Dados (Banco de Dados não aplicável na v1)
Não há banco de dados relacional na v1. Os dados são divididos em:
- **Catálogo estático (`public/data/catalog.json`):**
  - `meta`: `{ updatedAt, totalGames, sources: { metacritic, hltb, recomps } }`
  - `games[]`:
    - `id` (slug único), `title`, `aliases[]` (para melhorar matching com YGP/Steam/RA), `year`, `genres[]`, `styleTags[]` (ex.: `rts`, `crpg-classic`, `cozy-sim`, `roguelike-traditional` — permite filtros opcionais com 1 clique!)
    - `scores`: `{ metascore, criticCount, userScore, userCount, combinedScore, criticRank, userRank, combinedRank, platform, criticUrl, userUrl }`
    - `officialPlatforms`: texto + links oficiais
    - `editions[]`: `{ label, title, year, coverUrl, synopsis, howToPlay, sourceUrl, communityProjects[], hltb: { main, mainSides, completionist, allPlayStyles, url, note }, trailer: { mode, src, sourceUrl, label } }`
- **Estado do usuário (`localStorage`, chave `mustplay_hub_v1`):**
  - `statuses`: `{ [gameId]: "completed" | "playing" | "backlog" | "hidden" }`
  - `syncSources`: registro de origem de cada jogo sincronizado (ex.: `ygp`, `steam`, `ra`, `recomp`, `rankone`, `manual`) para não sobrescrever marcações manuais.
  - `preferences`: modo de ranking ativo, filtros salvos, tema.

### 4.4 API e Endpoints
- `GET /data/catalog.json` — Catálogo estático servido pela CDN.
- `GET /api/sync/steam?profile=<id_ou_url>` — Resolve vanity URL se necessário, busca jogos com tempo jogado / conquistas via Steam Web API e devolve `{ games: [{ name, playtimeMinutes, appid }] }`.
- `GET /api/sync/retroachievements?user=<username>` — Busca jogos com progresso/Beaten/Mastered via RA API e devolve `{ games: [{ name, console, beaten, mastered }] }`.
- `GET /api/sync/recompachievements?user=<username>` — Consulta perfil público no RecompAchievements (ou informa fallback 1-clique caso protegido).
- **Fluxo Bookmarklet (sem backend):** ao clicar no favorito estando no YGP (`yourgamerprofile.com/<user>/games?tab=finished`) ou RankOne (`rankone.global/<user>/played`), o script coleta os títulos da página, comprime a lista e envia para `https://<nosso-site>/?import=<source>#data=<payload>`, onde o app faz o matching automático e abre um resumo mostrando quantos jogos foram marcados como zerados.

### 4.5 Fluxo de Dados
1. Usuário abre o site -> carrega `catalog.json` (com cache CDN) + estado salvo no `localStorage`.
2. Usuário escolhe o **Modo de Ranking**:
   - **Os 2 juntos (Média):** `(metascore + userScore * 10) / 2` (com desempate configurável).
   - **Só Críticos:** ordenado por `metascore` (com opção de exigir mínimo de 15 críticas, regra oficial do selo Must-Play).
   - **Só Usuários:** ordenado por `userScore` (com opção de mínimo de avaliações).
3. Usuário sincroniza backlog (YGP / RecompLauncher / Steam / RetroAchievements / RankOne):
   - O motor `matching.ts` normaliza títulos (remove acentos, subtítulos de edição como *Remastered*, *Definitive Edition*, *HD*, *3D*, *Switch 2 Edition*, e usa `aliases[]` + similaridade de tokens).
   - Matches exatos/altos marcam automaticamente o jogo como **Zerado** (e ocultam da lista se "Ocultar zerados" estiver ligado).
   - Matches parciais/duvidosos aparecem no `MatchReviewDrawer` para o usuário confirmar ou ignorar em 1 clique.

### 4.6 Cache
- `catalog.json`: servido via CDN com `Cache-Control: public, max-age=3600, stale-while-revalidate=86400`.
- Endpoints `/api/sync/*`: cache curto (5 minutos por usuário/origem) via headers HTTP para evitar rate-limit nas APIs externas.

### 4.7 UI e Componentes (Melhorias Extras Incluídas)
Além de tudo que você pediu, incluí melhorias práticas que fazem muita diferença para uso público:
- **Barra de Progresso do Desafio:** mostra `X / Y jogos zerados (%)` e **total de horas estimadas restantes** (usando *Main Story* do HowLongToBeat) para os jogos filtrados.
- **Presets rápidos de filtro:** botão "Todos os jogos (público)", "Só com Recomp/Decomp para PC", "Curtos (< 15h)", "Clássicos retrô", e toggle rápido para ocultar gêneros específicos (RTS, CRPG clássico, etc.).
- **Botão "Escolher jogo aleatório":** sorteia um jogo não zerado dentro dos filtros atuais (ótimo para vencer a indecisão do backlog).
- **Exportar / Importar progresso e compartilhar:** baixar JSON de backup, copiar lista filtrada em Markdown (pronta para colar no Discord) ou gerar link com os filtros ativos.
- **Trailers sob demanda + fallback seguro:** só cria o `<iframe>` / `<video>` quando o usuário abre o `<details>`, mantendo a página levíssima, sempre com link direto para a fonte.

### 4.8 Decisões em Aberto / Deixadas para Implementação
- **Hospedagem alvo:** estruturar o projeto pronto para deploy em 1 clique na **Vercel** (funciona local com `npm run dev` e sobe grátis na Vercel com `/api/*` nativo).
- **Atualização do catálogo na v1:** primeiro migramos 100% dos 192 jogos ricos atuais + reincorporamos os jogos que estavam nos rankings anteriores (incluindo os excluídos do filtro pessoal) + rodamos o script de verificação no Metacritic para incluir novos jogos 90+ de novembro/dezembro de 2026.
