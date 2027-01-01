import { normalizeTitle } from './matching';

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
}

export interface AwardsCatalog {
  meta: {
    updatedAt: string;
    totalAwards: number;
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

let cachedIndex: AwardsIndex = new Map();

export function setGlobalAwardsIndex(items: AwardItem[]): AwardsIndex {
  const map: AwardsIndex = new Map();
  for (const item of items) {
    const keys = new Set<string>([normalizeTitle(item.gameTitle)]);
    if (item.catalogId) keys.add(`id:${item.catalogId}`);
    // Handle "God of War (2018)" -> "god of war"
    const stripped = normalizeTitle(item.gameTitle.replace(/\s*\(\d{4}\)/g, ''));
    if (stripped) keys.add(stripped);

    for (const key of keys) {
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
  }
  cachedIndex = map;
  return map;
}

export function getAwardsForGame(title: string, catalogId?: string | null): AwardItem[] {
  if (cachedIndex.size === 0) return [];
  if (catalogId) {
    const byId = cachedIndex.get(`id:${catalogId}`);
    if (byId && byId.length > 0) return byId;
  }
  const byTitle = cachedIndex.get(normalizeTitle(title));
  if (byTitle && byTitle.length > 0) return byTitle;
  const stripped = normalizeTitle(title.replace(/\s*\(\d{4}\)/g, ''));
  return cachedIndex.get(stripped) ?? [];
}
