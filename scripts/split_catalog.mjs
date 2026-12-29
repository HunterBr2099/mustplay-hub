/**
 * Divide public/data/catalog.json, a fonte editada pelos scripts, no que o site baixa:
 *   catalog-list.json   todos os jogos, só com o que a lista, a busca e os filtros usam
 *   games/<id>.json     as edições completas (sinopse, tempos, trailer), lidas ao abrir a ficha
 *
 * Roda sozinho antes de "npm run dev" e "npm run build". A saída não vai para o git.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA_DIR = new URL('../public/data/', import.meta.url);
const GAMES_DIR = fileURLToPath(new URL('games/', DATA_DIR));
const { meta, games } = JSON.parse(readFileSync(new URL('catalog.json', DATA_DIR), 'utf8'));

const summarize = (game) => (edition) => ({
  type: edition.type,
  title: edition.title,
  year: edition.year,
  coverUrl: edition.coverUrl === game.coverUrl ? null : edition.coverUrl, // quem usa cai na capa do jogo
  howToPlay: edition.howToPlay,
  ...(edition.howToPlayEn ? { howToPlayEn: edition.howToPlayEn } : {}),
  ...(edition.howToPlayRu ? { howToPlayRu: edition.howToPlayRu } : {}),
  sourceUrl: edition.sourceUrl,
  communityProjects: edition.communityProjects.map(({ name, url }) => ({ name, url })),
});

rmSync(GAMES_DIR, { recursive: true, force: true });
mkdirSync(GAMES_DIR, { recursive: true });
for (const game of games) writeFileSync(`${GAMES_DIR}${game.id}.json`, JSON.stringify(game.editions));

// statusNote e legacyOrder só interessam a quem edita o catálogo
const list = games.map(({ editions, statusNote, legacyOrder, ...game }) => ({
  ...game,
  editions: editions.map(summarize(game)),
}));
const text = JSON.stringify({ meta, games: list });
writeFileSync(new URL('catalog-list.json', DATA_DIR), text);
console.log(`catalog-list.json: ${games.length} jogos, ${Math.round(text.length / 1024)} KB`);
