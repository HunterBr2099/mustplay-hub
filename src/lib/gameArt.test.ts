import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSiteTheme, contrastRatio, gameTone, largeCover, onTone, type GameArtMap } from './gameArt';
import type { CatalogData } from '../types/catalog';

const art = JSON.parse(readFileSync('public/data/game-art.json', 'utf8')) as GameArtMap;
const { games } = JSON.parse(readFileSync('public/data/catalog.json', 'utf8')) as CatalogData;

describe('cores dos jogos', () => {
  it.each(['dark', 'light'] as const)('todo jogo gera um tema %s com texto legível', (scheme) => {
    for (const [id, gameArt] of [...Object.entries(art), ['sem-arte', undefined] as const]) {
      const theme = buildSiteTheme(gameArt, scheme);
      for (const surface of [theme.bg, theme.surface, theme.surface2, theme.surface3]) {
        expect(contrastRatio(theme.text, surface), `${id}: texto`).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(theme.muted, surface), `${id}: texto discreto`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(theme.accent, surface), `${id}: destaque`).toBeGreaterThanOrEqual(4.5);
      }
      for (const surface of [theme.bg, theme.surface, theme.surface2]) {
        expect(contrastRatio(theme.borderStrong, surface), `${id}: borda`).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(theme.onAccent, theme.accent), `${id}: botão`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.heroAccent, theme.heroBg), `${id}: destaque hero`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['dark', 'light'] as const)('o botão pintado com a cor do jogo é legível no tema %s', (scheme) => {
    for (const [id, gameArt] of Object.entries(art)) {
      const tone = gameTone(gameArt, scheme);
      if (tone) expect(contrastRatio(onTone(scheme), tone), id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('cobre todos os jogos do catálogo (rode "npm run catalog:art" ao adicionar jogos)', () => {
    expect(games.filter((g) => !art[g.id]).map((g) => g.id)).toEqual([]);
  });

  it('usa a cor padrão quando o jogo não tem cor própria', () => {
    expect(gameTone({}, 'dark')).toBeUndefined();
    expect(buildSiteTheme({}, 'dark')).toEqual(buildSiteTheme(undefined, 'dark'));
  });

  it('pede a versão grande só das capas do IGDB', () => {
    expect(largeCover('https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co3nnx.jpg')).toBe(
      'https://images.igdb.com/igdb/image/upload/t_1080p/co3nnx.jpg',
    );
    expect(largeCover('https://cdn2.steamgriddb.com/grid/a.png')).toBe('https://cdn2.steamgriddb.com/grid/a.png');
    expect(largeCover(null)).toBeNull();
  });
});
