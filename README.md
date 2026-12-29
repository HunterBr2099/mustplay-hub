# Must-Play Hub

Ranking público e interativo de jogos Must-Play do Metacritic (Críticos, Usuários e Média combinada), com tempos do HowLongToBeat, edições/remakes/remasters unificados, links de compra/emuladores/recompilação, roleta de sorteio e sincronização automática de backlog.

## Recursos

- **Rankings flexíveis:** Média combinada, Só Críticos (Metascore 75+) ou Só Usuários (Nota 7,5+), começando no Top 100 com opção de expandir todo o catálogo (quase mil jogos) e filtro opcional para o selo oficial Must-Play (90+ e 15+ críticas).
- **Sincronização de backlog:** Your Gamer Profile (via extensão MV3 em `extension/`), Steam, RetroAchievements, Xbox (OpenXBL), RecompLauncher / RecompAchievements e backup JSON local. A Steam informa os jogos que a pessoa tem; só conta como zerado o que as conquistas comprovam ou a pessoa confirma.
- **Onde jogar por edição:** Steam, GOG, IsThereAnyDeal, GG.deals, PCGamingWiki, PS Store, Xbox Store, Nintendo Switch Online, emuladores por plataforma e projetos de Recomp/Decomp para PC.
- **Roleta Must-Play:** sorteio animado filtrado por ranking e faixa, com marcação direta de status.
- **Visual que vem dos jogos:** as cores do site saem da arte do jogo em destaque. Depois de adicionar jogos ao catálogo, rode `npm run catalog:art` para gerar as cores deles.
- **Bilíngue:** Português (PT-BR) e Inglês (EN).

## Desenvolvimento local

```bash
npm install #baixa as dependencias do projeto
cp .env.example .env.local # serve pra copiar suas chaves de API sem vazar no GIT 
npm run dev # vai executar o site localmente
```

## Variáveis de ambiente (Vercel ou `.env.local`)

- `STEAM_API_KEY` (grátis em https://steamcommunity.com/dev/apikey)
- `RA_API_KEY` (grátis em https://retroachievements.org/controlpanel.php)
- `OPENXBL_API_KEY` (grátis em https://xbl.io/)
- `DISCORD_FEEDBACK_WEBHOOK_URL` (opcional, para receber envios da caixa de feedback)

## Créditos e Contribuidores

- **Criador:** [HunterBr2099](https://github.com/HunterBr2099)
- **Contribuidores:** [gabrielrizzoo](https://github.com/gabrielrizzoo), [Sccar-ps](https://github.com/Sccar-ps)
