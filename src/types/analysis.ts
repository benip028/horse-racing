export type ProbabilityGrade = "A" | "B" | "C" | "D";
export type DistanceClass = "sprint" | "mile" | "long";
export type JockeyTier = "top" | "good" | "normal";
export type RunningStyle = "front" | "mid" | "back" | "unknown";
export type PaceForecast = "fast" | "medium" | "slow";

export interface HorseScoreInput {
  horseNo: number;
  horseName: string;
  brandNo: string;
  draw: number;
  jockey: string;
  trainer: string;
  winOdds: number | null;
  actualWeight: number;
  rating: number | null;
  last6Runs: number[];
  daysSinceLastRun: number | null;
  priority: string | null;
  /** 同程同場 top3 率 0–1 */
  sameCourseTop3Rate?: number | null;
  /** 騎練組合 top3 率 */
  jockeyTrainerTop3Rate?: number | null;
  /** 賠率變動率（負=被買） */
  oddsMovementPct?: number | null;
}

export type FundDecoyLevel = "none" | "watch" | "high";

export interface FundDecoyAssessment {
  level: FundDecoyLevel;
  /** 0–100 啟發式分數，越高越像單匹吸資／假熱 */
  score: number;
  signals: string[];
  summary: string;
}

export interface HorseScoreResult {
  horseNo: number;
  horseName: string;
  draw: number;
  jockey: string;
  trainer: string;
  winOdds: number | null;
  baseScore: number;
  adjustedProbability: number;
  grade: ProbabilityGrade;
  jockeyTier: JockeyTier;
  runningStyle: RunningStyle;
  stableRole: "main" | "backup" | "shield" | "solo";
  factors: Record<string, number>;
  summary: string;
  fundDecoy?: FundDecoyAssessment;
}

export interface DrawBiasStats {
  band_1_4: number;
  band_5_8: number;
  band_9_14: number;
  bias: "inner" | "mid" | "outer" | "neutral";
}

export interface JockeyStats {
  name: string;
  rides: number;
  wins: number;
  top3: number;
  winRate: number;
  top3Rate: number;
  tier: JockeyTier;
}

export interface RaceAnalysisInput {
  raceKey: string;
  raceDate: string;
  venue: string;
  raceNo: number;
  distanceM: number;
  going: string;
  surface: string;
  course: string;
  fieldSize: number;
  horses: HorseScoreInput[];
  raceClass?: string;
  sectionalTimes?: number[];
  sectionalPaceHint?: PaceForecast | null;
}

export interface TiercePick {
  combination: string;
  horses: [number, number, number];
  label: string;
  reason: string;
}

export interface QuartetComboPick {
  label: string;
  horses: number[];
  combination: string;
  reason: string;
  stakePct: string;
  stakeAmount: string;
}

export interface QuartetBankerPick {
  horseNo: number;
  horseName: string;
  winOdds: number | null;
  grade: ProbabilityGrade;
  role: "主膽" | "副膽" | "腳";
  reason: string;
  fundDecoyLevel?: FundDecoyLevel | "none";
  /** 吸資／降級副膽等備註 */
  remark?: string;
}

export interface QuartetDoubleBankerTicket {
  horses: [number, number, number, number];
  combination: string;
  stakeAmount: string;
  note: string;
}

/** 四連環：兩匹膽必須入選前四，其餘兩匹由「腳」池配對 */
export interface QuartetDoubleBankerPlan {
  bankers: [QuartetBankerPick, QuartetBankerPick];
  legPool: QuartetBankerPick[];
  tickets: QuartetDoubleBankerTicket[];
  /** 馬會投注站常用寫法 */
  hkjcNotation: string;
  comboCount: number;
  budgetTotal: number;
  stakePerCombo: string;
  summary: string;
}

export interface WinPlaceStrategy {
  budgetLabel: string;
  win: {
    horseNo: number;
    horseName: string;
    display: string;
    stake: string;
    reason: string;
  };
  place: Array<{
    horseNo: number;
    horseName: string;
    display: string;
    stake: string;
    reason: string;
  }>;
  quinella: Array<{
    combination: string;
    display: string;
    stake: string;
    reason: string;
  }>;
  quinellaPlace: {
    horses: number[];
    combination: string;
    display: string;
    stake: string;
    reason: string;
  };
}

export interface RaceAnalysisResult {
  raceKey: string;
  raceDate: string;
  venue: string;
  raceNo: number;
  distanceClass: DistanceClass;
  paceForecast: PaceForecast;
  trackBias: DrawBiasStats;
  horseScores: HorseScoreResult[];
  tiercePrimary: TiercePick;
  tierceBackup: TiercePick;
  trioPick: string;
  quartetCombos: QuartetComboPick[];
  quartetDoubleBanker?: QuartetDoubleBankerPlan;
  /** 全場吸資／假熱提示（供 UI 與覆盤） */
  fundDecoyHint?: string | null;
  trueMoneyHint?: string | null;
  winPlaceStrategy: WinPlaceStrategy;
  v38Checks: Record<string, boolean>;
  actualTierce?: string | null;
  oddsCapturedAt?: string | null;
  oddsSnapshot?: Array<{ horseNo: number; winOdds: number }>;
  oddsSource?: "live" | "final" | "snapshot";
  comboProbabilities?: ComboProbabilityResult;
  calibrationHint?: string;
  baselineTop4Prob?: number;
  raceContext?: RaceContext;
  /** 模型主推（被買集群覆蓋前） */
  tierceModel?: TiercePick;
  /** 臨場被買集群三重彩（未覆蓋時的建議） */
  tierceLateSteam?: TiercePick;
  /** 臨場被買集群資訊 */
  lateSteamCluster?: {
    active: boolean;
    confidence: number;
    clusterHorseNos: number[];
    steamedCount: number;
    overrideApplied: boolean;
  };
}

