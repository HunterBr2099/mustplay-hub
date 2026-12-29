/**
 * Lista única de gêneros.
 *
 * O catálogo mistura gêneros curados em português ("Tiro em primeira pessoa") com os do
 * Metacritic em inglês ("FPS"). Em vez de reescrever os dados, que a atualização mensal
 * traria de volta em inglês, cada texto é convertido aqui para uma ou mais categorias.
 */
import type { Language } from './i18n';

const LABELS = {
  jrpg: { pt: 'RPG japonês', en: 'JRPG', ru: 'Японская RPG (JRPG)' },
  rpg: { pt: 'RPG', en: 'RPG', ru: 'RPG' },
  metroidvania: { pt: 'Metroidvania', en: 'Metroidvania', ru: 'Метроидвания' },
  horror: { pt: 'Terror', en: 'Horror', ru: 'Хоррор' },
  stealth: { pt: 'Furtividade', en: 'Stealth', ru: 'Стелс' },
  fps: { pt: 'Tiro em primeira pessoa', en: 'First-person shooter', ru: 'Шутер от первого лица' },
  shooter: { pt: 'Tiro', en: 'Shooter', ru: 'Шутер' },
  openWorld: { pt: 'Mundo aberto', en: 'Open world', ru: 'Открытый мир' },
  hackAndSlash: { pt: 'Hack and slash', en: 'Hack and slash', ru: 'Слэшер' },
  platformer: { pt: 'Plataforma', en: 'Platformer', ru: 'Платформер' },
  fighting: { pt: 'Luta', en: 'Fighting', ru: 'Файтинг' },
  racing: { pt: 'Corrida', en: 'Racing', ru: 'Гонки' },
  sports: { pt: 'Esportes', en: 'Sports', ru: 'Спорт' },
  rhythm: { pt: 'Ritmo e música', en: 'Rhythm & music', ru: 'Ритм и музыка' },
  flight: { pt: 'Voo e combate aéreo', en: 'Flight & air combat', ru: 'Авиасимулятор и космосим' },
  strategy: { pt: 'Estratégia', en: 'Strategy', ru: 'Стратегия' },
  simulation: { pt: 'Simulação e construção', en: 'Simulation & building', ru: 'Симулятор и строительство' },
  puzzle: { pt: 'Quebra-cabeça', en: 'Puzzle', ru: 'Головоломка' },
  visualNovel: { pt: 'Visual novel', en: 'Visual novel', ru: 'Визуальная новелла' },
  roguelike: { pt: 'Roguelike', en: 'Roguelike', ru: 'Рогалик (roguelike)' },
  party: { pt: 'Festa e minijogos', en: 'Party', ru: 'Вечеринка и мини-игры' },
  adventure: { pt: 'Aventura', en: 'Adventure', ru: 'Приключение' },
  action: { pt: 'Ação e aventura', en: 'Action-adventure', ru: 'Экшен-приключение' },
  other: { pt: 'Outros', en: 'Other', ru: 'Другое' },
} as const;

export type GenreId = keyof typeof LABELS;

/** Do mais específico ao mais amplo, para desempatar quando dois casam no mesmo ponto do texto. */
const RULES: Array<[GenreId, RegExp]> = [
  ['jrpg', /\bjrpg\b|rpg japones|trainer rpg/],
  ['rpg', /rpg/],
  ['metroidvania', /metroidvania|^acao e exploracao/],
  // No Metacritic, "Survival" sozinho é Resident Evil, Silent Hill e The Last of Us
  ['horror', /horror|terror|^survival$/],
  ['stealth', /furtiv|stealth|espionagem/],
  ['fps', /\bfps\b|tiro em primeira pessoa|first-person shooter/],
  ['shooter', /\bfps\b|\btiro\b|shoot|light gun/],
  ['openWorld', /open-world|mundo aberto/],
  ['hackAndSlash', /hack and slash|beat[ -]?em[ -]up|combate de rua/],
  ['platformer', /platformer|plataforma/],
  ['fighting', /fighting|\bluta\b|wrestling|combat sport/],
  ['racing', /racing|corrida|combate veicular/],
  ['sports', /football|soccer|baseball|basketball|hockey|tennis|golf|skating|skiing|esporte|sports/],
  ['rhythm', /rhythm|ritmo|dancing/],
  ['flight', /aircraft|space (combat )?sim|combate (aereo|espacial)/],
  ['strategy', /strategy|estrategia|\brts\b|\bmoba\b|(turn-based|real-time) tactics|^defense$|(rpg|combate) tatico|card battle|cartas/],
  ['simulation', /simulacao(?! social)|virtual (life|career)|management|gestao|tycoon|sandbox|(marine|vehicle) combat sim/],
  ['puzzle', /puzzle|quebra-cabeca|hidden object/],
  ['visualNovel', /visual novel/],
  ['roguelike', /roguel/],
  ['party', /^party/],
  ['adventure', /point-and-click|^aventura\b|^((first|third)-person )?adventure$/],
  // "RPG de ação" e "Action Puzzle" já têm categoria própria
  ['action', /^(?!.*rpg)(acao\b|action$|.*(acao e aventura|action adventure|open-world action))/],
];

/** Categorias que já estão incluídas em outra mais específica e não precisam aparecer no texto. */
const PARENT: Partial<Record<GenreId, GenreId>> = { jrpg: 'rpg', fps: 'shooter' };

const cache = new Map<string, GenreId[]>();

export function getGenreIds(rawGenre: string): GenreId[] {
  const cached = cache.get(rawGenre);
  if (cached) return cached;
  const text = rawGenre
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .trim();
  // Na ordem em que aparecem no texto: o primeiro é o gênero principal do jogo
  const ids = RULES.map(([id, pattern]) => ({ id, at: text.search(pattern) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ id }) => id);
  const result: GenreId[] = ids.length > 0 ? ids : ['other'];
  cache.set(rawGenre, result);
  return result;
}

export function isGenreId(value: string): value is GenreId {
  return Object.prototype.hasOwnProperty.call(LABELS, value);
}

export function genreLabel(id: GenreId, lang: Language): string {
  if (lang === 'en') return LABELS[id].en;
  if (lang === 'ru') return LABELS[id].ru;
  return LABELS[id].pt;
}

/** Gêneros de um jogo por extenso, no idioma do site (até três). */
export function formatGenres(rawGenre: string, lang: Language): string {
  const ids = getGenreIds(rawGenre);
  const implied = new Set(ids.map((id) => PARENT[id]));
  return ids
    .filter((id) => !implied.has(id))
    .slice(0, 3)
    .map((id) => genreLabel(id, lang))
    .join(', ');
}

/** Texto para a busca: o original e os nomes nos três idiomas. */
export function genreSearchText(rawGenre: string): string {
  const names = getGenreIds(rawGenre).flatMap((id) => [LABELS[id].pt, LABELS[id].en, LABELS[id].ru]);
  return [rawGenre, ...names].join(' ').toLowerCase();
}

/** Gêneros presentes em uma lista de jogos, em ordem alfabética no idioma do site. */
export function listGenres(games: Array<{ genre: string }>, lang: Language): Array<{ id: GenreId; label: string }> {
  const found = new Set(games.flatMap((game) => getGenreIds(game.genre)));
  return Array.from(found, (id) => ({ id, label: genreLabel(id, lang) })).sort(
    (a, b) => Number(a.id === 'other') - Number(b.id === 'other') || a.label.localeCompare(b.label, lang),
  );
}
