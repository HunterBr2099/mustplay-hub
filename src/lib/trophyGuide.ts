import { getAchievementSupport, type AchievementSupportInfo } from './achievementsInfo';
import { normalizeTitle } from './matching';
import type { CatalogGame, GameEdition } from '../types/catalog';

export interface TrophyGuideLink {
  label: string;
  url: string;
}

export interface TrophyGuideData {
  hasCuratedMetrics: boolean;
  achievementSupport: AchievementSupportInfo;
  steamAppId?: string | null;
  difficulty: string | null;
  playthroughs: string | null;
  hours: string | null;
  missables: boolean | null;
  online: boolean | null;
  postLaunchAchvs: boolean | null;
  paidDlcRequired: boolean | null;
  difficultySpecific: boolean | null;
  unobtainables: boolean | null;
  condObtainables: boolean | null;
  broken: boolean | null;
  note?: string;
  links: TrophyGuideLink[];
}

interface CuratedRoadmap {
  /** Se definido, só aplica se o título/ano da edição bater com este padrão. */
  editionMatch?: RegExp;
  /** Se definido, NÃO aplica se o título/ano da edição bater com este padrão. */
  editionExclude?: RegExp;
  /** Se definido, exige este game.id exato (evita colisões como God of War 2005 vs 2018). */
  onlyGameId?: string;
  difficulty: string;
  playthroughs: string;
  hours?: string;
  missables: boolean;
  online: boolean;
  postLaunchAchvs?: boolean;
  paidDlcRequired?: boolean;
  difficultySpecific: boolean;
  unobtainables?: boolean;
  condObtainables?: boolean;
  broken?: boolean;
  psnpUrl?: string;
  powerpyxUrl?: string;
  steamAppId?: string;
  note?: string;
}