export interface RaceContext {
  isStraight: boolean;
  isAwt: boolean;
  upsetMultiplier: number;
  effectiveLongshotMin: number;
  effectiveLongshotMinLong: number;
  tierceUpsetWeight: number;
  labels: string[];
  summary: string;
}

export interface ComboProbabilityResult {
  tiercePrimary: number;
  tierceBackup: number;
  trio: number;
  quinellaMain: number;
  winBanker: number;
  ev: {
    tiercePrimary: number | null;
    quinellaMain: number | null;
    winBanker: number | null;
  };
}

export interface CalibrationBucket {
  grade: ProbabilityGrade;
  predictedAvgProb: number;
  actualTop4Rate: number;
  actualWinRate: number;
  sampleSize: number;
  calibrationError: number;
}

export interface CalibrationReport {
  buckets: CalibrationBucket[];
  overallTop4Rate: number;
  overallPredictedTop4: number;
  sampleRaces: number;
  recommendation: string;
}

export interface BacktestSummary {
  totalReviews: number;
  avgTop4Overlap: number;
  avgScorePct: number;
  tierceHitRate: number;
  lateSteamTierceHitRate: number;
  lateSteamClusterRate: number;
  trioHitRate: number;
  winHitRate: number;
  quinellaHitRate: number;
  simulatedWinRoi: number;
  byVenue: Array<{ venue: string; races: number; top4Pct: number; tierceHit: number }>;
  byDistance: Array<{ distanceClass: string; races: number; top4Pct: number; tierceHit: number }>;
  calibration: CalibrationReport;
  baselineModel?: {
    trained: boolean;
    sampleSize: number;
    accuracy: number;
  };
}

export interface PoolHitResult {
  pool: string;
  predicted: string;
  actual: string | null;
  hit: boolean;
  note: string;
}

export interface HorseReviewItem {
  horseNo: number;
  horseName: string;
  draw: number;
  winOdds: number | null;
  predictedGrade: string;
  predictedRank: number;
  actualPlacing: number | null;
  verdict: "spot_on" | "overrated" | "underrated" | "missed";
}

export interface AdjustmentRecommendation {
  area: string;
  finding: string;
  suggestion: string;
  priority: "high" | "medium" | "low";
  parameter?: string;
}

export interface PostRaceReviewResult {
  raceKey: string;
  raceDate: string;
  venue: string;
  raceNo: number;
  hasPreRaceAnalysis: boolean;
  actualTop4: number[];
  actualTop4Names: string[];
  poolResults: PoolHitResult[];
  horseReviews: HorseReviewItem[];
  accuracy: {
    top4Overlap: number;
    tierceHit: boolean;
    trioHit: boolean;
    winHit: boolean;
    quinellaHit: boolean;
    scorePct: number;
    lateSteamTierceHit?: boolean;
    lateSteamClusterDetected?: boolean;
    fundDecoyHighFlagged?: number;
    fundDecoyHighTop4?: number;
    fundDecoyClusterTop4?: number;
    fundDecoyClusterSize?: number;
  };
  fundDecoyReview?: {
    highHorses: Array<{ horseNo: number; hitTop4: boolean; level: string }>;
    clusterHorses: Array<{ horseNo: number; hitTop4: boolean }>;
  };
  adjustments: AdjustmentRecommendation[];
  summary: string;
  oddsDrift?: Array<{
    horseNo: number;
    analysisOdds: number;
    finalOdds: number;
    changePct: number;
  }>;
}

export interface RaceCardEntry {
  horseNo: number;
  horseName: string;
  /** 英文馬名（GraphQL 來源） */
  horseNameEn?: string | null;
  brandNo: string;
  draw: number;
  jockey: string;
  trainer: string;
  weight: number;
  rating: number | null;
  last6Runs: string;
  daysSinceLastRun: number | null;
  priority: string | null;
  bestTime: string | null;
}

export interface RaceCardRace {
  market: import("@/types/racing").MarketCode;
  externalId: string;
  raceDate: string;
  venue: string;
  raceNo: number;
  raceName: string;
  raceClass: string;
  distanceM: number;
  going: string;
  course: string;
  surface: "turf" | "dirt" | "all_weather" | "unknown";
  purse: string;
  entries: RaceCardEntry[];
  /** HKJC GraphQL venueCode（海外 S1 等） */
  venueCode?: string;
  countryCode?: string | null;
}
