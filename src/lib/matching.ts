import type { CatalogGame, SyncMatchCandidate, SyncMatchReport, SyncSource } from '../types/catalog';

const EDITION_SUFFIX_REGEX =
  /\b(master collection version|scholar of the first sin|campaign remastered|remastered|remaster|remake|definitive edition|complete edition|goty|game of the year|ultimate edition|25th anniversary|anniversary|special edition|switch 2 edition|single[- ]?player|edition|version|hd|directors cut|director s cut|royal|golden|fes|reload|deluxe|dx|plus|ps5|ps4|pc|nintendo switch|xbox|steam|part i)\b/gi;

// Títulos que tiveram reboots ou launchers modernos com exatamente o mesmo nome base
// (ex.: Call of Duty HQ vs Call of Duty 2003, Tomb Raider 2013 vs 1996, God of War 2018 vs 2005).
const AMBIGUOUS_REBOOT_TITLES = new Set([
  'call of duty',
  'call of duty modern warfare',
  'call of duty modern warfare 2',
  'call of duty modern warfare 3',
  'tomb raider',
  'god of war',
  'doom',
]);

const COLLECTION_TITLE_REGEX =
  /\b(collection|trilogy|all[- ]?stars|orange box|double pack|i[–-]iii|1[–-]3|anthology|legacy bundle)\b/i;

// Remove "3d" apenas quando NÃO está em "3d world" ou "3d land"
const STANDALONE_3D_REGEX = /\b3d\b(?!\s+(?:world|land))/gi;

const ROMAN_MAP: Record<string, string> = {
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
  xi: '11',
  xii: '12',
};

/**
 * Palavras que indicam um jogo diferente / spin-off (nunca devem ser ignoradas como ruído).
 */
const DISTINCT_GAME_WORDS = new Set([
  'stories',
  'survivor',
  'requiem',
  'revelations',
  'decay',
  'wwii',
  'hq',
  'wonder',
  'new',
  'zero',
  'origins',
  'odyssey',
  'gaiden',
  'tactics',
  'arena',
  'kart',
  'party',
  'maker',
  'bros',
  'world',
  'land',
  'galaxy',
  'sunshine',
  'wars',
  'online',
  'mobile',
  'vr',
  'demo',
  'prologue',
  'beta',
  'chronicles',
  'generations',
  'legends',
  'reborn',
  'shadow',
  'blood',
  'black',
  'ops',
  'warfare',
  'modern',
  'infinite',
  'reach',
  'odst',
  'alyx',
  'opposing',
  'force',
  'blue',
  'shift',
  'ultimate',
  'melee',
  'brawl',
]);

/** Prefixo dos jogos que vieram de dentro de uma coletânea. */
export const COLLECTION_LABEL = 'Coletânea: ';

/**
 * Quando o usuário zera uma coletânea/pacote (ex.: Halo: The Master Chief Collection),
 * expandimos automaticamente para os jogos individuais incluídos nela.
 */
