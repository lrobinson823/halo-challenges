// The achievements catalog, shared by the server (which measures progress
// and records unlocks) and the website (which shows them).
//
// Each achievement measures one number (its `metric`) and has up to six
// tiers named after Halo's ranks. Reaching a tier's threshold unlocks it.
// Changing a threshold here changes it everywhere.

export const TIER_NAMES = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Onyx"] as const;
export type TierName = (typeof TIER_NAMES)[number];

// What each tier is worth, by tier (Bronze first). The achievement score is
// a profile number like Gamerscore: it can't be spent. The reward points go
// into your spendable points balance (smaller, to keep stakes balanced).
export const TIER_SCORE = [10, 20, 40, 80, 120, 200] as const;
export const TIER_REWARD_POINTS = [5, 10, 20, 40, 60, 100] as const;
export const tierScore = (tier: number) => TIER_SCORE[tier - 1] ?? 0;
export const tierRewardPoints = (tier: number) => TIER_REWARD_POINTS[tier - 1] ?? 0;

export type AchievementCategory = "career" | "modes" | "medals" | "ranked" | "duels" | "points" | "milestones";

export const ACHIEVEMENT_CATEGORIES: Record<AchievementCategory, { label: string; help: string }> = {
  career: { label: "Halo career", help: "Lifetime totals across all your matchmade games." },
  modes: { label: "Game modes", help: "Objective stats from Capture the Flag, Zones, Oddball and the other modes." },
  medals: { label: "Medals", help: "Lifetime medal counts from matchmade games." },
  ranked: { label: "Ranks", help: "Your highest Ranked Arena rank ever, and your career rank." },
  duels: { label: "1v1s & friends", help: "Challenges against your friends, and your friends list." },
  points: { label: "Daily & weekly", help: "Daily and weekly challenges you've claimed, and the points they earned you." },
  milestones: { label: "Milestones", help: "Achievements about achievements: how many tiers you've unlocked." },
};

// Everything an achievement can measure. "halo." values come from Halo's
// service record and ranks; "app." values from our own database.
export type AchievementMetric =
  | "halo.kills"
  | "halo.headshots"
  | "halo.assists"
  | "halo.wins"
  | "halo.matches"
  | "halo.hours"
  | "halo.melee"
  | "halo.grenades"
  | "halo.powerWeapons"
  | "halo.damage"
  | "halo.callouts"
  | "halo.bestSpree"
  | "halo.flagCaptures"
  | "halo.zoneCaptures"
  | "halo.vehicleDestroys"
  | "halo.hijacks"
  | "halo.personalScore"
  | "halo.shotsHit"
  | "halo.flagCarriersKilled"
  | "halo.skullHours" // hours holding the Oddball skull
  | "halo.extractions"
  | "halo.eliminations"
  | "halo.seedsDeposited"
  | "halo.infectedKilled"
  | `halo.medal.${string}` // medal nameId
  | "halo.csrTier" // highest Ranked Arena tier ever: 1 = Bronze … 6 = Onyx
  | "halo.csrMax" // highest Ranked Arena CSR ever
  | "halo.careerRank" // 1 … 272 (Hero)
  | "app.pointsEarned"
  | "app.dailies"
  | "app.weeklies"
  | "app.perfectDays"
  | "app.perfectWeeks"
  | "app.wins"
  | "app.played"
  | "app.bestWinStreak"
  | "app.rivalsBeaten"
  | "app.stakesWon"
  | "app.biggestPot"
  | "app.rematchWins"
  | "app.friends"
  | "app.stakePointsWon" // points profit from won stakes
  | "app.moneyWon" // dollars won in side bets (honor system)
  | "app.quickWins" // 1v1s won within 24 hours of accepting
  | "app.medalWins"
  | "app.rankedWins"
  | "app.distinctWins" // different stats/medals you've won a 1v1 on
  | "app.topRivalGames" // most 1v1s finished against one friend
  | "app.challengesSent"
  | "app.challengesAccepted"
  | "app.dailyStreak" // longest run of days with a daily claimed
  | "app.weeklyStreak" // longest run of weeks with a weekly claimed
  | "app.tiersUnlocked"
  | "app.achievementScore";

