import { normalizeTitle } from './matching';

export interface AwardNominee {
  gameTitle: string;
  display: string;
  catalogId?: string | null;
  coverUrl?: string | null;
  developer?: string | null;
  publisher?: string | null;
  officialPlatforms?: string | null;
  hasRecomp?: boolean;
}

export interface AwardItem {
  id: string;
  year: number;
  eventId: 'tga' | 'vga' | 'bafta' | 'dice' | 'gdc' | 'gja' | 'steam' | string;
  eventName: string;
  category: string;
  isGoty: boolean;
  gameTitle: string;
  catalogId: string | null;
  coverUrl: string | null;
  developer: string;
  publisher: string;
  officialPlatforms: string | null;
  hasRecomp: boolean;
  winner?: AwardNominee | null;
  nominees?: AwardNominee[];
}

export interface AwardsCatalog {
  meta: {
    updatedAt: string;
    totalAwards: number;
    totalNominees?: number;
    events: string[];
  };
  items: AwardItem[];
}

export type AwardsIndex = Map<string, AwardItem[]>;

const EVENT_SHORT_LABELS: Record<string, string> = {
  tga: 'TGA',
  vga: 'VGA',
  bafta: 'BAFTA',
  dice: 'D.I.C.E.',
  gdc: 'GDC',
  gja: 'Golden Joystick',
  steam: 'Steam Awards',
};

export function getAwardShortLabel(item: AwardItem): string {
  const shortEv = EVENT_SHORT_LABELS[item.eventId] || item.eventName;
  return item.isGoty ? `GOTY ${shortEv} ${item.year}` : `${shortEv} ${item.year} (${item.category})`;
}

let cachedWinsIndex: AwardsIndex = new Map();
let cachedNomsIndex: AwardsIndex = new Map();

function addToIndex(map: AwardsIndex, title: string, catalogId: string | null | undefined, item: AwardItem) {
  const keys = new Set<string>([normalizeTitle(title)]);
  if (catalogId) keys.add(`id:${catalogId}`);
  const stripped = normalizeTitle(title.replace(/\s*\(\d{4}\)/g, ''));
  if (stripped) keys.add(stripped);

  for (const key of keys) {
    if (!key) continue;
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
}

export function setGlobalAwardsIndex(items: AwardItem[]): AwardsIndex {
  const wins: AwardsIndex = new Map();
  const noms: AwardsIndex = new Map();
  for (const item of items) {
    if (item.winner?.gameTitle || item.gameTitle) {
      addToIndex(wins, item.winner?.gameTitle || item.gameTitle, item.winner?.catalogId ?? item.catalogId, item);
    }
    for (const nom of item.nominees ?? []) {
      if (nom?.gameTitle) {
        addToIndex(noms, nom.gameTitle, nom.catalogId, item);
      }
    }
  }
  cachedWinsIndex = wins;
  cachedNomsIndex = noms;
  return wins;
}

export function getAwardsForGame(title: string, catalogId?: string | null): AwardItem[] {
  if (cachedWinsIndex.size === 0) return [];
  if (catalogId) {
    const byId = cachedWinsIndex.get(`id:${catalogId}`);
    if (byId && byId.length > 0) return byId;
  }
  const byTitle = cachedWinsIndex.get(normalizeTitle(title));
  if (byTitle && byTitle.length > 0) return byTitle;
  const stripped = normalizeTitle(title.replace(/\s*\(\d{4}\)/g, ''));
  return cachedWinsIndex.get(stripped) ?? [];
}

export function getNominationsForGame(title: string, catalogId?: string | null): AwardItem[] {
  if (cachedNomsIndex.size === 0) return [];
  if (catalogId) {
    const byId = cachedNomsIndex.get(`id:${catalogId}`);
    if (byId && byId.length > 0) return byId;
  }
  const byTitle = cachedNomsIndex.get(normalizeTitle(title));
  if (byTitle && byTitle.length > 0) return byTitle;
  const stripped = normalizeTitle(title.replace(/\s*\(\d{4}\)/g, ''));
  return cachedNomsIndex.get(stripped) ?? [];
}