const COLLECTION_EXPANSIONS: Array<{ pattern: RegExp; games: string[] }> = [
  {
    pattern: /halo.*master chief collection/i,
    games: [
      'Halo: Combat Evolved',
      'Halo 2',
      'Halo 3',
      'Halo 3: ODST',
      'Halo: Reach',
      'Halo 4',
    ],
  },
  {
    pattern: /orange box/i,
    games: ['Half-Life 2', 'Portal', 'Team Fortress 2'],
  },
  {
    pattern: /portal.*companion collection/i,
    games: ['Portal', 'Portal 2'],
  },
  {
    pattern: /mass effect.*legendary edition/i,
    games: ['Mass Effect', 'Mass Effect 2', 'Mass Effect 3'],
  },
  {
    pattern: /metroid prime trilogy/i,
    games: ['Metroid Prime', 'Metroid Prime 2: Echoes', 'Metroid Prime 3: Corruption'],
  },
  {
    pattern: /uncharted.*nathan drake collection/i,
    games: ["Uncharted: Drake's Fortune", 'Uncharted 2: Among Thieves', "Uncharted 3: Drake's Deception"],
  },
  {
    pattern: /uncharted.*(legacy of thieves|legado dos ladr[oõ]es)/i,
    games: ["Uncharted 4: A Thief's End", 'Uncharted: The Lost Legacy'],
  },
  {
    pattern: /bioshock.*collection/i,
    games: ['BioShock', 'BioShock 2', 'BioShock Infinite'],
  },
  {
    pattern: /ico.*shadow of the colossus/i,
    games: ['ICO', 'Shadow of the Colossus'],
  },
  {
    pattern: /god of war collection/i,
    games: ['God of War', 'God of War II'],
  },
  {
    pattern: /super mario 3d all[- ]?stars/i,
    games: ['Super Mario 64', 'Super Mario Sunshine', 'Super Mario Galaxy'],
  },
  {
    pattern: /super mario all[- ]?stars/i,
    games: ['Super Mario Bros.', 'Super Mario Bros. 2', 'Super Mario Bros. 3'],
  },
  {
    pattern: /castlevania requiem/i,
    games: ['Castlevania: Symphony of the Night', 'Castlevania: Rondo of Blood'],
  },
  {
    pattern: /grand theft auto.*(trilogy|double pack)/i,
    games: ['Grand Theft Auto III', 'Grand Theft Auto: Vice City', 'Grand Theft Auto: San Andreas'],
  },
  {
    pattern: /metal gear solid:\s*master collection(?!.*version)/i,
    games: ['Metal Gear Solid', 'Metal Gear Solid 2: Sons of Liberty', 'Metal Gear Solid 3: Snake Eater'],
  },
  {
    pattern: /batman.*return to arkham/i,
    games: ['Batman: Arkham Asylum', 'Batman: Arkham City'],
  },
  {
    pattern: /crash bandicoot.*n\.?\s*sane trilogy/i,
    games: ['Crash Bandicoot', 'Crash Bandicoot 2: Cortex Strikes Back', 'Crash Bandicoot: Warped'],
  },
  {
    pattern: /spyro.*reignited trilogy/i,
    games: ['Spyro the Dragon', "Spyro 2: Ripto's Rage!", 'Spyro: Year of the Dragon'],
  },
  {
    pattern: /kingdom hearts.*(1\.5|2\.5|all-in-one)/i,
    games: ['Kingdom Hearts', 'Kingdom Hearts II', 'Kingdom Hearts: Birth by Sleep'],
  },
  {
    pattern: /devil may cry.*hd collection/i,
    games: ['Devil May Cry', 'Devil May Cry 2', "Devil May Cry 3: Dante's Awakening"],
  },
  {
    pattern: /tomb raider.*(i[–-]iii|1[–-]3).*remastered/i,
    games: ['Tomb Raider', 'Tomb Raider II', 'Tomb Raider III'],
  },
  {
    pattern: /silent hill.*hd collection/i,
    games: ['Silent Hill 2', 'Silent Hill 3'],
  },
];

function extractYear(raw: string): number | null {
  const m = raw.match(/\b(19[89]\d|20[0-2]\d)\b/);
  return m ? Number(m[1]) : null;
}

export function isMultiGameCollectionTitle(raw: string): boolean {
  return COLLECTION_TITLE_REGEX.test(raw) && !/master collection version/i.test(raw);
}

export function isAmbiguousRebootTitle(raw: string): boolean {
  const norm = normalizeTitle(raw);
  if (!AMBIGUOUS_REBOOT_TITLES.has(norm)) return false;
  return extractYear(raw) === null;
}

/** Remove ™, ®, © e ℠, que as lojas colocam nos nomes (ex.: "DARK SOULS™ III"). */
export function stripTrademarks(raw: string): string {
  return raw.replace(/[™®©℠]/g, '');
}

