import { buildSiteTheme, gameTone, largeCover, onTone, type GameArt } from './gameArt';
import { formatHoursCompact, pluralRu, type Language } from './i18n';

export interface ShareCardGame {
  title: string;
  rank: number;
  coverUrl: string | null;
  art?: GameArt;
}

export interface ShareCardStats {
  playerName?: string;
  completedTotal: number;
  completedTop100: number;
  completedHours: number;
  /** Melhores jogos zerados, em ordem de ranking. O primeiro com imagem dá a arte e as cores. */
  highlights: ShareCardGame[];
  /** Jogo usado no fundo enquanto a pessoa ainda não zerou nenhum. */
  fallbackGame?: ShareCardGame;
  lang: Language;
}

const W = 1200;
const H = 630;
const LEFT = 64;
const DISPLAY = "Archivo, 'Unbounded', 'Arial Black', sans-serif";
const BODY = "'Familjen Grotesk', 'Golos Text', system-ui, sans-serif";

const imageCache = new Map<string, Promise<ImageBitmap | null>>();

/** Carrega com CORS: sem isso o navegador proíbe exportar o canvas. Falhou, o cartão sai sem a imagem. */
function loadImage(url: string | null | undefined): Promise<ImageBitmap | null> {
  if (!url) return Promise.resolve(null);
  let pending = imageCache.get(url);
  if (!pending) {
    // cache: 'reload' porque a página já guardou estas imagens sem o cabeçalho de CORS
    pending = fetch(url, { mode: 'cors', cache: 'reload', referrerPolicy: 'no-referrer' })
      .then((resp) => (resp.ok ? resp.blob() : Promise.reject(new Error(`HTTP ${resp.status}`))))
      .then((blob) => createImageBitmap(blob))
      .catch(() => {
        imageCache.delete(url);
        return null;
      });
    imageCache.set(url, pending);
  }
  return pending;
}

/** Primeiro jogo cuja arte pode ser usada: alguns servidores de capa não liberam a imagem. */
async function findBackdrop(games: ShareCardGame[]) {
  for (const game of games) {
    const isWide = Boolean(game.art?.wide);
    const image = await loadImage(isWide ? game.art?.wide : largeCover(game.coverUrl));
    if (image) return { game, image, isWide };
  }
  return null;
}

function drawCover(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number, py = 0.5) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) * py, sw, sh, x, y, w, h);
}

