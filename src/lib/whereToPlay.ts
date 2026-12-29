import type { CatalogGame, EditionSummary } from '../types/catalog';
import type { Language } from './i18n';

export interface QuickLink {
  label: string;
  url: string;
  kind: 'store' | 'emulator' | 'recomp';
}

const EMULATOR_RULES: Array<{ pattern: RegExp; label: string; url: string }> = [
  { pattern: /\b(nintendo 64|n64|project64|simple64)\b/i, label: 'Simple64 / Project64 (N64)', url: 'https://simple64.github.io/' },
  { pattern: /\b(ps1|playstation 1|duckstation|playstation(?!\s*[2345]| vita))\b/i, label: 'DuckStation (PS1)', url: 'https://www.duckstation.org/' },
  { pattern: /\b(ps2|playstation 2|pcsx2)\b/i, label: 'PCSX2 (PS2)', url: 'https://pcsx2.net/' },
  { pattern: /\b(ps3|playstation 3|rpcs3)\b/i, label: 'RPCS3 (PS3)', url: 'https://rpcs3.net/' },
  { pattern: /\b(ps vita|playstation vita|vita3k)\b/i, label: 'Vita3K (PS Vita)', url: 'https://vita3k.org/' },
  { pattern: /\b(psp|ppsspp)\b/i, label: 'PPSSPP (PSP)', url: 'https://www.ppsspp.org/' },
  { pattern: /\b(gamecube|dolphin|\bwii\b(?!\s*u))\b/i, label: 'Dolphin (GC/Wii)', url: 'https://dolphin-emu.org/' },
  { pattern: /\b(wii u|cemu)\b/i, label: 'Cemu (Wii U)', url: 'https://cemu.info/' },
  { pattern: /\b(3ds|nintendo 3ds|citra|azahar)\b/i, label: 'Azahar (3DS)', url: 'https://azahar-emu.org/' },
  { pattern: /\b(nintendo ds|\bds\b|melonds)\b/i, label: 'melonDS (DS)', url: 'https://melonds.kuribo64.net/' },
  { pattern: /\b(snes|super nintendo|snes9x)\b/i, label: 'Snes9x (SNES)', url: 'https://www.snes9x.com/' },
  { pattern: /\b(\bnes\b|nintendo entertainment system|mesen)\b/i, label: 'Mesen (NES)', url: 'https://www.mesen.ca/' },
  { pattern: /\b(gba|game boy advance|mgba)\b/i, label: 'mGBA (GBA)', url: 'https://mgba.io/' },
  { pattern: /\b(game boy color|game boy(?!\s*advance)|gbc|sameboy)\b/i, label: 'SameBoy (GB/GBC)', url: 'https://sameboy.github.io/' },
  { pattern: /\b(dreamcast|flycast)\b/i, label: 'Flycast (Dreamcast)', url: 'https://github.com/flyinghead/flycast' },
  { pattern: /\b(sega saturn|saturn|mednafen)\b/i, label: 'Mednafen (Saturn)', url: 'https://mednafen.github.io/' },
  { pattern: /\b(genesis|mega drive|blastem)\b/i, label: 'BlastEm (Mega Drive)', url: 'https://www.retrodev.com/blastem/' },
  { pattern: /\b(xbox 360|xenia)\b/i, label: 'Xenia (Xbox 360)', url: 'https://xenia.jp/' },
  { pattern: /\b(xemu|\bxbox\b(?!\s*(360|one|series|live)))\b/i, label: 'xemu (Xbox)', url: 'https://xemu.app/' },
];

const RECOMP_SCENE_REGEX =
  /\b(nintendo 64|n64|ps1|playstation 1|playstation(?!\s*[345]| vita)|ps2|playstation 2|gamecube|wii(?!\s*u)|dreamcast|snes|super nintendo|gba|game boy advance|nintendo ds|\bds\b|3ds|xbox 360)\b/i;

