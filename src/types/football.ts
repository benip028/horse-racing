export interface FootballMatchRow {
  id: string;
  frontEndId: string;
  matchDate: string;
  kickOffTime: string;
  status: string;
  tournament: string;
  homeTeam: string;
  awayTeam: string;
  score: string | null;
  hadHome: string | null;
  hadDraw: string | null;
  hadAway: string | null;
  hhaCondition: string | null;
  hhaHome: string | null;
  hhaDraw: string | null;
  hhaAway: string | null;
  hilCondition: string | null;
  hilOver: string | null;
  hilUnder: string | null;
  poolUpdatedAt: string | null;
}

export interface FootballMatchesResponse {
  matches: FootballMatchRow[];
  fetchedAt: string;
  total: number;
  source: "hkjc";
}

export interface FootballMarketLeg {
  key: string;
  label: string;
  odds: number;
  fairProb: number;
  ev: number;
}

export interface FootballMarketBreakdown {
  overround: number;
  legs: FootballMarketLeg[];
}

export interface FootballPick {
  market: "HAD" | "HHA" | "HIL" | "CRS";
  selection: string;
  selectionKey: string;
  odds: number;
  fairProb: number;
  ev: number;
  confidence: "high" | "medium" | "low";
  reason: string;
}

export interface FootballTtgBreakdown {
  overround: number;
  legs: Array<{
    key: string;
    label: string;
    odds: number;
    fairProb: number;
  }>;
  meanGoals: number | null;
}

export interface FootballPoissonModel {
  lambdaHome: number;
  lambdaAway: number;
  meanGoals: number | null;
  topScores: Array<{
    label: string;
    home: number;
    away: number;
    modelProb: number;
    crsOdds: number | null;
    modelEv: number | null;
  }>;
}

export interface FootballAnalysisResult {
  matchId: string;
  row: FootballMatchRow;
  analyzedAt: string;
  had: FootballMarketBreakdown | null;
  hha: FootballMarketBreakdown | null;
  hhaCondition: string | null;
  hil: FootballMarketBreakdown | null;
  hilCondition: string | null;
  ttg: FootballTtgBreakdown | null;
  poisson: FootballPoissonModel | null;
  crsPicks: FootballPick[];
  picks: FootballPick[];
  primary: FootballPick | null;
  summary: string;
  disclaimer: string;
}

export interface FootballReviewHit {
  market: string;
  predicted: string;
  hit: boolean;
  detail: string;
}

export interface FootballReviewResult {
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  actualScore: string;
  actualHome: number;
  actualAway: number;
  hadOutcome: "home" | "draw" | "away";
  hits: FootballReviewHit[];
  hitRate: number;
  crsModelHit: boolean;
  summary: string;
  analyzedAt: string | null;
}