const CURATED_ROADMAPS: Record<string, CuratedRoadmap> = {
  'elden ring': {
    difficulty: '6/10',
    playthroughs: '1–3 (1 com backup de save)',
    hours: '80–100 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/14008-elden-ring-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/elden-ring-trophy-guide-roadmap/',
    steamAppId: '1245620',
  },
  'baldurs gate 3': {
    difficulty: '6/10',
    playthroughs: '2+',
    hours: '140–180 h',
    missables: true,
    online: false,
    postLaunchAchvs: true,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/17598-baldurs-gate-iii-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/baldurs-gate-3-trophy-guide-roadmap/',
    steamAppId: '1086940',
  },
  'god of war': {
    onlyGameId: 'god-of-war',
    difficulty: '4/10',
    playthroughs: '1',
    hours: '45–55 h',
    missables: false,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/7347-god-of-war-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/god-of-war-2018-trophy-guide-roadmap/',
    steamAppId: '1593500',
  },
  'god of war ragnarok': {
    difficulty: '4/10',
    playthroughs: '1',
    hours: '50–60 h',
    missables: false,
    online: false,
    postLaunchAchvs: true,
    paidDlcRequired: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/15509-god-of-war-ragnarok-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/god-of-war-ragnarok-trophy-guide-roadmap/',
    steamAppId: '2322010',
  },
  'witcher 3 wild hunt': {
    difficulty: '5/10',
    playthroughs: '1',
    hours: '120–160 h',
    missables: true,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/2842-the-witcher-3-wild-hunt-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/the-witcher-3-wild-hunt-trophy-guide-roadmap/',
    steamAppId: '292030',
  },
  'red dead redemption 2': {
    difficulty: '6/10',
    playthroughs: '1 + Online',
    hours: '180–250 h',
    missables: true,
    online: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/7962-red-dead-redemption-2-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/red-dead-redemption-2-trophy-guide-roadmap/',
    steamAppId: '1174180',
  },
  'sekiro shadows die twice': {
    difficulty: '7/10',
    playthroughs: '2–4',
    hours: '50–70 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/8525-sekiro-shadows-die-twice-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/sekiro-shadows-die-twice-trophy-guide-roadmap/',
    steamAppId: '814380',
  },
  'dark souls 3': {
    difficulty: '7/10',
    playthroughs: '3',
    hours: '80–100 h',
    missables: true,
    online: true,
    condObtainables: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/4281-dark-souls-iii-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/dark-souls-3-trophy-guide-roadmap/',
    steamAppId: '374320',
  },
  'cyberpunk 2077': {
    difficulty: '3/10',
    playthroughs: '1',
    hours: '70–95 h',
    missables: true,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/11418-cyberpunk-2077-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/cyberpunk-2077-trophy-guide-roadmap/',
    steamAppId: '1091500',
  },
  'hollow knight': {
    difficulty: '9/10',
    playthroughs: '1–2',
    hours: '65–100 h',
    missables: false,
    online: false,
    postLaunchAchvs: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/8080-hollow-knight-trophy-guide',
    steamAppId: '367520',
  },
  'persona 5': {
    editionMatch: /royal|2019|2020|2022/i,
    difficulty: '3/10',
    playthroughs: '1',
    hours: '100–130 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/9920-persona-5-royal-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/persona-5-royal-trophy-guide-roadmap/',
    steamAppId: '1687950',
  },
  'resident evil 2': {
    difficulty: '6/10',
    playthroughs: '4–6',
    hours: '30–40 h',
    missables: true,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/8293-resident-evil-2-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/resident-evil-2-remake-trophy-guide-roadmap/',
    steamAppId: '883710',
  },
  'resident evil 4': {
    editionMatch: /remake|2023/i,
    difficulty: '7/10',
    playthroughs: '4–6',
    hours: '50–65 h',
    missables: true,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/16426-resident-evil-4-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/resident-evil-4-remake-trophy-guide-roadmap/',
    steamAppId: '2050650',
  },
  'resident evil village': {
    difficulty: '6/10',
    playthroughs: '3–4',
    hours: '30–40 h',
    missables: true,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/12237-resident-evil-village-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/resident-evil-village-trophy-guide-roadmap/',
    steamAppId: '1196590',
  },
  'last of us': {
    editionMatch: /part i\b|remake|2022|2023/i,
    difficulty: '4/10',
    playthroughs: '1–2',
    hours: '20–30 h',
    missables: false,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/15177-the-last-of-us-part-i-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/the-last-of-us-part-1-remake-trophy-guide-roadmap/',
    steamAppId: '1888930',
  },
  'last of us part 2': {
    difficulty: '3/10',
    playthroughs: '1.5',
    hours: '30–40 h',
    missables: false,
    online: false,
    postLaunchAchvs: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/10411-the-last-of-us-part-ii-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/the-last-of-us-2-trophy-guide-roadmap/',
  },
  'uncharted 4 a thiefs end': {
    editionExclude: /legado|legacy of thieves|2022/i,
    difficulty: '5/10',
    playthroughs: '2 (Crushing + Speedrun)',
    hours: '30–40 h',
    missables: false,
    online: true,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/4401-uncharted-4-a-thiefs-end-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/guide/uncharted-4-a-thiefs-end/',
    steamAppId: '1659420',
  },
  'grand theft auto 5': {
    difficulty: '6/10',
    playthroughs: '1 + Online',
    hours: '150–200 h',
    missables: true,
    online: true,
    postLaunchAchvs: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/400-grand-theft-auto-v-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/gta-5-trophy-guide-roadmap/',
    steamAppId: '271590',
  },
  'devil may cry 5': {
    difficulty: '9/10',
    playthroughs: '6+ (Rank S em todas dificuldades)',
    hours: '75–100 h',
    missables: false,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/8989-devil-may-cry-5-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/devil-may-cry-5-trophy-guide-roadmap/',
    steamAppId: '601150',
  },
  'clair obscur expedition 33': {
    difficulty: '5/10',
    playthroughs: '1',
    hours: '55–70 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    powerpyxUrl: 'https://www.powerpyx.com/clair-obscur-expedition-33-trophy-guide-roadmap/',
    steamAppId: '1903340',
  },
  'silent hill 2': {
    editionMatch: /remake|2024/i,
    difficulty: '4/10',
    playthroughs: '2',
    hours: '25–35 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/20635-silent-hill-2-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/silent-hill-2-remake-trophy-guide-roadmap/',
    steamAppId: '2124490',
  },
  'alan wake 2': {
    difficulty: '3/10',
    playthroughs: '1',
    hours: '20–25 h',
    missables: true,
    online: false,
    postLaunchAchvs: true,
    paidDlcRequired: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/17938-alan-wake-ii-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/alan-wake-2-trophy-guide-roadmap/',
  },
  'batman arkham knight': {
    difficulty: '5/10',
    playthroughs: '2 (NG+)',
    hours: '55–75 h',
    missables: false,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/3023-batman-arkham-knight-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/guide/batman-arkham-knight.html',
    steamAppId: '208650',
  },
  'ghost of tsushima': {
    difficulty: '3/10',
    playthroughs: '1',
    hours: '50–60 h',
    missables: false,
    online: false,
    postLaunchAchvs: true,
    paidDlcRequired: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/10531-ghost-of-tsushima-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/ghost-of-tsushima-trophy-guide-roadmap/',
    steamAppId: '2215430',
  },
  'half life 2': {
    difficulty: '4/10',
    playthroughs: '1',
    hours: '25–35 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    steamAppId: '220',
  },
  'portal 2': {
    difficulty: '5/10',
    playthroughs: '1 + Co-op',
    hours: '20–30 h',
    missables: false,
    online: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/1222-portal-2-trophy-guide',
    steamAppId: '620',
  },
  'nier automata': {
    difficulty: '3/10',
    playthroughs: '1 (Finais A–E)',
    hours: '45–60 h',
    missables: false,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/5884-nier-automata-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/nier-automata-trophy-guide-roadmap/',
    steamAppId: '524220',
  },
  'metal gear solid 3 snake eater': {
    editionExclude: /delta|2025|3ds|2004/i,
    difficulty: '5/10',
    playthroughs: '1–2',
    hours: '20–30 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/5496-metal-gear-solid-3-snake-eater-trophy-guide',
    steamAppId: '2131650',
  },
  'astro bot': {
    difficulty: '4/10',
    playthroughs: '1',
    hours: '15–20 h',
    missables: false,
    online: false,
    postLaunchAchvs: true,
    paidDlcRequired: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/20437-astro-bot-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/astro-bot-trophy-guide-roadmap/',
  },
  'metaphor refantazio': {
    difficulty: '5/10',
    playthroughs: '2 (NG+ p/ chefe secreto)',
    hours: '90–120 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/20665-metaphor-refantazio-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/metaphor-refantazio-trophy-guide-roadmap/',
    steamAppId: '2679460',
  },
  'balatro': {
    difficulty: '8/10',
    playthroughs: 'Inúmeras runs',
    hours: '180–250 h',
    missables: false,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/18952-balatro-trophy-guide',
    steamAppId: '2379780',
  },
  'black myth wukong': {
    difficulty: '6/10',
    playthroughs: '2 (NG+)',
    hours: '60–80 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/20430-black-myth-wukong-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/black-myth-wukong-trophy-guide-roadmap/',
    steamAppId: '2358720',
  },
  'doom eternal': {
    difficulty: '5/10',
    playthroughs: '1 + Extra Life Mode',
    hours: '30–40 h',
    missables: false,
    online: true,
    paidDlcRequired: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/9912-doom-eternal-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/doom-eternal-trophy-guide-roadmap/',
    steamAppId: '782330',
  },
  'mass effect 2': {
    difficulty: '5/10',
    playthroughs: '1 (Insanity)',
    hours: '45–60 h',
    missables: true,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/12222-mass-effect-2-trophy-guide',
    steamAppId: '1328670',
  },
  'bioshock': {
    difficulty: '5/10',
    playthroughs: '1 (Survivor)',
    hours: '20–25 h',
    missables: true,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/69-bioshock-trophy-guide',
    steamAppId: '409710',
  },
  'bioshock infinite': {
    difficulty: '6/10',
    playthroughs: '2 (Modo 1999)',
    hours: '25–35 h',
    missables: false,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/339-bioshock-infinite-trophy-guide',
    steamAppId: '8870',
  },
  'elder scrolls 5 skyrim': {
    difficulty: '3/10',
    playthroughs: '1',
    hours: '100–150 h',
    missables: true,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/5439-the-elder-scrolls-v-skyrim-trophy-guide',
    steamAppId: '489830',
  },
  'grand theft auto v': {
    difficulty: '6/10',
    playthroughs: '1 + GTA Online (Nível 100)',
    hours: '150–250 h',
    missables: true,
    online: true,
    postLaunchAchvs: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/400-grand-theft-auto-v-trophy-guide',
    steamAppId: '271590',
  },
  'batman arkham asylum': {
    difficulty: '6/10',
    playthroughs: '1 (Hard + Desafios)',
    hours: '25–30 h',
    missables: true,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/757-batman-arkham-asylum-trophy-guide',
    steamAppId: '35140',
  },
  'batman arkham city': {
    difficulty: '7/10',
    playthroughs: '2 (NG+ + Campanhas Riddler)',
    hours: '50–65 h',
    missables: true,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/427-batman-arkham-city-trophy-guide',
    steamAppId: '200260',
  },
  'hades': {
    difficulty: '5/10',
    playthroughs: '60+ runs',
    hours: '70–90 h',
    missables: false,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/13057-hades-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/hades-trophy-guide-roadmap/',
    steamAppId: '1145360',
  },
  'celeste': {
    difficulty: '7/10 (2/10 com Modo Assist)',
    playthroughs: '1',
    hours: '25–40 h',
    missables: false,
    online: false,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/7367-celeste-trophy-guide',
    steamAppId: '504230',
  },
  'disco elysium': {
    difficulty: '3/10',
    playthroughs: '2 (Hardcore Mode)',
    hours: '50–65 h',
    missables: true,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/12298-disco-elysium-trophy-guide',
    steamAppId: '632470',
  },
  'final fantasy 7 remake': {
    editionMatch: /remake|intergrade|2020|2021/i,
    difficulty: '6/10',
    playthroughs: '2 (Hard Mode)',
    hours: '75–90 h',
    missables: false,
    online: false,
    paidDlcRequired: true,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/9997-final-fantasy-vii-remake-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/final-fantasy-7-vii-remake-trophy-guide-roadmap/',
    steamAppId: '1462040',
  },
  'final fantasy 7 rebirth': {
    difficulty: '8/10',
    playthroughs: '2 (Hard Mode + Simulador Chadley)',
    hours: '160–200 h',
    missables: false,
    online: false,
    difficultySpecific: true,
    psnpUrl: 'https://psnprofiles.com/guide/18935-final-fantasy-vii-rebirth-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/final-fantasy-7-vii-rebirth-trophy-guide-roadmap/',
    steamAppId: '2909400',
  },
  'it takes two': {
    difficulty: '3/10',
    playthroughs: '1 (Co-op obrigatório)',
    hours: '12–15 h',
    missables: false,
    online: true,
    difficultySpecific: false,
    psnpUrl: 'https://psnprofiles.com/guide/11966-it-takes-two-trophy-guide',
    powerpyxUrl: 'https://www.powerpyx.com/it-takes-two-trophy-guide-roadmap/',
    steamAppId: '1426210',
  },
  'split fiction': {
    difficulty: '3/10',
    playthroughs: '1 (Co-op obrigatório)',
    hours: '14–18 h',
    missables: false,
    online: true,
    difficultySpecific: false,
    powerpyxUrl: 'https://www.powerpyx.com/split-fiction-trophy-guide-roadmap/',
    steamAppId: '2001120',
  },
  'kingdom come deliverance 2': {
    difficulty: '5/10',
    playthroughs: '1–2',
    hours: '110–140 h',
    missables: true,
    online: false,
    difficultySpecific: false,
    powerpyxUrl: 'https://www.powerpyx.com/kingdom-come-deliverance-2-trophy-guide-roadmap/',
    steamAppId: '1771300',
  },
};