function cleanSearchTitle(title: string): string {
  return title
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyItad(title: string): string {
  return cleanSearchTitle(title)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractSteamAppId(game: CatalogGame, edition: EditionSummary): string | null {
  const sources = [
    edition.sourceUrl || '',
    edition.howToPlay || '',
    ...game.officialLinks.map((l) => l.url),
  ];
  for (const s of sources) {
    const m = s.match(/steampowered\.com\/app\/(\d+)/i) || s.match(/steam\s+app\s+(\d+)/i);
    if (m) return m[1];
  }
  return null;
}

export function inferStoreLabel(url: string, fallback: string): string {
  const low = url.toLowerCase();
  if (low.includes('steampowered.com')) return 'Steam';
  if (low.includes('gog.com')) return 'GOG';
  if (low.includes('epicgames.com')) return 'Epic Games';
  if (low.includes('store.playstation.com')) return 'PlayStation Store';
  if (low.includes('xbox.com')) return 'Xbox Store';
  if (low.includes('pcgamingwiki.com')) return 'PCGamingWiki';
  if (low.includes('nintendo.com')) {
    if (low.includes('classics')) return 'Nintendo Classics (Switch)';
    if (low.includes('switch-2')) return 'Nintendo (Switch 2)';
    return 'Nintendo eShop';
  }
  return fallback;
}

/**
 * Monta os links de Recomp/Decomp, Onde Comprar e Emuladores ESPECÍFICOS de uma única edição,
 * com termos de busca limpos, cobertura completa de consoles e sem duplicar rótulos.
 */
export function buildEditionLinks(game: CatalogGame, edition: EditionSummary, lang: Language = 'pt-BR'): QuickLink[] {
  const links: QuickLink[] = [];
  const seenUrls = new Set<string>();
  const seenLabels = new Set<string>();

  const pushUnique = (item: QuickLink) => {
    const labelKey = item.label.toLowerCase();
    if (!item.url || seenUrls.has(item.url) || seenLabels.has(labelKey)) return;
    seenUrls.add(item.url);
    seenLabels.add(labelKey);
    links.push(item);
  };

  // Contexto apenas DESTA edição (só usa plataformas do jogo se houver 1 única edição)
  const edContext =
    game.editions.length === 1
      ? `${edition.title} ${edition.howToPlay} ${game.officialPlatforms}`
      : `${edition.title} ${edition.howToPlay}`;

  const q = encodeURIComponent(cleanSearchTitle(edition.title || game.title));

  // 1. Recomps / Decomps apenas DESTA edição
  if (edition.communityProjects.length > 0) {
    for (const proj of edition.communityProjects) {
      if (proj.url) {
        const isGithub = /github\.com|gitlab\.com/i.test(proj.url);
        pushUnique({
          label: isGithub ? `GitHub: ${proj.name}` : `Recomp: ${proj.name}`,
          url: proj.url,
          kind: 'recomp',
        });
      }
    }
    pushUnique({
      label: 'RecompLauncher / Store',
      url: `https://recomplauncher.com/?lang=${lang === 'pt-BR' ? 'pt-BR' : 'en'}`,
      kind: 'recomp',
    });
  } else if (RECOMP_SCENE_REGEX.test(edContext)) {
    // Console clássico com cena ativa de recomps/decomps: permite verificar novidades em 1 clique
    pushUnique({
      label:
        lang === 'en'
          ? 'Search on RecompLauncher'
          : lang === 'ru'
            ? 'Искать в RecompLauncher'
            : 'Buscar no RecompLauncher',
      url: `https://recomplauncher.com/?lang=${lang === 'pt-BR' ? 'pt-BR' : 'en'}`,
      kind: 'recomp',
    });
    pushUnique({
      label:
        lang === 'en'
          ? 'Search on Gaming Emporium'
          : lang === 'ru'
            ? 'Искать в Gaming Emporium'
            : 'Buscar no Gaming Emporium',
      url: `https://thegamingemporium.com/?s=${q}`,
      kind: 'recomp',
    });
  }

  // 2. Emuladores apenas DESTA edição
  for (const rule of EMULATOR_RULES) {
    if (rule.pattern.test(edContext)) {
      pushUnique({ label: rule.label, url: rule.url, kind: 'emulator' });
    }
  }

  // 3. Lojas compatíveis com ESTA edição
  // Remove menções a "jogue no PC usando <emulador>" ou "recompilação para PC" antes de detectar se há versão oficial de PC
  const storeContext = edContext
    .replace(/jogue no pc usando[^.;]*/gi, '')
    .replace(/recompila[çc][ãa]o[^.;]*pc[^.;]*/gi, '')
    .replace(/port comunit[áa]rio[^.;]*pc[^.;]*/gi, '');
  const hasPc =
    /\b(pc|steam|gog|epic games|windows|battle\.net)\b/i.test(storeContext) ||
    (game.editions.length === 1 && /\bpc\b/i.test(game.officialPlatforms));
  const hasSwitchClassics = /\b(nintendo classics|switch online)\b/i.test(edContext);
  const hasSwitch2 = /\bswitch 2\b/i.test(edContext) && !hasSwitchClassics;
  const hasSwitch = /\bswitch\b/i.test(edContext) && !hasSwitchClassics;
  const hasModernPs = /\b(ps4|ps5|playstation 4|playstation 5)\b/i.test(edContext);
  const hasModernXbox = /\b(xbox one|xbox series)\b/i.test(edContext);

  // Links oficiais já cadastrados que combinem com esta edição
  for (const lk of game.officialLinks) {
    const low = lk.url.toLowerCase();
    if (hasPc && (low.includes('steampowered.com') || low.includes('gog.com') || low.includes('epicgames.com') || low.includes('pcgamingwiki.com'))) {
      pushUnique({ label: inferStoreLabel(lk.url, lk.label), url: lk.url, kind: 'store' });
    } else if ((hasSwitch || hasSwitch2) && low.includes('nintendo.com')) {
      if (hasSwitch2 && low.includes('switch-2')) {
        pushUnique({ label: inferStoreLabel(lk.url, lk.label), url: lk.url, kind: 'store' });
      } else if (!hasSwitch2 && !low.includes('switch-2')) {
        pushUnique({ label: inferStoreLabel(lk.url, lk.label), url: lk.url, kind: 'store' });
      }
    } else if (hasModernPs && low.includes('playstation.com')) {
      pushUnique({ label: inferStoreLabel(lk.url, lk.label), url: lk.url, kind: 'store' });
    } else if (hasModernXbox && low.includes('xbox.com')) {
      pushUnique({ label: inferStoreLabel(lk.url, lk.label), url: lk.url, kind: 'store' });
    }
  }

  if (hasPc) {
    if (!links.some((l) => l.url.includes('steampowered.com'))) {
      // Se a própria edição já tem sourceUrl da Steam, usa o link direto dela
      const directSteam = edition.sourceUrl && edition.sourceUrl.includes('steampowered.com') ? edition.sourceUrl : null;
      pushUnique({
        label: 'Steam',
        url: directSteam || `https://store.steampowered.com/search/?term=${q}`,
        kind: 'store',
      });
    }
    if (!links.some((l) => l.url.includes('gog.com'))) {
      pushUnique({
        label: 'GOG',
        url: `https://www.gog.com/en/games?query=${q}`,
        kind: 'store',
      });
    }
    const steamAppId = extractSteamAppId(game, edition);
    const itadSlug = slugifyItad(edition.title || game.title);
    const itadUrl = steamAppId
      ? `https://isthereanydeal.com/steam/app/${steamAppId}/`
      : `https://isthereanydeal.com/game/${itadSlug}/info/`;

    pushUnique({
      label: 'IsThereAnyDeal',
      url: itadUrl,
      kind: 'store',
    });
    pushUnique({
      label: 'GG.deals',
      url: `https://gg.deals/games/?title=${q}`,
      kind: 'store',
    });
    if (!links.some((l) => l.url.includes('pcgamingwiki.com'))) {
      pushUnique({
        label: 'PCGamingWiki',
        url: `https://www.pcgamingwiki.com/w/index.php?search=${q}`,
        kind: 'store',
      });
    }
  }

  if (hasSwitchClassics && !links.some((l) => l.url.includes('nintendo.com'))) {
    pushUnique({
      label: 'Nintendo Switch Online (Classics)',
      url: 'https://www.nintendo.com/us/online/nintendo-switch-online/classic-games/',
      kind: 'store',
    });
  } else if ((hasSwitch || hasSwitch2) && !links.some((l) => l.url.includes('nintendo.com'))) {
    const nintendoBase = lang === 'pt-BR' ? 'https://www.nintendo.com/pt-br/search/' : 'https://www.nintendo.com/us/search/';
    pushUnique({
      label: hasSwitch2 ? 'Nintendo eShop (Switch 2)' : 'Nintendo eShop',
      url: `${nintendoBase}#q=${q}&p=1&cat=gme&sort=df`,
      kind: 'store',
    });
  }
  if (hasModernPs && !links.some((l) => l.url.includes('playstation.com'))) {
    const psLocale = lang === 'pt-BR' ? 'pt-br' : 'en-us';
    pushUnique({
      label: 'PlayStation Store',
      url: `https://store.playstation.com/${psLocale}/search/${q}`,
      kind: 'store',
    });
  }
  if (hasModernXbox && !links.some((l) => l.url.includes('xbox.com'))) {
    const xbLocale = lang === 'pt-BR' ? 'pt-br' : 'en-us';
    pushUnique({
      label: 'Xbox Store',
      url: `https://www.xbox.com/${xbLocale}/Search/Results?q=${q}`,
      kind: 'store',
    });
  }

  return links;
}

/**
 * Resumo para a Roleta (usa a edição principal do jogo).
 */
export function buildWhereToPlayLinks(game: CatalogGame, lang: Language = 'pt-BR'): QuickLink[] {
  const first = game.editions[0];
  if (!first) return [];
  return buildEditionLinks(game, first, lang);
}

export function getEmulatorNamesForGame(game: CatalogGame): string[] {
  const names = new Set<string>();
  for (const ed of game.editions) {
    for (const lk of buildEditionLinks(game, ed)) {
      if (lk.kind === 'emulator') names.add(lk.label);
    }
  }
  return Array.from(names);
}

/**
 * Monta links de onde adquirir/assistir/ler, emuladores, recomps e RetroAchievements
 * para uma obra da aba Ordem Cronológica (jogos, DLCs, filmes, séries, animes, livros, HQs, mangás).
 */
export function buildTimelineLinks(
  entry: {
    title: string;
    mediaKind: string;
    platforms: string;
    emulators: string;
    retroAchievements: string;
  },
  lang: Language = 'pt-BR',
): QuickLink[] {
  const links: QuickLink[] = [];
  const seenUrls = new Set<string>();
  const seenLabels = new Set<string>();

  const pushUnique = (item: QuickLink) => {
    const labelKey = item.label.toLowerCase();
    if (!item.url || seenUrls.has(item.url) || seenLabels.has(labelKey)) return;
    seenUrls.add(item.url);
    seenLabels.add(labelKey);
    links.push(item);
  };

  const cleanTitle = entry.title
    .replace(/^(?:HQ|DLC|Livro|Filme|S[eé]rie|Anime|Mang[aá]|Pe[cç]a|Audio Drama|Novela)\s*:\s*/i, '')
    .split(/\s*(?:->|\+|&|\s+\/\s+)\s*/)[0]
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const q = encodeURIComponent(cleanTitle);
  const kind = entry.mediaKind;
  const ctx = `${entry.platforms} ${entry.emulators}`;

  if (kind === 'game' || kind === 'dlc') {
    const hasPc = /\b(pc|steam|gog|epic|windows|battle\.net)\b/i.test(entry.platforms);
    const hasPs = /\b(ps4|ps5|playstation 4|playstation 5)\b/i.test(entry.platforms);
    const hasXbox = /\b(xbox one|xbox series)\b/i.test(entry.platforms);
    const hasSwitch = /\bswitch\b/i.test(entry.platforms);

    if (hasPc) {
      pushUnique({ label: 'Steam', url: `https://store.steampowered.com/search/?term=${q}`, kind: 'store' });
      pushUnique({ label: 'GOG', url: `https://www.gog.com/en/games?query=${q}`, kind: 'store' });
      pushUnique({
        label: 'IsThereAnyDeal',
        url: `https://isthereanydeal.com/game/${slugifyItad(cleanTitle)}/info/`,
        kind: 'store',
      });
      pushUnique({ label: 'GG.deals', url: `https://gg.deals/games/?title=${q}`, kind: 'store' });
      pushUnique({ label: 'PCGamingWiki', url: `https://www.pcgamingwiki.com/w/index.php?search=${q}`, kind: 'store' });
    }
    if (hasPs) {
      const psLocale = lang === 'pt-BR' ? 'pt-br' : 'en-us';
      pushUnique({ label: 'PlayStation Store', url: `https://store.playstation.com/${psLocale}/search/${q}`, kind: 'store' });
    }
    if (hasXbox) {
      const xbLocale = lang === 'pt-BR' ? 'pt-br' : 'en-us';
      pushUnique({ label: 'Xbox Store', url: `https://www.xbox.com/${xbLocale}/Search/Results?q=${q}`, kind: 'store' });
    }
    if (hasSwitch) {
      const nintendoBase = lang === 'pt-BR' ? 'https://www.nintendo.com/pt-br/search/' : 'https://www.nintendo.com/us/search/';
      pushUnique({
        label: 'Nintendo eShop',
        url: `${nintendoBase}#q=${q}&p=1&cat=gme&sort=df`,
        kind: 'store',
      });
    }

    if (/\b(recomp|decomp|ship of harkinian|2ship2harkinian|zelda64recomp|openmw|daggerfall unity|devilutionx|dhewm3|gzdoom|re3|revc|sm64pc)\b/i.test(ctx)) {
      pushUnique({
        label: 'RecompLauncher',
        url: `https://recomplauncher.com/?lang=${lang === 'pt-BR' ? 'pt-BR' : 'en'}`,
        kind: 'recomp',
      });
      pushUnique({ label: 'Gaming Emporium', url: `https://thegamingemporium.com/?s=${q}`, kind: 'recomp' });
    }

    if (entry.emulators && !/^n[aã]o aplic[aá]vel/i.test(entry.emulators.trim())) {
      for (const rule of EMULATOR_RULES) {
        if (rule.pattern.test(ctx)) {
          pushUnique({ label: rule.label, url: rule.url, kind: 'emulator' });
        }
      }
      if (/\bretroarch\b/i.test(ctx)) {
        pushUnique({ label: 'RetroArch', url: 'https://www.retroarch.com/', kind: 'emulator' });
      }
      if (/\bscummvm\b/i.test(ctx)) {
        pushUnique({ label: 'ScummVM', url: 'https://www.scummvm.org/', kind: 'emulator' });
      }
      if (/\b(ryujinx|yuzu|eden|suyu)\b/i.test(ctx)) {
        pushUnique({ label: 'Ryujinx (Switch)', url: 'https://ryujinx.org/', kind: 'emulator' });
      }
    }

    if (
      entry.retroAchievements &&
      !/^(n[aã]o aplic[aá]vel|sem suporte|n\/a)/i.test(entry.retroAchievements.trim())
    ) {
      pushUnique({
        label: 'RetroAchievements',
        url: `https://retroachievements.org/searchresults.php?s=${q}`,
        kind: 'recomp',
      });
    }
  } else if (kind === 'movie' || kind === 'series' || kind === 'anime') {
    const jwRegion = lang === 'pt-BR' ? 'br/busca' : lang === 'ru' ? 'ru/поиск' : 'us/search';
    pushUnique({
      label:
        lang === 'en'
          ? 'Where to watch (JustWatch)'
          : lang === 'ru'
            ? 'Где смотреть (JustWatch)'
            : 'Onde assistir (JustWatch)',
      url: `https://www.justwatch.com/${jwRegion}?q=${q}`,
      kind: 'store',
    });
    const amazonHost = lang === 'pt-BR' ? 'amazon.com.br' : 'amazon.com';
    if (lang !== 'ru') {
      pushUnique({
        label: 'Prime Video / Amazon',
        url: `https://www.${amazonHost}/s?k=${q}&i=instant-video`,
        kind: 'store',
      });
    }
    if (kind === 'anime') {
      pushUnique({
        label: 'Crunchyroll',
        url: `https://www.crunchyroll.com/search?q=${q}`,
        kind: 'store',
      });
      pushUnique({
        label: 'MyAnimeList',
        url: `https://myanimelist.net/anime.php?q=${q}`,
        kind: 'emulator',
      });
    }
  } else if (kind === 'book' || kind === 'comic' || kind === 'manga') {
    if (lang !== 'ru') {
      const amazonHost = lang === 'pt-BR' ? 'amazon.com.br' : 'amazon.com';
      pushUnique({
        label: lang === 'pt-BR' ? 'Amazon Brasil' : 'Amazon',
        url: `https://www.${amazonHost}/s?k=${q}&i=stripbooks`,
        kind: 'store',
      });
    }
    pushUnique({
      label: 'Goodreads',
      url: `https://www.goodreads.com/search?q=${q}`,
      kind: 'emulator',
    });
    if (kind === 'manga') {
      pushUnique({
        label: 'MyAnimeList',
        url: `https://myanimelist.net/manga.php?q=${q}`,
        kind: 'emulator',
      });
    }
  } else {
    pushUnique({
      label:
        lang === 'en'
          ? 'Search on YouTube'
          : lang === 'ru'
            ? 'Искать на YouTube'
            : 'Buscar no YouTube',
      url: `https://www.youtube.com/results?search_query=${q}`,
      kind: 'emulator',
    });
    if (lang !== 'ru') {
      const amazonHost = lang === 'pt-BR' ? 'amazon.com.br' : 'amazon.com';
      pushUnique({
        label: lang === 'pt-BR' ? 'Amazon Brasil' : 'Amazon',
        url: `https://www.${amazonHost}/s?k=${q}`,
        kind: 'store',
      });
    }
  }

  return links;
}
