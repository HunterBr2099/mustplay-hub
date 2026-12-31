/**
 * Detecta jogos individuais zerados dentro de launchers/coletâneas unificadas
 * (ex.: Call of Duty HQ, Halo: The Master Chief Collection, Mass Effect Legendary Edition,
 * Uncharted: Legacy of Thieves Collection) analisando as conquistas desbloqueadas na Steam ou Xbox.
 */

export interface UnlockedAchievement {
  apiName?: string;
  name?: string;
  description?: string;
}

interface SubGameRule {
  title: string;
  /** Se qualquer uma dessas conquistas de finalização estiver desbloqueada, já conta como zerado. */
  completionPatterns: RegExp[];
  /** Ou se pelo menos `minMatches` conquistas da campanha desse subjogo estiverem desbloqueadas. */
  campaignPatterns: RegExp[];
  minMatches: number;
}

const COD_HQ_RULES: SubGameRule[] = [
  {
    title: 'Call of Duty: Black Ops 6',
    completionPatterns: [
      /\bcase closed\b/i,
      /\bcheckmate\b/i,
      /\bblack ops 6\b.*\b(campaign|campanha|complete|conclua|zere)\b/i,
      /\b(complete|conclua)\b.*\bblack ops 6\b/i,
      /\bbo6\b.*\bcampaign\b/i,
    ],
    campaignPatterns: [
      /\bblack ops 6\b/i,
      /\bbo6\b/i,
      /\bthe cradle\b/i,
      /\bmost wanted\b/i,
      /\bhunting season\b/i,
      /\bblood feud\b/i,
      /\bhigh rollers\b/i,
      /\bground control\b/i,
      /\bunder the radar\b/i,
      /\bseparation anxiety\b/i,
      /\bthe rook\b/i,
      /\bdestabilized\b/i,
      /\bparty'?s over\b/i,
      /\bpuzzle\b.*\bsafehouse\b/i,
    ],
    minMatches: 3,
  },
  {
    title: 'Call of Duty: Modern Warfare II (2022)',
    completionPatterns: [
      /\bcutting heads off snakes\b/i,
      /\btime for pints\b/i,
      /\bmwi{2}\b.*\b(campaign|campanha|complete)\b/i,
    ],
    campaignPatterns: [
      /\bmwi{2}\b/i,
      /\bmodern warfare ii\b/i,
      /\bghost team\b/i,
      /\bprison break\b/i,
      /\bbackpack guy\b/i,
      /\bdark water\b/i,
      /\bkill or capture\b/i,
      /\bviolence and timing\b/i,
      /\bel sin nombre\b/i,
    ],
    minMatches: 3,
  },
  {
    title: 'Call of Duty: Modern Warfare III (2023)',
    completionPatterns: [
      /\bno such thing as too many\b/i,
      /\btrojan horse\b/i,
      /\bmwi{3}\b.*\b(campaign|campanha|complete)\b/i,
    ],
    campaignPatterns: [
      /\bmwi{3}\b/i,
      /\bmodern warfare iii\b/i,
      /\boperation 627\b/i,
      /\bprecious cargo\b/i,
      /\bdeep cover\b/i,
      /\bflashpoint\b/i,
      /\bgora dam\b/i,
      /\boligarch\b/i,
      /\bhighrise\b/i,
    ],
    minMatches: 3,
  },
];

