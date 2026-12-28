import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatGenres, genreSearchText, getGenreIds, listGenres } from './genres';
import type { CatalogData } from '../types/catalog';

const { games } = JSON.parse(readFileSync('public/data/catalog.json', 'utf8')) as CatalogData;
const { items } = JSON.parse(readFileSync('public/data/releases.json', 'utf8')) as { items: Array<{ genre: string }> };

describe('gêneros', () => {
  it.each([
    ['Tiro em primeira pessoa', 'FPS'],
    ['Plataforma 3D', '3D Platformer'],
    ['RPG japonês', 'JRPG'],
    ['RPG de ação', 'Action RPG'],
    ['Luta 2D', '2D Fighting'],
    ['Horror de sobrevivência', 'Survival'],
    ['Ação e aventura', 'Linear Action Adventure'],
    ['Aventura point-and-click', 'Point-and-Click'],
    ['Visual novel gótica', 'Visual Novel'],
    ['Estratégia', 'Real-Time Tactics'],
    ['Luta', 'Combat Sport'],
    ['Aventura gráfica', 'Third-Person Adventure'],
  ])('"%s" e "%s" são o mesmo gênero', (pt, en) => {
    expect(getGenreIds(pt)).toEqual(getGenreIds(en));
  });

  it('mantém vários gêneros, na ordem do texto original', () => {
    expect(getGenreIds('Puzzle de física e plataforma')).toEqual(['puzzle', 'platformer']);
    expect(getGenreIds('RPG de ação em mundo aberto')).toEqual(['rpg', 'openWorld']);
    expect(getGenreIds('Ação 2D e beat ’em up')).toEqual(['action', 'hackAndSlash']);
  });

  it('não confunde nomes parecidos', () => {
    expect(getGenreIds('Ação e aventura em primeira pessoa')).toEqual(['action']); // Metroid Prime não é FPS
    expect(getGenreIds('Ação e aventura em realidade virtual')).toEqual(['action']); // nem simulação
    expect(getGenreIds('JRPG por turnos e simulação social')).toEqual(['jrpg', 'rpg']);
    expect(getGenreIds('Football Sim')).toEqual(['sports']);
    expect(getGenreIds('Action Puzzle')).toEqual(['puzzle']);
    expect(getGenreIds("2D Beat-'Em-Up")).toEqual(['hackAndSlash']);
  });

  it('escreve no idioma do site, sem repetir o gênero mais amplo', () => {
    expect(formatGenres('FPS', 'pt-BR')).toBe('Tiro em primeira pessoa');
    expect(formatGenres('Tiro em primeira pessoa', 'en')).toBe('First-person shooter');
    expect(formatGenres('Trainer RPG', 'pt-BR')).toBe('RPG japonês');
  });

  it('a busca aceita os dois idiomas', () => {
    expect(genreSearchText('2D Fighting')).toContain('luta');
    expect(genreSearchText('Luta 2D')).toContain('fighting');
  });

  it('o filtro tem poucas opções, em ordem alfabética, com "Outros" no fim', () => {
    const labels = listGenres(games, 'pt-BR').map((g) => g.label);
    expect(labels.length).toBeLessThanOrEqual(24);
    expect(labels.at(-1)).toBe('Outros');
    expect(labels.slice(0, 3)).toEqual(['Ação e aventura', 'Aventura', 'Corrida']);
  });

  it('quase nada fica sem gênero', () => {
    const lost = [...games, ...items].map((g) => g.genre).filter((genre) => getGenreIds(genre)[0] === 'other');
    expect(new Set(lost)).toEqual(new Set(['Arcade', 'Application', 'Compilation', 'Coletânea autoral de jogos retrô', 'Pinball', 'Artillery']));
  });
});
