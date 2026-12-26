import type { Language } from './i18n';

export interface ShareCardStats {
  playerName?: string;
  completedTotal: number;
  catalogTotal: number;
  completedTop100: number;
  playingCount: number;
  completedHours: number;
  topCompletedTitles: string[];
  lang: Language;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderProgressCardDataUrl(stats: ShareCardStats): string | null {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isEn = stats.lang === 'en';
  const locale = isEn ? 'en-US' : 'pt-BR';
  const pct100 = Math.min(100, Math.max(0, Math.round(stats.completedTop100)));
  const pctTotal = stats.catalogTotal > 0 ? Math.round((stats.completedTotal / stats.catalogTotal) * 100) : 0;

  // 1. Rich background + ambient radial glows
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#070b14');
  bgGrad.addColorStop(0.55, '#0f172a');
  bgGrad.addColorStop(1, '#111827');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(180, 110, 20, 180, 110, 420);
  glow1.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
  glow1.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(1040, 500, 20, 1040, 500, 460);
  glow2.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  glow2.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // 2. Main glass card container
  drawRoundedRect(ctx, 38, 38, W - 76, H - 76, 28);
  ctx.fillStyle = 'rgba(17, 24, 39, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top accent strip
  drawRoundedRect(ctx, 38, 38, W - 76, 8, 4);
  const accentGrad = ctx.createLinearGradient(38, 0, W - 38, 0);
  accentGrad.addColorStop(0, '#f59e0b');
  accentGrad.addColorStop(0.5, '#22c55e');
  accentGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = accentGrad;
  ctx.fill();

  // 3. Top badge
  const badgeText = isEn ? '🏆  MUST-PLAY HUB · GAMER CARD' : '🏆  MUST-PLAY HUB · CARTÃO GAMER';
  ctx.font = 'bold 17px system-ui, -apple-system, Segoe UI, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 36;
  drawRoundedRect(ctx, 80, 76, badgeW, 38, 19);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(badgeText, 98, 101);

  // 4. Headline + subtitle
  const cleanName = (stats.playerName || '').trim();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 48px system-ui, -apple-system, Segoe UI, sans-serif';
  const headline = cleanName
    ? isEn
      ? `${cleanName}'s Must-Play Journey`
      : `Jornada Must-Play de ${cleanName}`
    : isEn
      ? 'My Must-Play Journey'
      : 'Minha Jornada Must-Play';
  ctx.fillText(headline.length > 34 ? `${headline.slice(0, 32)}...` : headline, 80, 174);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(
    isEn
      ? `${stats.completedTop100} of Top 100 beaten · ${stats.completedTotal}/${stats.catalogTotal} full catalog (${pctTotal}%)`
      : `${stats.completedTop100} do Top 100 zerados · ${stats.completedTotal}/${stats.catalogTotal} no catálogo total (${pctTotal}%)`,
    80,
    212,
  );

  // 5. Circular Progress Ring (right side)
  const ringCx = 1015;
  const ringCy = 165;
  const ringR = 72;

  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 14;
  ctx.stroke();

  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (Math.PI * 2 * pct100) / 100;
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringR, startAngle, endAngle);
  const ringGrad = ctx.createLinearGradient(ringCx - ringR, ringCy - ringR, ringCx + ringR, ringCy + ringR);
  ringGrad.addColorStop(0, '#22c55e');
  ringGrad.addColorStop(1, '#38bdf8');
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 34px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(`${pct100}%`, ringCx, ringCy + 6);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 13px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('TOP 100', ringCx, ringCy + 28);
  ctx.textAlign = 'left';

  // 6. Four Metric Cards
  const metrics = [
    {
      label: isEn ? 'TOP 100 BEATEN' : 'TOP 100 ZERADOS',
      value: `${stats.completedTop100} / 100`,
      color: '#fbbf24',
      border: 'rgba(245, 158, 11, 0.35)',
    },
    {
      label: isEn ? 'FULL CATALOG' : 'CATÁLOGO TOTAL',
      value: `${stats.completedTotal} / ${stats.catalogTotal}`,
      color: '#4ade80',
      border: 'rgba(34, 197, 94, 0.35)',
    },
    {
      label: isEn ? 'HOURS PLAYED (HLTB)' : 'HORAS ZERADAS (HLTB)',
      value: `${Math.round(stats.completedHours).toLocaleString(locale)} h`,
      color: '#38bdf8',
      border: 'rgba(56, 189, 248, 0.35)',
    },
    {
      label: isEn ? 'PLAYING NOW' : 'JOGANDO AGORA',
      value: String(stats.playingCount),
      color: '#c084fc',
      border: 'rgba(192, 132, 252, 0.35)',
    },
  ];

  const rowX = 80;
  const rowW = W - 160;
  const gap = 18;
  const cardW = (rowW - gap * 3) / 4;
  metrics.forEach((m, i) => {
    const cx = rowX + i * (cardW + gap);
    const cy = 264;
    drawRoundedRect(ctx, cx, cy, cardW, 112, 16);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
    ctx.fill();
    ctx.strokeStyle = m.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(m.label, cx + 18, cy + 35);

    ctx.fillStyle = m.color;
    ctx.font = '800 32px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(m.value, cx + 18, cy + 84);
  });

  // 7. Highlighted Beaten Games as pills
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 14px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(isEn ? 'TOP BEATEN HIGHLIGHTS' : 'PRINCIPAIS ZERADOS NO TOP', 80, 420);

  const highlights = stats.topCompletedTitles.slice(0, 5);
  if (highlights.length > 0) {
    let px = 80;
    const py = 436;
    ctx.font = '600 17px system-ui, -apple-system, Segoe UI, sans-serif';
    for (const rawTitle of highlights) {
      const label = rawTitle.length > 26 ? `${rawTitle.slice(0, 24)}…` : rawTitle;
      const pw = ctx.measureText(label).width + 28;
      if (px + pw > W - 80) break;
      drawRoundedRect(ctx, px, py, pw, 38, 19);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(label, px + 14, py + 25);
      px += pw + 10;
    }
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 18px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(
      isEn ? 'Mark your beaten games to showcase your top highlights here!' : 'Marque seus jogos zerados para exibir seus destaques aqui!',
      80,
      462,
    );
  }

  // 8. Footer divider + brand URL
  ctx.beginPath();
  ctx.moveTo(80, 514);
  ctx.lineTo(W - 80, 514);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 22px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('mustplay-hub.vercel.app', 80, 554);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(new Date().toLocaleDateString(locale), W - 80, 554);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

export function downloadDataUrlPng(dataUrl: string): void {
  const link = document.createElement('a');
  link.download = `mustplay-hub-progresso-${new Date().toISOString().slice(0, 10)}.png`;
  link.href = dataUrl;
  link.click();
}