function extractSteamAppId(game: CatalogGame, edition?: GameEdition): string | null {
  const urls = [
    edition?.sourceUrl || '',
    ...game.officialLinks.map((l) => l.url),
  ];
  for (const u of urls) {
    const m = u.match(/steampowered\.com\/app\/(\d+)/i);
    if (m?.[1]) return m[1];
  }
  return null;
}

const VERSION_ROADMAPS: Record<string, CuratedRoadmap[]> = {
  'last of us': [
    {
      editionMatch: /part i\b|remake|2022|2023/i,
      difficulty: '4/10',
      playthroughs: '1–2',
      hours: '20–30 h',
      missables: false,
      online: false,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/15177-the-last-of-us-part-i-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/the-last-of-us-part-1-ps5-trophy-guide-roadmap/',
      steamAppId: '1888930',
    },
    {
      editionMatch: /remastered|ps4|playstation 4|2014/i,
      difficulty: '5/10',
      playthroughs: '2–3 (Survivor + Online Factions)',
      hours: '40–55 h',
      missables: false,
      online: true,
      paidDlcRequired: false,
      postLaunchAchvs: true,
      difficultySpecific: true,
      psnpUrl: 'https://psnprofiles.com/guide/6004-the-last-of-us-remastered-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/guide/the-last-of-us-remastered.html',
    },
    {
      editionMatch: /ps3|playstation 3|2013/i,
      difficulty: '6/10',
      playthroughs: '2–3 (Survivor + Online)',
      hours: '45–60 h',
      missables: false,
      online: true,
      paidDlcRequired: true,
      difficultySpecific: true,
      unobtainables: true,
      psnpUrl: 'https://psnprofiles.com/guide/348-the-last-of-us-trophy-guide',
      note: 'Servidores multiplayer do PS3 encerrados em 2019 (platina indisponível no PS3).',
    },
  ],
  'resident evil 4': [
    {
      editionMatch: /remake|2023/i,
      difficulty: '7/10',
      playthroughs: '4–6',
      hours: '50–65 h',
      missables: true,
      online: false,
      paidDlcRequired: true,
      difficultySpecific: true,
      psnpUrl: 'https://psnprofiles.com/guide/16426-resident-evil-4-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/resident-evil-4-remake-trophy-guide-roadmap/',
      steamAppId: '2050650',
    },
    {
      editionExclude: /remake|2023/i,
      difficulty: '5/10',
      playthroughs: '2 (Normal + Profissional)',
      hours: '20–25 h',
      missables: false,
      online: false,
      paidDlcRequired: false,
      difficultySpecific: true,
      psnpUrl: 'https://psnprofiles.com/guide/534-resident-evil-4-trophy-guide',
      steamAppId: '254700',
      note: 'A versão clássica (PS3/PS4/PC 2014) tem 12 troféus/conquistas (sem troféu de Platina).',
    },
  ],
  'demons souls': [
    {
      editionMatch: /ps5|playstation 5|remake|2020/i,
      difficulty: '6/10',
      playthroughs: '2–3 (NG+)',
      hours: '30–45 h',
      missables: true,
      online: true,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/11225-demons-souls-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/demons-souls-ps5-remake-trophy-guide-roadmap/',
    },
    {
      editionMatch: /ps3|playstation 3|2009/i,
      difficulty: '7/10',
      playthroughs: '3–4',
      hours: '50–70 h',
      missables: true,
      online: false,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/989-demons-souls-trophy-guide',
    },
  ],
  'persona 5': [
    {
      editionMatch: /royal|2019|2020|2022/i,
      difficulty: '3/10',
      playthroughs: '1',
      hours: '100–120 h',
      missables: true,
      online: false,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/9920-persona-5-royal-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/persona-5-royal-trophy-guide-roadmap/',
      steamAppId: '1687950',
    },
    {
      editionExclude: /royal/i,
      difficulty: '4/10',
      playthroughs: '2 (NG+)',
      hours: '130–160 h',
      missables: true,
      online: false,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/5919-persona-5-trophy-guide',
    },
  ],
  'uncharted 4 a thiefs end': [
    {
      editionMatch: /legado|legacy of thieves|2022/i,
      difficulty: '5/10',
      playthroughs: '2 (Crushing + Speedrun)',
      hours: '30–40 h',
      missables: false,
      online: false,
      difficultySpecific: true,
      psnpUrl: 'https://psnprofiles.com/guide/13663-uncharted-legacy-of-thieves-collection-trophy-guide',
      steamAppId: '1659420',
      note: 'Troféus multiplayer foram removidos na Coleção Legado dos Ladrões.',
    },
    {
      editionExclude: /legado|legacy of thieves|2022/i,
      difficulty: '5/10',
      playthroughs: '2 (Crushing + Speedrun + Online)',
      hours: '35–45 h',
      missables: false,
      online: true,
      difficultySpecific: true,
      psnpUrl: 'https://psnprofiles.com/guide/4401-uncharted-4-a-thiefs-end-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/guide/uncharted-4-a-thiefs-end/',
    },
  ],
  'last of us part 2': [
    {
      editionMatch: /remastered|ps5|2024|2025/i,
      difficulty: '4/10',
      playthroughs: '1.5 + Modo No Return',
      hours: '40–55 h',
      missables: false,
      online: false,
      postLaunchAchvs: true,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/18480-the-last-of-us-part-ii-remastered-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/the-last-of-us-2-remastered-trophy-guide-roadmap/',
      steamAppId: '2531310',
    },
    {
      editionExclude: /remastered|ps5|2024|2025/i,
      difficulty: '3/10',
      playthroughs: '1.5',
      hours: '35–45 h',
      missables: false,
      online: false,
      postLaunchAchvs: true,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/10411-the-last-of-us-part-ii-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/the-last-of-us-2-trophy-guide-roadmap/',
    },
  ],
  'god of war': [
    {
      onlyGameId: 'god-of-war',
      difficulty: '4/10',
      playthroughs: '1',
      hours: '45–55 h',
      missables: false,
      online: false,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/7347-god-of-war-trophy-guide',
      powerpyxUrl: 'https://www.powerpyx.com/god-of-war-2018-trophy-guide-roadmap/',
      steamAppId: '1593500',
    },
    {
      onlyGameId: 'god-of-war-2005',
      editionMatch: /collection|ps3|vita|2009/i,
      difficulty: '5/10',
      playthroughs: '2 (Speedrun < 5h)',
      hours: '15–20 h',
      missables: true,
      online: false,
      difficultySpecific: false,
      psnpUrl: 'https://psnprofiles.com/guide/208-god-of-war-trophy-guide',
    },
  ],
};