const HALO_MCC_RULES: SubGameRule[] = [
  {
    title: 'Halo: Combat Evolved',
    completionPatterns: [/\bhalo:\s*ce\b.*\b(campaign|complete|conclua)\b/i, /\bthe maw\b/i, /\bbirth of a spartan\b/i],
    campaignPatterns: [/\bhalo:\s*ce\b/i, /\bpillar of autumn\b/i, /\bsilent cartographer\b/i, /\bassault on the control room\b/i, /\b343 guilty spark\b/i, /\bthe library\b/i],
    minMatches: 3,
  },
  {
    title: 'Halo 2',
    completionPatterns: [/\bhalo 2\b.*\b(campaign|complete|conclua)\b/i, /\bthe great journey\b/i, /\bwarrior\b.*\bhalo 2\b/i],
    campaignPatterns: [/\bhalo 2\b/i, /\bcairo station\b/i, /\boutskirts\b/i, /\bmetropolis\b/i, /\bdelta halo\b/i, /\bgravemind\b/i, /\bhigh charity\b/i],
    minMatches: 3,
  },
  {
    title: 'Halo 3',
    completionPatterns: [/\bhalo 3\b(?!.*odst).*\b(campaign|complete|conclua)\b/i, /\bfinish the fight\b/i],
    campaignPatterns: [/\bhalo 3\b(?!.*odst)/i, /\bsierra 117\b/i, /\bcrow'?s nest\b/i, /\btsavo highway\b/i, /\bthe ark\b/i, /\bthe covenant\b/i],
    minMatches: 3,
  },
  {
    title: 'Halo 3: ODST',
    completionPatterns: [/\bhalo 3:\s*odst\b.*\b(campaign|complete|conclua)\b/i, /\bcoastal highway\b/i],
    campaignPatterns: [/\bhalo 3:\s*odst\b/i, /\btayari plaza\b/i, /\buplift reserve\b/i, /\bkizingo boulevard\b/i, /\boni alpha site\b/i, /\bdata hive\b/i],
    minMatches: 3,
  },
  {
    title: 'Halo: Reach',
    completionPatterns: [/\bhalo:\s*reach\b.*\b(campaign|complete|conclua)\b/i, /\bthe pillar of autumn\b.*\breach\b/i, /\bmonument to all your sins\b/i],
    campaignPatterns: [/\bhalo:\s*reach\b/i, /\bwinter contingency\b/i, /\boni:\s*sword base\b/i, /\bnightfall\b/i, /\btip of the spear\b/i, /\blong night of solace\b/i, /\bnew alexandria\b/i],
    minMatches: 3,
  },
  {
    title: 'Halo 4',
    completionPatterns: [/\bhalo 4\b.*\b(campaign|complete|conclua)\b/i, /\bmidnight\b.*\bhalo 4\b/i, /\bwake up, john\b/i],
    campaignPatterns: [/\bhalo 4\b/i, /\brequiem\b/i, /\bforerunner\b/i, /\binfinity\b/i, /\breclaimer\b/i, /\bshutdown\b/i, /\bcomposer\b/i],
    minMatches: 3,
  },
];

const MASS_EFFECT_LE_RULES: SubGameRule[] = [
  {
    title: 'Mass Effect',
    completionPatterns: [/\bme1\b.*\bmedal of honor\b/i, /\bcomplete mass effect 1\b/i],
    campaignPatterns: [/\bme1:/i],
    minMatches: 5,
  },
  {
    title: 'Mass Effect 2',
    completionPatterns: [/\bme2\b.*\bmission accomplished\b/i, /\bcomplete mass effect 2\b/i],
    campaignPatterns: [/\bme2:/i],
    minMatches: 5,
  },
  {
    title: 'Mass Effect 3',
    completionPatterns: [/\bme3\b.*\blegend\b/i, /\bcomplete mass effect 3\b/i],
    campaignPatterns: [/\bme3:/i],
    minMatches: 5,
  },
];

const UNCHARTED_LOT_RULES: SubGameRule[] = [
  {
    title: "Uncharted 4: A Thief's End",
    completionPatterns: [/\bcharted!\b/i, /\ba thief'?s end\b/i],
    campaignPatterns: [/\bcharted\b/i, /\bmarco polo returns\b/i, /\bstage fright\b/i],
    minMatches: 2,
  },
  {
    title: 'Uncharted: The Lost Legacy',
    completionPatterns: [/\blegacy found\b/i, /\bprogress demands sacrifice\b/i],
    campaignPatterns: [/\blost legacy\b/i, /\bhoysala\b/i, /\bwestern ghats\b/i],
    minMatches: 2,
  },
];

const RE_VILLAGE_DLC_RULES: SubGameRule[] = [
  {
    title: 'Resident Evil Village: Shadows of Rose',
    completionPatterns: [
      /\bshadows of rose\b/i,
      /\bteenage angst\b/i,
      /\bthe whole story\b/i,
      /\bcomplete.*shadows of rose\b/i,
      /\bconclua.*sombras de rose\b/i,
    ],
    campaignPatterns: [
      /\bshadows of rose\b/i,
      /\bsombras de rose\b/i,
      /\bmutamycete\b/i,
      /\beveline\b/i,
      /\bpower of the megamycete\b/i,
    ],
    minMatches: 2,
  },
];

const RE5_DLC_RULES: SubGameRule[] = [
  {
    title: 'Resident Evil 5: Lost in Nightmares',
    completionPatterns: [
      /\bmust'?ve got lost\b/i,
      /\bit'?s just a flesh wound\b/i,
      /\blost in nightmares\b/i,
      /\bperdido em pesadelos\b/i,
    ],
    campaignPatterns: [/\bkung fu fighting\b/i, /\bwish upon a star\b/i, /\blost in nightmares\b/i],
    minMatches: 2,
  },
];

const ARKHAM_KNIGHT_DLC_RULES: SubGameRule[] = [
  {
    title: 'DLC Batgirl: A Matter of Family',
    completionPatterns: [
      /\ba blade of memory\b/i,
      /\ba heart broken in two\b/i,
      /\ba matter of family\b/i,
      /\bquest[aã]o de fam[ií]lia\b/i,
    ],
    campaignPatterns: [/\ball snug in their beds\b/i, /\bweird war tales\b/i, /\bambush\b/i, /\bseagate\b/i],
    minMatches: 2,
  },
];

const FFXV_DLC_RULES: SubGameRule[] = [
  {
    title: 'Episode Ardyn Prologue + DLC Episode Ardyn',
    completionPatterns: [
      /\breturn of the founder king\b/i,
      /\bepisode ardyn\b/i,
      /\bdarkness over insomnia\b/i,
    ],
    campaignPatterns: [/\bfounder king\b/i, /\bardyn\b/i, /\bdaem?onification\b/i],
    minMatches: 2,
  },
];

const WITCHER3_DLC_RULES: SubGameRule[] = [
  {
    title: 'The Witcher 3: Wild Hunt - Hearts of Stone',
    completionPatterns: [/\bpacta sunt servanda\b/i, /\bwhen it'?s many against one\b/i, /\bhearts of stone\b/i],
    campaignPatterns: [/\bolgierd\b/i, /\bgaunter o'?dimm\b/i, /\btoad prince\b/i, /\bvon everec\b/i, /\brunewright\b/i],
    minMatches: 2,
  },
  {
    title: 'The Witcher 3: Wild Hunt - Blood and Wine',
    completionPatterns: [/\bthe witcher'?s gone south\b/i, /\blast action hero\b/i, /\bkling of the clink\b/i, /\bblood and wine\b/i],
    campaignPatterns: [/\btoussaint\b/i, /\bdettl?aff\b/i, /\bcorvo bianco\b/i, /\bregis\b/i, /\bknights of the five virtues\b/i],
    minMatches: 2,
  },
];

const CYBERPUNK_DLC_RULES: SubGameRule[] = [
  {
    title: 'Cyberpunk 2077: Phantom Liberty',
    completionPatterns: [
      /\bking of wands\b/i,
      /\bking of swords\b/i,
      /\bking of cups\b/i,
      /\bking of pentacles\b/i,
      /\bthe tower\b/i,
      /\bphantom liberty\b/i,
    ],
    campaignPatterns: [/\bdogtown\b/i, /\bsongbird\b/i, /\bsolomon reed\b/i, /\bhansen\b/i, /\ball the president'?s men\b/i],
    minMatches: 2,
  },
];

const RE4_DLC_RULES: SubGameRule[] = [
  {
    title: 'Resident Evil 4: Separate Ways',
    completionPatterns: [/\bseparate ways\b/i, /\bmission accomplished\b/i, /\bcaminhos distintos\b/i, /\bcapable agent\b/i],
    campaignPatterns: [/\bseparate ways\b/i, /\bpesanta\b/i, /\bblack robe\b/i, /\bada\b.*\bsaddler\b/i],
    minMatches: 2,
  },
];

const RE7_DLC_RULES: SubGameRule[] = [
  {
    title: 'Resident Evil 7: Not a Hero',
    completionPatterns: [/\bmission accomplished\b/i, /\bnot a hero\b/i, /\bher[oó]i por acaso\b/i],
    campaignPatterns: [/\bnot a hero\b/i, /\bchris redfield\b/i, /\blucas baker\b/i],
    minMatches: 2,
  },
  {
    title: 'Resident Evil 7: End of Zoe',
    completionPatterns: [/\bpromise kept\b/i, /\bend of zoe\b/i, /\bfim da zoe\b/i],
    campaignPatterns: [/\bend of zoe\b/i, /\bjoe baker\b/i, /\bswamp man\b/i],
    minMatches: 2,
  },
];

const CONTROL_DLC_RULES: SubGameRule[] = [
  {
    title: 'Control: The Foundation',
    completionPatterns: [/\bthe foundation\b/i, /\bsubterranean research\b/i, /\bformer\b.*\bfoundation\b/i],
    campaignPatterns: [/\bastral collision\b/i, /\bmarshall\b/i, /\bshape\b.*\bfracture\b/i],
    minMatches: 2,
  },
  {
    title: 'Control: AWE',
    completionPatterns: [/\bin-depth investigations\b/i, /\bhartman\b/i, /\bthird thing\b/i],
    campaignPatterns: [/\binvestigations sector\b/i, /\bshum\b/i, /\bairborne ranger\b/i],
    minMatches: 2,
  },
];

const ALAN_WAKE_2_DLC_RULES: SubGameRule[] = [
  {
    title: 'Alan Wake 2: Night Springs',
    completionPatterns: [/\bnight springs\b/i, /\bnumber one fan\b/i, /\bnorth star\b/i, /\btime breaker\b/i],
    campaignPatterns: [/\bnight springs\b/i, /\brose marigold\b/i, /\bjesse faden\b/i, /\bshawn ashmore\b/i],
    minMatches: 2,
  },
  {
    title: 'Alan Wake 2: The Lake House',
    completionPatterns: [/\bthe lake house\b/i, /\bkiran estevez\b/i, /\bmarmont\b/i],
    campaignPatterns: [/\blake house\b/i, /\bpainted\b/i, /\bsublevel\b/i],
    minMatches: 2,
  },
];

const BIOSHOCK_INFINITE_DLC_RULES: SubGameRule[] = [
  {
    title: 'BioShock Infinite: Burial at Sea',
    completionPatterns: [/\bburial at sea\b/i, /\bdown in the briney\b/i, /\bgoing places\b/i, /\bpaid in full\b/i],
    campaignPatterns: [/\bburial at sea\b/i, /\bsally\b/i, /\batlas\b/i, /\bfontaine'?s department store\b/i],
    minMatches: 2,
  },
];

const DOOM_ETERNAL_DLC_RULES: SubGameRule[] = [
  {
    title: 'DOOM Eternal: The Ancient Gods',
    completionPatterns: [/\bthe ancient gods\b/i, /\bdark lord\b/i, /\bimmora\b/i, /\bthe holt\b/i],
    campaignPatterns: [/\buac atlantica\b/i, /\bblood swamps\b/i, /\bworld spear\b/i, /\breclaimed earth\b/i],
    minMatches: 2,
  },
];

function evaluateRules(achievements: UnlockedAchievement[], rules: SubGameRule[]): string[] {
  const texts = achievements.map((a) => `${a.apiName ?? ''} ${a.name ?? ''} ${a.description ?? ''}`);
  const detected: string[] = [];

  for (const rule of rules) {
    const hasCompletion = texts.some((txt) => rule.completionPatterns.some((re) => re.test(txt)));
    if (hasCompletion) {
      detected.push(rule.title);
      continue;
    }
    let count = 0;
    for (const txt of texts) {
      if (rule.campaignPatterns.some((re) => re.test(txt))) {
        count++;
        if (count >= rule.minMatches) {
          detected.push(rule.title);
          break;
        }
      }
    }
  }

  return detected;
}

export function detectHubGamesFromAchievements(
  hubTitle: string,
  achievements: UnlockedAchievement[],
): string[] {
  if (!achievements.length) return [];
  const low = hubTitle.toLowerCase();

  if (/^call of duty[®™]?$/i.test(hubTitle.trim()) || low.includes('call of duty hq')) {
    return evaluateRules(achievements, COD_HQ_RULES);
  }
  if (low.includes('master chief collection')) {
    return evaluateRules(achievements, HALO_MCC_RULES);
  }
  if (low.includes('mass effect') && low.includes('legendary edition')) {
    return evaluateRules(achievements, MASS_EFFECT_LE_RULES);
  }
  if (low.includes('uncharted') && (low.includes('legacy of thieves') || low.includes('legado dos ladr'))) {
    return evaluateRules(achievements, UNCHARTED_LOT_RULES);
  }
  if (low.includes('resident evil village') || low.includes('biohazard village')) {
    return evaluateRules(achievements, RE_VILLAGE_DLC_RULES);
  }
  if (/resident evil 5\b|biohazard 5\b/i.test(low)) {
    return evaluateRules(achievements, RE5_DLC_RULES);
  }
  if (low.includes('arkham knight')) {
    return evaluateRules(achievements, ARKHAM_KNIGHT_DLC_RULES);
  }
  if (low.includes('final fantasy xv')) {
    return evaluateRules(achievements, FFXV_DLC_RULES);
  }
  if (low.includes('witcher 3')) {
    return evaluateRules(achievements, WITCHER3_DLC_RULES);
  }
  if (low.includes('cyberpunk 2077')) {
    return evaluateRules(achievements, CYBERPUNK_DLC_RULES);
  }
  if (/resident evil 4\b|biohazard re:4/i.test(low)) {
    return evaluateRules(achievements, RE4_DLC_RULES);
  }
  if (/resident evil 7\b|biohazard 7\b/i.test(low)) {
    return evaluateRules(achievements, RE7_DLC_RULES);
  }
  if (/^control\b/i.test(low.trim())) {
    return evaluateRules(achievements, CONTROL_DLC_RULES);
  }
  if (low.includes('alan wake 2') || low.includes('alan wake ii')) {
    return evaluateRules(achievements, ALAN_WAKE_2_DLC_RULES);
  }
  if (low.includes('bioshock infinite')) {
    return evaluateRules(achievements, BIOSHOCK_INFINITE_DLC_RULES);
  }
  if (low.includes('doom eternal')) {
    return evaluateRules(achievements, DOOM_ETERNAL_DLC_RULES);
  }
  return [];
}

export function isKnownAchievementHubTitle(title: string): boolean {
  const low = title.toLowerCase().trim();
  return (
    /^call of duty[®™]?$/i.test(low) ||
    low.includes('call of duty hq') ||
    low.includes('master chief collection') ||
    (low.includes('mass effect') && low.includes('legendary edition')) ||
    (low.includes('uncharted') && (low.includes('legacy of thieves') || low.includes('legado dos ladr'))) ||
    low.includes('resident evil village') ||
    low.includes('biohazard village') ||
    /resident evil 5\b|biohazard 5\b/i.test(low) ||
    low.includes('arkham knight') ||
    low.includes('final fantasy xv') ||
    low.includes('witcher 3') ||
    low.includes('cyberpunk 2077') ||
    /resident evil 4\b|biohazard re:4/i.test(low) ||
    /resident evil 7\b|biohazard 7\b/i.test(low) ||
    /^control\b/i.test(low) ||
    low.includes('alan wake 2') ||
    low.includes('alan wake ii') ||
    low.includes('bioshock infinite') ||
    low.includes('doom eternal')
  );
}
