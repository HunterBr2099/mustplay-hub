import type { IncomingMessage, ServerResponse } from 'node:http';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  sendJson(res, 200, {
    steam: Boolean(process.env.STEAM_API_KEY),
    retroachievements: Boolean(process.env.RA_API_KEY),
    xbox: Boolean(process.env.OPENXBL_API_KEY),
    psn: Boolean(process.env.PSN_NPSSO),
    recompachievements: true,
    gog: true,
  });
}
