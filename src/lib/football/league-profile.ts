import type { FbConfig } from "./fb-config";

export type FootballLeagueTier = "major" | "mid" | "minor";

const MAJOR =
  /英超|西甲|意甲|德甲|法甲|荷甲|葡超|苏超|蘇超|欧冠|歐冠|歐聯|欧罗巴|世界盃|世界杯|欧洲杯|歐洲盃|南美|解放者|英超|Premier|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|Europa League|World Cup/i;
const MINOR =
  /K\s?聯|K\s?联赛|K1|K2|K3|韩国职业|韓國職業|Korean K|马来|馬來|印尼|泰超|越南|缅甸|緬甸|印度超|巴林|约旦|約旦|科威特|卡塔爾|卡塔尔|沙特乙|乌超|烏克蘭丙|威尔士|威爾斯丁|冰岛|冰島丁|爱沙|愛沙|立陶宛|卢森堡|盧森堡/i;

export function detectLeagueTier(tournament: string): FootballLeagueTier {
  const t = tournament.trim();
  if (!t) return "mid";
  if (MAJOR.test(t)) return "major";
  if (MINOR.test(t)) return "minor";
  return "mid";
}

export const LEAGUE_TIER_LABEL: Record<FootballLeagueTier, string> = {
  major: "主流聯賽",
  mid: "中型聯賽",
  minor: "冷門／樣本聯賽",
};

/** 在玩家參數之上收緊門檻（只會更嚴，不會放寬） */
export function applyLeagueStrictness(
  cfg: FbConfig,
  tier: FootballLeagueTier,
): FbConfig {
  const floor: Partial<FbConfig> =
    tier === "major"
      ? {
          hadMinEv: -0.1,
          hadMinFairProb: 0.28,
          minFormSamplesPerVenue: 3,
        }
      : tier === "mid"
        ? {
            hadMinEv: -0.05,
            hadMinFairProb: 0.3,
            minFormSamplesPerVenue: 4,
          }
        : {
            hadMinEv: 0,
            hadMinFairProb: 0.34,
            minFormSamplesPerVenue: 5,
          };

  return {
    ...cfg,
    hadMinEv: Math.max(cfg.hadMinEv, floor.hadMinEv!),
    hadMinFairProb: Math.max(cfg.hadMinFairProb, floor.hadMinFairProb!),
    minFormSamplesPerVenue: Math.max(
      cfg.minFormSamplesPerVenue,
      floor.minFormSamplesPerVenue!,
    ),
  };
}