export function normalizeTitle(raw: string): string {
  // Os símbolos saem antes do NFKD, que transformaria "Souls™" em "SoulsTM"
  let s = stripTrademarks(raw)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  s = s.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  s = s.replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ');
  s = s.replace(EDITION_SUFFIX_REGEX, ' ').replace(STANDALONE_3D_REGEX, ' ');
  // Padroniza "Episode One/Two/Three" -> "Episode 1/2/3" e "WWII" -> "WW2"
  s = s
    .replace(/\b(episode|part|chapter|act)\s+one\b/g, '$1 1')
    .replace(/\b(episode|part|chapter|act)\s+two\b/g, '$1 2')
    .replace(/\b(episode|part|chapter|act)\s+three\b/g, '$1 3')
    .replace(/\b(episode|part|chapter|act)\s+four\b/g, '$1 4')
    .replace(/\bwwii\b/g, 'ww2');
  s = s
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => ROMAN_MAP[tok] ?? tok)
    .join(' ');
  s = s.replace(/^the\s+/, '');
  return s.trim();
}

const CANONICAL_EQUIVALENTS: Record<string, string[]> = {
  'black mesa': ['half life'],
  'half life': ['black mesa'],
  'half life source': ['half life'],
  'half life 2 update': ['half life 2'],
  'call of duty 4 modern warfare': ['call of duty modern warfare'],
  'call of duty modern warfare': ['call of duty 4 modern warfare'],
  'resident evil 1': ['resident evil'],
  'metal gear solid delta snake eater': ['metal gear solid 3 snake eater'],
  'metal gear solid d snake eater': ['metal gear solid 3 snake eater'],
};

export function expandCanonicalAliases(normKey: string): string[] {
  if (!normKey) return [];
  const extras = CANONICAL_EQUIVALENTS[normKey] ?? [];
  return [normKey, ...extras];
}

/**
 * Extrai todas as chaves normalizadas válidas de um título da aba Ordem Cronológica,
 * lidando com títulos compostos (+ DLC, (Remake: ...), &, /, I, II e III).
 */
export function getTimelineMatchKeys(entryTitle: string): string[] {
  const keys = new Set<string>();
  const add = (raw: string) => {
    const n = normalizeTitle(raw);
    if (!n) return;
    for (const alias of expandCanonicalAliases(n)) {
      keys.add(alias);
    }
  };

  add(entryTitle);

  // Remove prefixo "DLC " ou "DLC: " para casar com títulos vindos de conquistas/lojas
  if (/^dlc[\s:]+/i.test(entryTitle)) {
    add(entryTitle.replace(/^dlc[\s:]+/i, ''));
  }

  // Parte principal antes de "+ DLC ..." ou "+ ..."
  if (entryTitle.includes('+')) {
    add(entryTitle.split(/\s*\+\s*/)[0]);
  }

  // Remakes citados entre parênteses, ex.: "Half-Life (Remake: Black Mesa)"
  const remakeMatch = entryTitle.match(/\((?:Mod\s+)?Remake:\s*([^)]+)\)/i);
  if (remakeMatch?.[1]) {
    add(remakeMatch[1]);
  }

  // Resident Evil 3: Nemesis (1ª/2ª Metade) também casa com "Resident Evil 3" (Remake 2020)
  if (/resident evil 3:\s*nemesis/i.test(entryTitle)) {
    add('Resident Evil 3');
  }

  // Padrão "Call of Duty: Modern Warfare I, II e III (Reboot)"
  if (/modern warfare\s+i,\s*ii\s+e\s+iii/i.test(entryTitle)) {
    add('Call of Duty: Modern Warfare');
    add('Call of Duty: Modern Warfare 2');
    add('Call of Duty: Modern Warfare 3');
  }

  // Padrão "Final Fantasy VII (Original) / Remake & Rebirth"
  if (/final fantasy vii.*remake.*rebirth/i.test(entryTitle)) {
    add('Final Fantasy VII');
    add('Final Fantasy VII Remake');
    add('Final Fantasy VII Rebirth');
  }

  // Pares simples com " & " onde cada lado tem pelo menos 2 palavras ou número (ex.: "Nioh & Nioh 2", "Super Mario Galaxy & Super Mario Galaxy 2")
  const noParens = entryTitle.replace(/\([^)]*\)/g, ' ').trim();
  if (noParens.includes(' & ') && !noParens.includes('->')) {
    const parts = noParens.split(/\s+&\s+/).map((p) => p.trim()).filter(Boolean);
    if (parts.length === 2 && parts.every((p) => p.split(/\s+/).length >= 1)) {
      for (const p of parts) {
        if (p.length >= 4) add(p);
      }
    }
  }

  return Array.from(keys);
}

