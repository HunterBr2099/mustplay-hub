import type { Language } from './i18n';

export interface ShareCardStats {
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

export function downloadProgressCardPng(stats: ShareCardStats): void {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isEn = stats.lang === 'en';
  const locale = isEn ? 'en-US' : 'pt-BR';

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#090d16');
  grad.addColorStop(1, '#141e33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Main card container
  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 28);
  ctx.fillStyle = '#111827';
  ctx.fill();
  ctx.strokeStyle = '#2d3b52';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top gold pill
  drawRoundedRect(ctx, 84, 80, 290, 42, 21);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(isEn ? 'MUST-PLAY HUB · MY PROGRESS' : 'MUST-PLAY HUB · MEU PROGRESSO', 102, 107);

  // Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 52px system-ui, -apple-system, Segoe UI, sans-serif';
  const pct100 = Math.min(100, Math.round(stats.completedTop100));
  ctx.fillText(
    isEn ? `${stats.completedTop100}/100 Top Must-Play Beaten` : `${stats.completedTop100}/100 do Top Must-Play Zerados`,
    84,
    185,
  );

  // Progress bar
  const barX = 84;
  const barY = 212;
  const barW = W - 168;
  const barH = 18;
  drawRoundedRect(ctx, barX, barY, barW, barH, 9);
  ctx.fillStyle = '#1e293b';
  ctx.fill();

  const fillW = Math.max(18, Math.round((barW * pct100) / 100));
  drawRoundedRect(ctx, barX, barY, fillW, barH, 9);
  const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  barGrad.addColorStop(0, '#22c55e');
  barGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = barGrad;
  ctx.fill();

  // 4 metric cards
  const metrics = [
    {
      label: isEn ? 'TOTAL COMPLETED' : 'TOTAL ZERADOS',
      value: `${stats.completedTotal} / ${stats.catalogTotal}`,
      color: '#4ade80',
    },
    {
      label: isEn ? 'TOP 100 PROGRESS' : 'PROGRESSO TOP 100',
      value: `${pct100}%`,
      color: '#fbbf24',
    },
    {
      label: isEn ? 'HOURS PLAYED (HLTB)' : 'HORAS ZERADAS (HLTB)',
      value: `${Math.round(stats.completedHours).toLocaleString(locale)} h`,
      color: '#38bdf8',
    },
    {
      label: isEn ? 'PLAYING NOW' : 'JOGANDO AGORA',
      value: String(stats.playingCount),
      color: '#c084fc',
    },
  ];

  const cardGap = 18;
  const cardW = (barW - cardGap * 3) / 4;
  metrics.forEach((m, i) => {
    const cx = barX + i * (cardW + cardGap);
    const cy = 258;
    drawRoundedRect(ctx, cx, cy, cardW, 114, 16);
    ctx.fillStyle = '#182235';
    ctx.fill();
    ctx.strokeStyle = '#2a3850';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(m.label, cx + 18, cy + 36);

    ctx.fillStyle = m.color;
    ctx.font = 'bold 34px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(m.value, cx + 18, cy + 84);
  });

  // Highlighted beaten games
  if (stats.topCompletedTitles.length > 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(isEn ? 'HIGHLIGHTS BEATEN:' : 'DESTAQUES ZERADOS:', 84, 422);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px system-ui, -apple-system, Segoe UI, sans-serif';
    const line = stats.topCompletedTitles.slice(0, 4).join('  ·  ');
    ctx.fillText(line.length > 88 ? `${line.slice(0, 85)}...` : line, 84, 458);
  }

  // Footer
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 22px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('mustplay-hub.vercel.app', 84, 540);

  ctx.fillStyle = '#64748b';
  ctx.font = '18px system-ui, -apple-system, Segoe UI, sans-serif';
  const dateStr = new Date().toLocaleDateString(locale);
  ctx.fillText(dateStr, W - 210, 540);

  const link = document.createElement('a');
  link.download = `mustplay-hub-progresso-${new Date().toISOString().slice(0, 10)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
