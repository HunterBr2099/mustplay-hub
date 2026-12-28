/**
 * Gera public/data/game-art.json: as cores de cada jogo (tiradas da capa ou da arte larga)
 * e, quando existe na Steam, a arte horizontal usada no destaque do topo.
 *
 *   npm run catalog:art            só processa jogos que ainda não estão no arquivo
 *   npm run catalog:art -- --all   refaz tudo
 *
 * Formato por jogo: { base, accent, wide?, focus? }
 *   base   cor dominante, vira o clima (fundo) do site
 *   accent cor mais viva, vira o destaque (números, linhas, botões)
 *   wide   URL da arte horizontal; focus = posição horizontal (0 a 1) do personagem
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';

const DATA_DIR = new URL('../public/data/', import.meta.url);
const OUT = fileURLToPath(new URL('game-art.json', DATA_DIR));
const { games } = JSON.parse(readFileSync(new URL('catalog.json', DATA_DIR), 'utf8'));
const refreshAll = process.argv.includes('--all');
const previous = !refreshAll && existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

/** Ajustes manuais: vencem o cálculo automático. */
const OVERRIDES = {
  'red-dead-redemption-2': { base: '#8a1015', accent: '#ffb52e', focus: 0.68 },
  'half-life-2': { base: '#4d616c', accent: '#ff9d3d', focus: 0.73 },
  'clair-obscur-expedition-33': { base: '#5c5a3c', accent: '#ead28c', focus: 0.62 },
  'baldurs-gate-3': { base: '#17507a', accent: '#ff9a6b', focus: 0.26 },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normalize = (title) =>
  title
    .replace(/[™®©]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

async function getJpeg(url) {
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!resp.ok) return null;
    return jpeg.decode(Buffer.from(await resp.arrayBuffer()), { useTArray: true, maxMemoryUsageInMB: 256 });
  } catch {
    return null;
  }
}

async function getJson(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (resp.ok) return await resp.json();
      if (resp.status !== 429) return null;
    } catch {
      // tenta de novo
    }
    await sleep(20_000);
  }
  return null;
}

function toHsv(r, g, b) {
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  let h = 0;
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta + 6) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
  }
  return { h: h * 60, s: max === 0 ? 0 : delta / max, v: max / 255 };
}

const BINS = 24;
const hex = (bin) =>
  `#${[bin.r, bin.g, bin.b].map((c) => Math.round(c / bin.w).toString(16).padStart(2, '0')).join('')}`;
const hueGap = (a, b) => {
  const gap = Math.abs(a - b) * (360 / BINS);
  return Math.min(gap, 360 - gap);
};

function pickColors({ data, width, height }) {
  const make = () => Array.from({ length: BINS }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  const mood = make();
  const vivid = make();
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 20_000)));
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const p = (y * width + x) * 4;
      const [r, g, b] = [data[p], data[p + 1], data[p + 2]];
      const { h, s, v } = toHsv(r, g, b);
      const idx = Math.floor(h / (360 / BINS)) % BINS;
      const add = (bin, w) => {
        bin.w += w;
        bin.r += r * w;
        bin.g += g * w;
        bin.b += b * w;
      };
      if (s > 0.15 && v > 0.08) add(mood[idx], s);
      if (s > 0.4 && v > 0.45) add(vivid[idx], s * s * v);
    }
  }
  const rank = (bins) => bins.map((bin, i) => ({ ...bin, i })).filter((bin) => bin.w > 0).sort((a, b) => b.w - a.w);
  const [base] = rank(mood);
  if (!base) return null; // capa em preto e branco: o site usa a cor padrão
  const vividRank = rank(vivid);
  // Prefere um destaque de outro tom, desde que ele apareça de verdade na imagem
  const contrast = vividRank.find((bin) => hueGap(bin.i, base.i) >= 40 && bin.w >= vividRank[0].w * 0.2);
  return { base: hex(base), accent: hex(contrast ?? vividRank[0] ?? base) };
}

/** Centro horizontal do detalhe da arte, para enquadrar o personagem e não o cenário vazio. */
function findFocus({ data, width, height }) {
  const cols = new Float64Array(48);
  const step = 4;
  const lum = (x, y) => {
    const p = (y * width + x) * 4;
    return data[p] * 0.3 + data[p + 1] * 0.59 + data[p + 2] * 0.11;
  };
  for (let y = step; y < height - step; y += step) {
    for (let x = step; x < width - step; x += step) {
      cols[Math.floor((x / width) * cols.length)] +=
        Math.abs(lum(x, y) - lum(x + step, y)) + Math.abs(lum(x, y) - lum(x, y + step));
    }
  }
  const mean = cols.reduce((a, b) => a + b, 0) / cols.length;
  let weight = 0;
  let sum = 0;
  cols.forEach((value, i) => {
    const w = Math.max(0, value - mean) ** 2;
    weight += w;
    sum += w * ((i + 0.5) / cols.length);
  });
  return weight > 0 ? Number((sum / weight).toFixed(2)) : 0.5;
}

async function findSteamAppId(game) {
  const linked = JSON.stringify([game.officialLinks, game.editions.map((ed) => [ed.sourceUrl, ed.howToPlay])]).match(
    /store\.steampowered\.com\/app\/(\d+)/,
  );
  const wanted = normalize(game.title);
  const candidates = [];
  if (linked) candidates.push(linked[1]);
  if (/\bpc\b/i.test(game.officialPlatforms)) {
    const found = await getJson(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(game.title)}&l=english&cc=US`,
    );
    for (const item of found?.items ?? []) {
      if (normalize(item.name) === wanted) candidates.push(String(item.id));
    }
  }
  for (const appId of new Set(candidates)) {
    await sleep(1500); // appdetails aceita ~200 consultas a cada 5 minutos
    const details = (await getJson(`https://store.steampowered.com/api/appdetails?appids=${appId}&filters=basic,release_date&l=english`))?.[appId]?.data;
    const year = Number(details?.release_date?.date?.match(/\d{4}/)?.[0]);
    // Mesmo nome não basta: "Resident Evil 4" existe em 2005 e 2023
    if (details && normalize(details.name) === wanted && Math.abs(year - game.year) <= 2) return appId;
  }
  return null;
}

async function buildArt(game) {
  const appId = await findSteamAppId(game);
  const wideUrl = appId && `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`;
  const wide = wideUrl ? await getJpeg(wideUrl) : null;
  const image = wide ?? (await getJpeg((game.coverUrl ?? '').replace(/\/t_[a-z0-9_]+\//, '/t_cover_big/')));
  const colors = image && pickColors(image);
  return {
    ...(colors ?? {}),
    ...(wide ? { wide: wideUrl, focus: findFocus(wide) } : {}),
    ...(OVERRIDES[game.id] ?? {}),
  };
}

const queue = games.filter((game) => !previous[game.id]);
const result = { ...previous };
let finished = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let game = queue.shift(); game; game = queue.shift()) {
      result[game.id] = await buildArt(game);
      if (++finished % 50 === 0) console.log(`${finished} jogos processados`);
    }
  }),
);

const ordered = Object.fromEntries(games.map((game) => [game.id, result[game.id] ?? {}]));
writeFileSync(OUT, `{\n${Object.entries(ordered).map(([id, art]) => `${JSON.stringify(id)}:${JSON.stringify(art)}`).join(',\n')}\n}\n`);
const values = Object.values(ordered);
console.log(`game-art.json: ${values.length} jogos, ${values.filter((a) => a.accent).length} com cor, ${values.filter((a) => a.wide).length} com arte larga`);