function expandCollections(
  externalTitles: string[],
): Array<{ title: string; originLabel: string; isCollectionRoot?: boolean; fromCollection?: boolean }> {
  const expanded: Array<{
    title: string;
    originLabel: string;
    isCollectionRoot?: boolean;
    fromCollection?: boolean;
  }> = [];
  for (const raw of externalTitles) {
    const clean = raw.trim();
    const title = stripTrademarks(clean).trim();
    if (title.length < 2) continue;
    const matchedRules = COLLECTION_EXPANSIONS.filter((rule) => rule.pattern.test(title));
    expanded.push({ title, originLabel: clean, isCollectionRoot: matchedRules.length > 0 });

    for (const rule of matchedRules) {
      for (const innerGame of rule.games) {
        expanded.push({
          title: innerGame,
          originLabel: `${COLLECTION_LABEL}${clean}`,
          fromCollection: true,
        });
      }
    }
  }
  return expanded;
}

function tokenList(norm: string): string[] {
  // Mantém letras isoladas (ex.: "f" em "Silent Hill f", "x" em "Mega Man X") para não colidir com o jogo original
  return norm.split(' ').filter((w) => w.length >= 1 && w !== 'a');
}

function diceCoefficient(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) {
    if (b.has(t)) inter++;
  }
  return (2 * inter) / (a.size + b.size);
}

/**
 * Avalia se dois títulos normalizados podem ser um match parcial plausível (para revisão),
 * bloqueando falsos positivos de spin-offs (ex.: Vice City Stories != Vice City,
 * Resident Evil Survivor != Resident Evil, Call of Duty WWII != Call of Duty,
 * Lords of the Fallen != Myth: The Fallen Lords).
 */
function scorePartialMatch(extNorm: string, gameNorm: string): number {
  const extArr = tokenList(extNorm);
  const gameArr = tokenList(gameNorm);
  if (extArr.length === 0 || gameArr.length === 0) return 0;

  // 1. Números devem ser idênticos (impede RE 2 <-> RE 3, Halo 1 <-> Halo 2)
  const extNums = extArr.filter((t) => /^\d+$/.test(t)).join(',');
  const gameNums = gameArr.filter((t) => /^\d+$/.test(t)).join(',');
  if (extNums !== gameNums) return 0;

  // 2. Primeira palavra principal deve coincidir (impede "Lords of the Fallen" <-> "Myth: The Fallen Lords")
  if (extArr[0] !== gameArr[0]) return 0;

  const extSet = new Set(extArr);
  const gameSet = new Set(gameArr);

  // 3. Palavras extras que estejam no título externo mas NÃO no catálogo:
  // se houver qualquer palavra distinta/spin-off (ex.: Stories, Survivor, Decay, WWII, HQ, Revelations, Requiem), rejeita!
  const extraInExt = extArr.filter((t) => !gameSet.has(t));
  const extraInGame = gameArr.filter((t) => !extSet.has(t));

  if (extraInExt.some((w) => DISTINCT_GAME_WORDS.has(w))) return 0;
  if (extraInGame.some((w) => DISTINCT_GAME_WORDS.has(w))) return 0;

  // 4. Se o título externo tem palavras extras desconhecidas além do título do catálogo,
  // provavelmente é um spin-off/subtítulo diferente (ex.: "Resident Evil: Outbreak" vs "Resident Evil")
  if (extraInExt.length > 0 && extraInGame.length === 0) {
    return 0;
  }

  // 5. Permite revisão quando o título externo é prefixo exato de um título com subtítulo no catálogo
  // (ex.: "Resident Evil 3" -> "Resident Evil 3: Nemesis", "Halo" -> "Halo: Combat Evolved")
  const isPrefix =
    extArr.length >= 2 &&
    extArr.length < gameArr.length &&
    extArr.every((tok, idx) => gameArr[idx] === tok);

  const sim = diceCoefficient(extSet, gameSet);
  if (isPrefix && sim >= 0.72) {
    return Number(Math.min(0.89, sim + 0.08).toFixed(2));
  }

  if (sim >= 0.86) {
    return Number(sim.toFixed(2));
  }

  return 0;
}