export type Achievement = {
  id: string; // never change once released: unlocks are stored by id
  name: string;
  category: AchievementCategory;
  icon: string;
  metric: AchievementMetric;
  tiers: number[]; // thresholds, rising; tier i is named TIER_NAMES[i]
  unit: string; // "kills" -> "12,340 / 25,000 kills"
  // How to describe reaching a threshold. Default: "Reach {n} {unit}".
  goal?: (n: string) => string;
  // Show thresholds as words instead of numbers (e.g. rank names).
  labels?: string[];
  medalId?: string; // for medal achievements: shows the medal's icon
};

const tiers6 = (...t: number[]) => t;

const medal = (
  id: string,
  medalId: string,
  name: string,
  medalName: string,
  tiers: number[],
): Achievement => ({
  id,
  name,
  category: "medals",
  icon: "🎖️",
  metric: `halo.medal.${medalId}`,
  tiers,
  unit: `× ${medalName}`,
  goal: (n) => `Earn ${n} ${medalName} medals`,
  medalId,
});

export const ACHIEVEMENTS: Achievement[] = [
  // --- Halo career -----------------------------------------------------------
  { id: "career-kills", name: "Spartan Killer", category: "career", icon: "💀", metric: "halo.kills",
    tiers: tiers6(1_000, 5_000, 10_000, 25_000, 50_000, 100_000), unit: "kills", goal: (n) => `Get ${n} kills` },
  { id: "career-headshots", name: "Headhunter", category: "career", icon: "🎯", metric: "halo.headshots",
    tiers: tiers6(500, 2_500, 10_000, 25_000, 50_000, 100_000), unit: "headshot kills", goal: (n) => `Get ${n} headshot kills` },
  { id: "career-assists", name: "Wingman", category: "career", icon: "🤝", metric: "halo.assists",
    tiers: tiers6(500, 2_500, 10_000, 25_000, 50_000, 100_000), unit: "assists", goal: (n) => `Get ${n} assists` },
  { id: "career-wins", name: "Victorious", category: "career", icon: "🏆", metric: "halo.wins",
    tiers: tiers6(50, 250, 1_000, 2_500, 5_000, 10_000), unit: "wins", goal: (n) => `Win ${n} matchmade games` },
  { id: "career-matches", name: "Veteran", category: "career", icon: "🎮", metric: "halo.matches",
    tiers: tiers6(100, 500, 1_000, 2_500, 5_000, 10_000), unit: "matches", goal: (n) => `Finish ${n} matchmade games` },
  { id: "career-hours", name: "Dedicated", category: "career", icon: "⏳", metric: "halo.hours",
    tiers: tiers6(24, 100, 250, 500, 1_000, 2_500), unit: "hours", goal: (n) => `Play ${n} hours of matchmaking` },
  { id: "career-melee", name: "Brawler", category: "career", icon: "👊", metric: "halo.melee",
    tiers: tiers6(250, 1_000, 2_500, 5_000, 10_000, 25_000), unit: "melee kills", goal: (n) => `Get ${n} melee kills` },
  { id: "career-grenades", name: "Grenadier", category: "career", icon: "💣", metric: "halo.grenades",
    tiers: tiers6(250, 1_000, 2_500, 5_000, 10_000, 25_000), unit: "grenade kills", goal: (n) => `Get ${n} grenade kills` },
  { id: "career-power", name: "Power Player", category: "career", icon: "🔫", metric: "halo.powerWeapons",
    tiers: tiers6(250, 1_000, 2_500, 5_000, 10_000, 25_000), unit: "power weapon kills", goal: (n) => `Get ${n} power weapon kills` },
  { id: "career-damage", name: "Heavy Hitter", category: "career", icon: "💥", metric: "halo.damage",
    tiers: tiers6(100_000, 1_000_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000), unit: "damage", goal: (n) => `Deal ${n} damage` },
  { id: "career-callouts", name: "Shot Caller", category: "career", icon: "📣", metric: "halo.callouts",
    tiers: tiers6(100, 1_000, 2_500, 5_000, 10_000, 25_000), unit: "callout assists", goal: (n) => `Get ${n} callout assists` },
  { id: "career-spree", name: "Unstoppable", category: "career", icon: "🔥", metric: "halo.bestSpree",
    tiers: tiers6(5, 10, 15, 20, 25, 30), unit: "kill spree", goal: (n) => `Get a ${n}-kill spree in one life` },
  { id: "career-flags", name: "Flag Runner", category: "modes", icon: "🚩", metric: "halo.flagCaptures",
    tiers: tiers6(10, 50, 100, 250, 500, 1_000), unit: "flag captures", goal: (n) => `Capture ${n} flags` },
  { id: "career-zones", name: "Zone Control", category: "modes", icon: "📍", metric: "halo.zoneCaptures",
    tiers: tiers6(25, 100, 500, 1_000, 2_500, 5_000), unit: "zone captures", goal: (n) => `Capture ${n} zones` },
  { id: "career-vehicles", name: "Wrecking Crew", category: "career", icon: "🚙", metric: "halo.vehicleDestroys",
    tiers: tiers6(25, 100, 250, 500, 1_000, 2_500), unit: "vehicles destroyed", goal: (n) => `Destroy ${n} vehicles` },
  { id: "career-hijacks", name: "Carjacker", category: "career", icon: "🛻", metric: "halo.hijacks",
    tiers: tiers6(5, 25, 50, 100, 250, 500), unit: "hijacks", goal: (n) => `Hijack ${n} vehicles` },
  { id: "career-score", name: "Point Machine", category: "career", icon: "📊", metric: "halo.personalScore",
    tiers: tiers6(100_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000), unit: "personal score", goal: (n) => `Earn ${n} personal score` },
  { id: "career-shots", name: "Trigger Happy", category: "career", icon: "🎯", metric: "halo.shotsHit",
    tiers: tiers6(10_000, 50_000, 100_000, 250_000, 500_000, 1_000_000), unit: "shots hit", goal: (n) => `Land ${n} shots` },

  // --- Game modes -----------------------------------------------------------------
  { id: "modes-flag-stopper", name: "Flag Stopper", category: "modes", icon: "🛑", metric: "halo.flagCarriersKilled",
    tiers: tiers6(25, 100, 250, 500, 1_000, 2_500), unit: "flag carriers killed", goal: (n) => `Kill ${n} flag carriers` },
  { id: "modes-oddball", name: "Skull Keeper", category: "modes", icon: "💀", metric: "halo.skullHours",
    tiers: tiers6(1, 5, 10, 25, 50, 100), unit: "hours with the skull", goal: (n) => `Hold the Oddball skull for ${n} hours` },
  { id: "modes-extraction", name: "Extractor", category: "modes", icon: "📡", metric: "halo.extractions",
    tiers: tiers6(10, 50, 100, 250, 500, 1_000), unit: "extractions", goal: (n) => `Complete ${n} extractions` },
  { id: "modes-elimination", name: "Last One Standing", category: "modes", icon: "☠️", metric: "halo.eliminations",
    tiers: tiers6(50, 250, 500, 1_000, 2_500, 5_000), unit: "eliminations", goal: (n) => `Get ${n} eliminations` },
  { id: "modes-stockpile", name: "Seed Hoarder", category: "modes", icon: "🌱", metric: "halo.seedsDeposited",
    tiers: tiers6(10, 50, 100, 250, 500, 1_000), unit: "power seeds deposited", goal: (n) => `Deposit ${n} power seeds` },
  { id: "modes-infection", name: "Zombie Slayer", category: "modes", icon: "🧟", metric: "halo.infectedKilled",
    tiers: tiers6(50, 250, 500, 1_000, 2_500, 5_000), unit: "infected killed", goal: (n) => `Kill ${n} infected` },

  // --- Medals ------------------------------------------------------------------
  medal("medal-double", "622331684", "Double Trouble", "Double Kill", tiers6(100, 500, 2_500, 5_000, 10_000, 25_000)),
  medal("medal-triple", "2063152177", "Hat Trick", "Triple Kill", tiers6(25, 100, 500, 1_000, 2_500, 5_000)),
  medal("medal-overkill", "835814121", "Overkill", "Overkill", tiers6(5, 25, 100, 250, 500, 1_000)),
  medal("medal-killtacular", "2137071619", "Killtacular", "Killtacular", tiers6(1, 10, 50, 100, 250, 500)),
  medal("medal-killionaire", "3233051772", "Killionaire", "Killionaire", tiers6(1, 3, 5, 10, 25, 50)),
  medal("medal-spree", "2780740615", "On a Roll", "Killing Spree", tiers6(50, 250, 1_000, 2_500, 5_000, 10_000)),
  medal("medal-running-riot", "418532952", "Running Riot", "Running Riot", tiers6(5, 25, 100, 250, 500, 1_000)),
  medal("medal-grim-reaper", "2567026752", "Grim Reaper", "Grim Reaper", tiers6(1, 5, 10, 25, 50, 100)),
  medal("medal-perfection", "865763896", "Perfectionist", "Perfection", tiers6(1, 5, 10, 25, 50, 100)),
  medal("medal-extermination", "4100966367", "Exterminator", "Extermination", tiers6(1, 5, 25, 50, 100, 250)),
  medal("medal-snipe", "4229934157", "Marksman", "Snipe", tiers6(100, 500, 1_000, 2_500, 5_000, 10_000)),
  medal("medal-no-scope", "2602963073", "No Scope Needed", "No Scope", tiers6(10, 50, 100, 250, 500, 1_000)),
  medal("medal-ninja", "3085856613", "Ninja", "Ninja", tiers6(1, 5, 25, 50, 100, 250)),
  medal("medal-splatter", "221693153", "Road Rage", "Splatter", tiers6(25, 100, 250, 500, 1_000, 2_500)),
  medal("medal-stick", "3655682764", "Sticky Situation", "Stick", tiers6(50, 250, 500, 1_000, 2_500, 5_000)),
  medal("medal-360", "1427176344", "Spin Cycle", "360", tiers6(1, 5, 25, 50, 100, 250)),
  medal("medal-from-the-grave", "2625820422", "Revenge From Beyond", "From the Grave", tiers6(25, 100, 250, 500, 1_000, 2_500)),

  // --- Ranks ---------------------------------------------------------------------
  { id: "ranked-ascent", name: "Ranked Ascent", category: "ranked", icon: "📈", metric: "halo.csrTier",
    tiers: [1, 2, 3, 4, 5, 6], unit: "highest rank", labels: [...TIER_NAMES],
    goal: (n) => `Reach ${n} in Ranked Arena` },
  { id: "ranked-onyx", name: "Onyx Elite", category: "ranked", icon: "💎", metric: "halo.csrMax",
    tiers: [1_600, 1_700, 1_800, 1_900, 2_000, 2_200], unit: "CSR", goal: (n) => `Reach ${n} CSR in Ranked Arena` },
  { id: "career-rank", name: "Climbing the Ranks", category: "ranked", icon: "🎖️", metric: "halo.careerRank",
    tiers: [25, 50, 100, 150, 200, 272], unit: "career rank", labels: ["25", "50", "100", "150", "200", "Hero"],
    goal: (n) => (n === "Hero" ? "Reach Hero, the top career rank" : `Reach career rank ${n}`) },

  // --- 1v1s --------------------------------------------------------------------------
  { id: "duel-wins", name: "Duelist", category: "duels", icon: "⚔️", metric: "app.wins",
    tiers: tiers6(1, 10, 25, 50, 100, 250), unit: "1v1 wins", goal: (n) => `Win ${n} 1v1 challenges` },
  { id: "duel-played", name: "Always Down", category: "duels", icon: "🫡", metric: "app.played",
    tiers: tiers6(5, 25, 50, 100, 250, 500), unit: "1v1s finished", goal: (n) => `Finish ${n} 1v1 challenges` },
  { id: "duel-streak", name: "On Fire", category: "duels", icon: "🔥", metric: "app.bestWinStreak",
    tiers: tiers6(3, 5, 10, 15, 20, 30), unit: "win streak", goal: (n) => `Win ${n} 1v1s in a row` },
  { id: "duel-rivals", name: "Rival Slayer", category: "duels", icon: "🗡️", metric: "app.rivalsBeaten",
    tiers: tiers6(1, 3, 5, 10, 25, 50), unit: "rivals beaten", goal: (n) => `Beat ${n} different friends in a 1v1` },
  { id: "duel-stakes", name: "High Roller", category: "duels", icon: "🎲", metric: "app.stakesWon",
    tiers: tiers6(1, 5, 25, 50, 100, 250), unit: "stakes won", goal: (n) => `Win ${n} 1v1s with points at stake` },
  { id: "duel-pot", name: "Jackpot", category: "duels", icon: "💰", metric: "app.biggestPot",
    tiers: tiers6(200, 1_000, 2_500, 5_000, 10_000, 25_000), unit: "pts pot", goal: (n) => `Win a ${n} pts pot in one 1v1` },
  { id: "duel-rematch", name: "Run It Back", category: "duels", icon: "↻", metric: "app.rematchWins",
    tiers: tiers6(1, 5, 10, 25, 50, 100), unit: "rematch wins", goal: (n) => `Win ${n} rematches` },
  { id: "duel-bankroll", name: "Bankroll", category: "duels", icon: "🏦", metric: "app.stakePointsWon",
    tiers: tiers6(500, 2_500, 10_000, 25_000, 50_000, 100_000), unit: "pts won from stakes", goal: (n) => `Win ${n} pts from stakes` },
  { id: "duel-cash", name: "Paid in Full", category: "duels", icon: "💵", metric: "app.moneyWon",
    tiers: tiers6(10, 50, 100, 250, 500, 1_000), unit: "dollars won", goal: (n) => `Win $${n} in side bets` },
  { id: "duel-quick", name: "Quick Draw", category: "duels", icon: "⚡", metric: "app.quickWins",
    tiers: tiers6(1, 5, 10, 25, 50, 100), unit: "quick wins", goal: (n) => `Win ${n} 1v1s within 24 hours of accepting` },
  { id: "duel-medal", name: "Medal Hunter", category: "duels", icon: "🏅", metric: "app.medalWins",
    tiers: tiers6(1, 5, 10, 25, 50, 100), unit: "medal 1v1 wins", goal: (n) => `Win ${n} medal 1v1s` },
  { id: "duel-ranked", name: "Ranked Rival", category: "duels", icon: "🏆", metric: "app.rankedWins",
    tiers: tiers6(1, 5, 10, 25, 50, 100), unit: "ranked-only wins", goal: (n) => `Win ${n} ranked-only 1v1s` },
  { id: "duel-variety", name: "Jack of All Trades", category: "duels", icon: "🃏", metric: "app.distinctWins",
    tiers: tiers6(2, 4, 6, 8, 12, 16), unit: "different stats and medals", goal: (n) => `Win 1v1s on ${n} different stats or medals` },
  { id: "duel-nemesis", name: "Nemesis", category: "duels", icon: "😈", metric: "app.topRivalGames",
    tiers: tiers6(3, 5, 10, 25, 50, 100), unit: "1v1s vs one friend", goal: (n) => `Finish ${n} 1v1s against the same friend` },
  { id: "duel-sent", name: "Instigator", category: "duels", icon: "📨", metric: "app.challengesSent",
    tiers: tiers6(5, 25, 50, 100, 250, 500), unit: "challenges sent", goal: (n) => `Send ${n} 1v1 challenges` },
  { id: "duel-accepted", name: "Never Back Down", category: "duels", icon: "🛡️", metric: "app.challengesAccepted",
    tiers: tiers6(5, 25, 50, 100, 250, 500), unit: "challenges accepted", goal: (n) => `Accept ${n} 1v1 challenges` },

  // --- Daily & weekly -----------------------------------------------------------------
  { id: "points-earned", name: "Point Collector", category: "points", icon: "🪙", metric: "app.pointsEarned",
    tiers: tiers6(1_000, 5_000, 10_000, 25_000, 50_000, 100_000), unit: "pts earned", goal: (n) => `Earn ${n} pts from daily and weekly challenges` },
  { id: "points-dailies", name: "Daily Grind", category: "points", icon: "☀️", metric: "app.dailies",
    tiers: tiers6(10, 50, 100, 250, 500, 1_000), unit: "dailies claimed", goal: (n) => `Claim ${n} daily challenges` },
  { id: "points-weeklies", name: "Weekly Warrior", category: "points", icon: "📅", metric: "app.weeklies",
    tiers: tiers6(10, 50, 100, 250, 500, 1_000), unit: "weeklies claimed", goal: (n) => `Claim ${n} weekly challenges` },
  { id: "points-perfect-day", name: "Perfect Day", category: "points", icon: "🌟", metric: "app.perfectDays",
    tiers: tiers6(1, 7, 30, 60, 100, 365), unit: "perfect days", goal: (n) => `Claim all 3 dailies in one day, ${n} times` },
  { id: "points-perfect-week", name: "Perfect Week", category: "points", icon: "🗓️", metric: "app.perfectWeeks",
    tiers: tiers6(1, 4, 12, 26, 52, 104), unit: "perfect weeks", goal: (n) => `Claim all 5 weeklies in one week, ${n} times` },
  { id: "points-daily-streak", name: "Daily Streak", category: "points", icon: "📆", metric: "app.dailyStreak",
    tiers: tiers6(3, 7, 14, 30, 60, 100), unit: "days in a row", goal: (n) => `Claim a daily ${n} days in a row` },
  { id: "points-weekly-streak", name: "Weekly Streak", category: "points", icon: "🔁", metric: "app.weeklyStreak",
    tiers: tiers6(2, 4, 8, 12, 26, 52), unit: "weeks in a row", goal: (n) => `Claim a weekly ${n} weeks in a row` },

  // --- Milestones ---------------------------------------------------------------------
  { id: "meta-tiers", name: "Completionist", category: "milestones", icon: "🧩", metric: "app.tiersUnlocked",
    tiers: tiers6(10, 25, 50, 100, 200, 350), unit: "tiers unlocked", goal: (n) => `Unlock ${n} achievement tiers` },
  { id: "meta-score", name: "Achievement Hunter", category: "milestones", icon: "🌠", metric: "app.achievementScore",
    tiers: tiers6(500, 1_500, 3_000, 6_000, 10_000, 15_000), unit: "achievement score", goal: (n) => `Reach an achievement score of ${n}` },

  { id: "social-friends", name: "Squad Up", category: "duels", icon: "👥", metric: "app.friends",
    tiers: tiers6(1, 5, 10, 25, 50, 100), unit: "friends", goal: (n) => `Have ${n} friends on Halo Challenges` },
];

export const ACHIEVEMENTS_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const TOTAL_TIERS = ACHIEVEMENTS.reduce((n, a) => n + a.tiers.length, 0);

// How far a value gets you: the number of tiers reached (0 = none yet).
export const tiersReached = (a: Achievement, value: number) => a.tiers.filter((t) => value >= t).length;

// A threshold as text: "25,000", or its label ("Onyx", "Hero").
export const thresholdText = (a: Achievement, index: number) => a.labels?.[index] ?? a.tiers[index].toLocaleString();

export const goalText = (a: Achievement, index: number) => {
  const n = thresholdText(a, index);
  return a.goal ? a.goal(n) : `Reach ${n} ${a.unit}`;
};