export function getTrophyGuideData(game: CatalogGame, edition?: GameEdition): TrophyGuideData {
  const norm = normalizeTitle(game.title);
  const edText = `${edition?.title || game.title} ${edition?.type || ''} ${edition?.year ?? game.year ?? ''}`;
  const matchesRule = (r: CuratedRoadmap) =>
    (!r.onlyGameId || r.onlyGameId === game.id) &&
    (!r.editionMatch || r.editionMatch.test(edText)) &&
    (!r.editionExclude || !r.editionExclude.test(edText));

  const versionList = VERSION_ROADMAPS[norm];
  const curatedFromVersions = versionList ? versionList.find(matchesRule) : undefined;
  const rawCurated = CURATED_ROADMAPS[norm];
  const curated = curatedFromVersions ?? (rawCurated && matchesRule(rawCurated) ? rawCurated : undefined);
  const cleanQ = (edition?.title || game.title).replace(/\([^)]*\)/g, '').trim();
  const q = encodeURIComponent(cleanQ);
  const steamAppId = curated?.steamAppId || extractSteamAppId(game, edition);
  const platLower = (game.officialPlatforms || '').toLowerCase();

  const links: TrophyGuideLink[] = [];

  links.push({
    label: 'PSNProfiles Guide',
    url: curated?.psnpUrl || `https://psnprofiles.com/search/guides?q=${q}`,
  });
  links.push({
    label: 'PowerPyx Guide',
    url: curated?.powerpyxUrl || `https://www.powerpyx.com/?s=${q}`,
  });
  links.push({
    label: 'SteamHunters',
    url: steamAppId
      ? `https://steamhunters.com/apps/${steamAppId}/achievements`
      : `https://steamhunters.com/games?q=${q}`,
  });
  links.push({
    label: 'TrueAchievements',
    url: `https://www.trueachievements.com/searchresults.aspx?search=${q}`,
  });

  if (/\b(nes|snes|n64|nintendo 64|ps1|playstation 1|ps2|playstation 2|gamecube|psp|gba|ds|dreamcast|saturn|mega drive|genesis)\b/i.test(platLower)) {
    links.push({
      label: 'RetroAchievements',
      url: `https://retroachievements.org/searchresults.php?s=${q}`,
    });
  }

  const hltbComp = edition?.hltb?.completionist;
  const fallbackHours =
    hltbComp && hltbComp !== '--' && hltbComp.toLowerCase() !== 'sem dado' && hltbComp !== 'N/A'
      ? hltbComp
      : null;

  const achievementSupport = getAchievementSupport({
    officialPlatforms: edition ? `${edition.title} ${edition.howToPlay}` : game.officialPlatforms,
    year: edition?.year ?? game.year,
    hasRecomp: game.hasRecomp,
  });

  if (game.hasRecomp) {
    links.push({
      label: 'RecompAchievements',
      url: `https://recompachievements.org/games`,
    });
  }

  if (!curated) {
    return {
      hasCuratedMetrics: false,
      achievementSupport,
      steamAppId,
      difficulty: null,
      playthroughs: null,
      hours: fallbackHours,
      missables: null,
      online: null,
      postLaunchAchvs: null,
      paidDlcRequired: null,
      difficultySpecific: null,
      unobtainables: null,
      condObtainables: null,
      broken: null,
      links,
    };
  }

  return {
    hasCuratedMetrics: true,
    achievementSupport,
    steamAppId,
    difficulty: curated.difficulty,
    playthroughs: curated.playthroughs,
    hours: curated.hours || fallbackHours,
    missables: curated.missables,
    online: curated.online,
    postLaunchAchvs: curated.postLaunchAchvs ?? false,
    paidDlcRequired: curated.paidDlcRequired ?? false,
    difficultySpecific: curated.difficultySpecific,
    unobtainables: curated.unobtainables ?? false,
    condObtainables: curated.condObtainables ?? false,
    broken: curated.broken ?? false,
    note: curated.note,
    links,
  };
}