interface IndexedGame {
  game: CatalogGame;
  exactLower: Set<string>;
  normalizedKeys: string[];
}

function buildIndex(catalog: CatalogGame[]): IndexedGame[] {
  return catalog.map((game) => {
    const editionNames = game.editions
      .map((e) => e.title)
      .filter((t) => !isMultiGameCollectionTitle(t));
    const rawNames = [game.title, ...(game.aliases ?? []), ...editionNames];
    const exactLower = new Set(rawNames.map((n) => n.trim().toLowerCase()));
    const normalizedSet = new Set<string>();
    for (const raw of rawNames) {
      const n = normalizeTitle(raw);
      for (const alias of expandCanonicalAliases(n)) {
        normalizedSet.add(alias);
      }
    }
    return { game, exactLower, normalizedKeys: Array.from(normalizedSet) };
  });
}

/**
 * Cruza uma lista de títulos externos (YGP, RecompAchievements, Steam, RA, PSN, Xbox ou texto)
 * com o catálogo Must-Play, expandindo coletâneas (ex.: Master Chief Collection -> Halo 1..4)
 * e evitando falsos positivos de spin-offs.
 */
export function matchExternalTitles(
  externalTitles: string[],
  catalog: CatalogGame[],
  source: SyncSource,
): SyncMatchReport {
  const uniqueRaw = Array.from(new Set(externalTitles.map((t) => t.trim()).filter((t) => t.length >= 2)));
  const candidates = expandCollections(uniqueRaw);
  const index = buildIndex(catalog);

  const autoMatched: SyncMatchCandidate[] = [];
  const needsReview: SyncMatchCandidate[] = [];
  const unmatched: string[] = [];
  const matchedGameIds = new Set<string>();

  for (const { title: ext, originLabel, isCollectionRoot, fromCollection } of candidates) {
    const extLower = ext.toLowerCase();
    const extNorm = normalizeTitle(ext);
    if (!extNorm) continue;

    // Ignora títulos de coletânea raiz para não marcar automaticamente o jogo #1
    if (isCollectionRoot || isMultiGameCollectionTitle(ext)) {
      continue;
    }

    const extYear = extractYear(ext);
    const isAmbiguousTitle = AMBIGUOUS_REBOOT_TITLES.has(extNorm);
    const isTombRaider2013Definitive =
      extNorm === 'tomb raider' && /definitive edition/i.test(ext);
    const isCodMwRebootRoman =
      /modern warfare\s+(ii|iii)\b/i.test(ext) && !/campaign remastered/i.test(ext);

    let best: SyncMatchCandidate | null = null;

    for (const item of index) {
      // Proteção contra reboots de mesmo nome (ex.: Tomb Raider 2013 vs 1996, Call of Duty HQ vs 2003,
      // Modern Warfare II 2022 vs Modern Warfare 2 2009, God of War 2018 vs 2005)
      if (isAmbiguousTitle && item.normalizedKeys.includes(extNorm)) {
        if (isTombRaider2013Definitive && item.game.year && item.game.year < 2010) {
          continue;
        }
        if (isCodMwRebootRoman && item.game.year && item.game.year < 2018) {
          continue;
        }
        if (extYear !== null && item.game.year !== null && Math.abs(extYear - item.game.year) >= 4) {
          continue;
        }
        if (extYear === null) {
          best = {
            externalTitle: originLabel,
            gameId: item.game.id,
            gameTitle: item.game.title,
            gameYear: item.game.year,
            gamePlatforms: item.game.officialPlatforms,
            gameCoverUrl: item.game.coverUrl,
            confidence: 0.85,
            reason: 'token',
          };
          continue;
        }
      }

      if (item.exactLower.has(extLower)) {
        best = {
          externalTitle: originLabel,
          gameId: item.game.id,
          gameTitle: item.game.title,
          gameYear: item.game.year,
          gamePlatforms: item.game.officialPlatforms,
          gameCoverUrl: item.game.coverUrl,
          confidence: 1.0,
          reason: 'exact',
        };
        break;
      }

      if (item.normalizedKeys.includes(extNorm)) {
        best = {
          externalTitle: originLabel,
          gameId: item.game.id,
          gameTitle: item.game.title,
          gameYear: item.game.year,
          gamePlatforms: item.game.officialPlatforms,
          gameCoverUrl: item.game.coverUrl,
          confidence: 0.96,
          reason: 'normalized',
        };
        break;
      }

      // Títulos ambíguos já são nomes completos: o match parcial só traria sequências
      // (ex.: "God of War" -> "God of War: Ragnarok")
      if (isAmbiguousTitle) continue;

      for (const gNorm of item.normalizedKeys) {
        const sim = scorePartialMatch(extNorm, gNorm);
        if (sim > 0 && (!best || sim > best.confidence)) {
          best = {
            externalTitle: originLabel,
            gameId: item.game.id,
            gameTitle: item.game.title,
            gameYear: item.game.year,
            gamePlatforms: item.game.officialPlatforms,
            gameCoverUrl: item.game.coverUrl,
            confidence: sim,
            reason: 'token',
          };
        }
      }
    }

    if (!best) {
      if (!fromCollection) unmatched.push(originLabel);
      continue;
    }

    if (matchedGameIds.has(best.gameId)) continue;

    // Jogos vindos de uma coletânea (ex.: Master Chief Collection) vão sempre para revisão individual
    // para o usuário confirmar apenas os que realmente zerou dentro do pacote.
    if (fromCollection) {
      needsReview.push({
        ...best,
        confidence: 0.9,
        reason: 'token',
      });
    } else if (best.confidence >= 0.92) {
      matchedGameIds.add(best.gameId);
      autoMatched.push(best);
    } else {
      needsReview.push(best);
    }
  }

  return {
    source,
    totalImported: uniqueRaw.length,
    autoMatched,
    needsReview,
    unmatched,
  };
}