/** Maior tamanho de fonte, até `size`, em que o texto cabe na largura. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, weight: number, size: number, maxWidth: number) {
  ctx.font = `${weight} ${size}px ${family}`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth) ctx.font = `${weight} ${Math.floor((size * maxWidth) / width)}px ${family}`;
}

export async function renderProgressCardDataUrl(stats: ShareCardStats): Promise<string | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isEn = stats.lang === 'en';
  const isRu = stats.lang === 'ru';
  const candidates = [...stats.highlights, ...(stats.fallbackGame ? [stats.fallbackGame] : [])];

  const [backdrop, thumbs] = await Promise.all([
    findBackdrop(candidates),
    Promise.all(stats.highlights.map((game) => loadImage(game.coverUrl))),
    // Sem a fonte carregada, o canvas desenharia com a letra padrão
    Promise.allSettled([
      document.fonts.load(`800 100px ${isRu ? 'Unbounded' : 'Archivo'}`),
      document.fonts.load(`700 30px ${isRu ? "'Golos Text'" : "'Familjen Grotesk'"}`),
    ]),
  ]);
  const theme = buildSiteTheme((backdrop?.game ?? candidates[0])?.art, 'dark');

  // Fundo e arte do jogo, sumindo atrás do texto
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);
  if (backdrop?.isWide) {
    const { image, game } = backdrop;
    const width = (image.width * H) / image.height;
    const x = Math.min(W * 0.4, Math.max(W - width, 860 - (game.art?.focus ?? 0.5) * width));
    ctx.drawImage(image, x, 0, width, H);
  } else if (backdrop) {
    drawCover(ctx, backdrop.image, 600, 0, 600, H, 0.35);
  }
  const fade = ctx.createLinearGradient(0, 0, W, 0);
  fade.addColorStop(0, theme.bg);
  fade.addColorStop(0.5, theme.bg);
  fade.addColorStop(0.78, `${theme.bg}00`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, H);
  const floor = ctx.createLinearGradient(0, H, 0, H - 330);
  floor.addColorStop(0, theme.bg);
  floor.addColorStop(0.45, `${theme.bg}d9`);
  floor.addColorStop(1, `${theme.bg}00`);
  ctx.fillStyle = floor;
  ctx.fillRect(0, H - 330, W, 330);

  // Quem e quanto
  const name = (stats.playerName ?? '').trim();
  const headline = name
    ? isEn
      ? `${name}'s Must-Play journey`
      : isRu
        ? `Путь Must-Play: ${name}`
        : `Jornada Must-Play de ${name}`
    : isEn
      ? 'My Must-Play journey'
      : isRu
        ? 'Мой путь Must-Play'
        : 'Minha jornada Must-Play';
  ctx.fillStyle = theme.text;
  fitFont(ctx, headline, BODY, 700, 36, 640);
  ctx.fillText(headline, LEFT, 92);

  const hours =
    stats.completedHours > 0
      ? formatHoursCompact(stats.completedHours, stats.lang)
      : isRu
        ? '0\u00A0ч'
        : isEn
          ? '0h'
          : '0\u00A0h';
  ctx.fillStyle = theme.accent;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-7px';
  fitFont(ctx, hours, DISPLAY, 800, 200, 600);
  ctx.fillText(hours, LEFT - 8, 268);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  const count = stats.completedTotal;
  ctx.fillStyle = theme.text;
  ctx.font = `600 30px ${BODY}`;
  ctx.fillText(
    isEn
      ? `of main story across ${count} ${count === 1 ? 'game' : 'games'} beaten`
      : isRu
        ? `сюжета — ${count}\u00A0${pluralRu(count, 'пройденная игра', 'пройденные игры', 'пройденных игр')}`
        : `de história, em ${count} ${count === 1 ? 'jogo zerado' : 'jogos zerados'}`,
    LEFT,
    318,
  );

  // Top 100 com a mesma linha do site
  const barY = 398;
  const barW = W - LEFT * 2;
  ctx.font = `600 24px ${BODY}`;
  ctx.fillText(
    isEn
      ? `${stats.completedTop100} of the Top 100`
      : isRu
        ? `${stats.completedTop100} из Топ-100`
        : `${stats.completedTop100} do Top 100`,
    LEFT,
    barY - 14,
  );
  ctx.fillStyle = theme.surface3;
  ctx.fillRect(LEFT, barY, barW, 8);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(LEFT, barY, (barW * Math.min(100, stats.completedTop100)) / 100, 8);

  // Capas dos melhores zerados, cada uma com a sua cor
  const thumbW = 96;
  const thumbH = 136;
  const thumbY = 436;
  stats.highlights.forEach((game, i) => {
    const x = LEFT + i * (thumbW + 8);
    const image = thumbs[i];
    ctx.fillStyle = theme.surface3;
    ctx.fillRect(x, thumbY, thumbW, thumbH);
    const tone = gameTone(game.art, 'dark') ?? theme.accent;
    if (image) {
      drawCover(ctx, image, x, thumbY, thumbW, thumbH);
    } else {
      ctx.fillStyle = tone;
      ctx.font = `800 54px ${DISPLAY}`;
      ctx.fillText(game.title.charAt(0), x + 14, thumbY + 64);
    }
    ctx.font = `800 20px ${DISPLAY}`;
    const label = String(game.rank);
    ctx.fillStyle = tone;
    ctx.fillRect(x, thumbY + thumbH - 32, ctx.measureText(label).width + 16, 32);
    ctx.fillStyle = onTone('dark');
    ctx.fillText(label, x + 8, thumbY + thumbH - 9);
  });
  if (stats.highlights.length === 0) {
    ctx.fillStyle = theme.muted;
    ctx.font = `400 26px ${BODY}`;
    ctx.fillText(
      isEn
        ? 'Mark the games you beat and they show up here.'
        : isRu
          ? 'Отметьте пройденные игры — они появятся здесь.'
          : 'Marque os jogos que você zerou e eles aparecem aqui.',
      LEFT,
      490,
    );
  }

  // Assinatura
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.text;
  ctx.font = `800 28px ${DISPLAY}`;
  ctx.fillText('Must-Play Hub', W - LEFT, 540);
  ctx.fillStyle = theme.muted;
  ctx.font = `600 22px ${BODY}`;
  ctx.fillText('mustplay-hub.vercel.app', W - LEFT, 572);

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function downloadDataUrlPng(dataUrl: string): void {
  const link = document.createElement('a');
  link.download = `mustplay-hub-progresso-${new Date().toISOString().slice(0, 10)}.png`;
  link.href = dataUrl;
  link.click();
}