function uniqueByGameId(candidates: SyncMatchCandidate[]): SyncMatchCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((cand) => {
    if (seen.has(cand.gameId)) return false;
    seen.add(cand.gameId);
    return true;
  });
}

/**
 * Junta o relatório de uma plataforma ao que já está aberto para revisão, para que
 * "Sincronizar todas" não descarte as confirmações pendentes das plataformas anteriores.
 * Jogos já marcados automaticamente por qualquer uma delas saem da revisão.
 */
export function mergeSyncReports(prev: SyncMatchReport | null, next: SyncMatchReport): SyncMatchReport {
  const autoMatched = uniqueByGameId([...(prev?.autoMatched ?? []), ...next.autoMatched]);
  const autoIds = new Set(autoMatched.map((cand) => cand.gameId));
  const prevSources = prev ? (prev.sources ?? [prev.source]) : [];
  return {
    source: next.source,
    sources: Array.from(new Set([...prevSources, next.source])),
    totalImported: (prev?.totalImported ?? 0) + next.totalImported,
    autoMatched,
    needsReview: uniqueByGameId([...(prev?.needsReview ?? []), ...next.needsReview]).filter(
      (cand) => !autoIds.has(cand.gameId),
    ),
    unmatched: Array.from(new Set([...(prev?.unmatched ?? []), ...next.unmatched])),
    ...(prev?.ownedCount !== undefined || next.ownedCount !== undefined
      ? { ownedCount: (prev?.ownedCount ?? 0) + (next.ownedCount ?? 0) }
      : {}),
    demotedCount: (prev?.demotedCount ?? 0) + (next.demotedCount ?? 0),
  };
}
