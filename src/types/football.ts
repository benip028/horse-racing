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

export interface FootballHadProbs {
  home: number;
  draw: number;
  away: number;
}

export interface FootballTeamRating {
  team: string;
  sampleSize: number;
  attackIndex: number;
  defenseIndex: number;
  goalsForPerGame: number;
  goalsAgainstPerGame: number;
  /** 愈高：每單位進攻產出下失球愈多（PPDA 代理，非真實壓迫數據） */
  ppdaProxy: number;
  tempoIndex: number;
}

export interface FootballPhaseDModel {
  leagueAvgGoals: number;
  homeRating: FootballTeamRating;
  awayRating: FootballTeamRating;
  xgProxy: { home: number; away: number; total: number };
  ppdaNote: string;
  hilModel: {
    line: number;
    overProb: number;
    underProb: number;
    meanTotalGoals: number;
  } | null;
  xgNarrative: string;
  note: string;
  insufficientSample: boolean;
}

export interface FootballPhaseCModel {
  rho: number;
  marketLambdas: { home: number; away: number };
  formLambdas: {
    home: number;
    away: number;
    homeVenueSample: number;
    awayVenueSample: number;
  } | null;
  blendedLambdas: {
    home: number;
    away: number;
    formWeight: number;
  };
  dixonHad: FootballHadProbs;
  fusedHad: FootballHadProbs;
  bayesianMarketWeight: number;
  fundamentalsSample: number;
  note: string;
}

export interface FootballPoissonModel {
  lambdaHome: number;
  lambdaAway: number;
  meanGoals: number | null;
  /** Poisson 1X2 概率（與市場公平%對比用） */
  modelHad: FootballHadProbs | null;
  topScores: Array<{
    label: string;
    home: number;
    away: number;
    modelProb: number;
    crsOdds: number | null;
    modelEv: number | null;
  }>;
}

export interface FootballAnalysisMeta {
  leagueTier: "major" | "mid" | "minor";
  leagueTierLabel: string;
  confidence: "high" | "medium" | "low" | "skip";
  skipReason: string | null;
  hadPickSource: "fused" | "market" | "none";
  marketModelAgree: boolean;
}

export interface FootballAnalysisResult {
  matchId: string;
  row: FootballMatchRow;
  analyzedAt: string;
  meta?: FootballAnalysisMeta;
  fundamentals: FootballFundamentals | null;
  had: FootballMarketBreakdown | null;
  hha: FootballMarketBreakdown | null;
  hhaCondition: string | null;
  hil: FootballMarketBreakdown | null;
  hilCondition: string | null;
  ttg: FootballTtgBreakdown | null;
  poisson: FootballPoissonModel | null;
  phaseC: FootballPhaseCModel | null;
  phaseD: FootballPhaseDModel | null;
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

export interface FootballMatchResultRow {
  matchId: string;
  matchDate: string;
  tournament: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  status: string;
}

export interface FootballFormMatch {
  date: string;
  opponent: string;
  score: string;
  venue: "主" | "客";
  outcome: "W" | "D" | "L";
}

export interface FootballTeamFormSummary {
  team: string;
  venue: "all" | "home" | "away";
  sampleSize: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  recent: FootballFormMatch[];
}

export interface FootballH2HMatch {
  date: string;
  homeTeam: string;
  awayTeam: string;
  score: string;
  relToFixtureHome: "home" | "draw" | "away";
}

export interface FootballH2HSummary {
  total: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  homeUnbeatenVsAway: number;
  matches: FootballH2HMatch[];
}

export interface FootballFundamentals {
  homeTeam: string;
  awayTeam: string;
  matchDate: string;
  homeForm: FootballTeamFormSummary;
  awayForm: FootballTeamFormSummary;
  homeAtHome: FootballTeamFormSummary;
  awayAtAway: FootballTeamFormSummary;
  h2h: FootballH2HSummary;
  narrative: string;
  injuriesNote: string;
  sampleTotal: number;
}

export interface FootballOddsSnapshotPayload {
  matchId: string;
  capturedAt: string;
  status: string;
  had: {
    odds: { home: number; draw: number; away: number };
    fair: FootballHadProbs;
    overround: number;
  } | null;
  hhaCondition: string | null;
  hilCondition: string | null;
  modelHad: FootballHadProbs | null;
  hha: {
    condition: string;
    odds: { home: number; draw: number; away: number };
    fair: FootballHadProbs;
    overround: number;
  } | null;
  hil: {
    condition: string;
    odds: { over: number; under: number };
    fair: { over: number; under: number };
    overround: number;
  } | null;
  modelHil: { over: number; under: number; line: number } | null;
}

export interface FootballOddsMovementLeg {
  key: "home" | "draw" | "away";
  label: string;
  openOdds: number | null;
  latestOdds: number | null;
  movePct: number | null;
  openImplied: number | null;
  latestImplied: number | null;
}

export interface FootballMarketEdgeLeg {
  key: "home" | "draw" | "away";
  label: string;
  odds: number;
  marketFair: number;
  modelProb: number | null;
  edgePp: number | null;
  rawImplied: number;
}

export interface FootballTwoWayMovementLeg {
  key: string;
  label: string;
  openOdds: number | null;
  latestOdds: number | null;
  movePct: number | null;
}

export interface FootballHilEdgeLeg {
  key: "over" | "under";
  label: string;
  odds: number;
  marketFair: number;
  modelProb: number | null;
  edgePp: number | null;
}

export interface FootballIntegritySignal {
  id: string;
  weight: number;
  text: string;
}

/** 盤面與賽果脫節指數（非假球法律認定） */
export interface FootballIntegrityAssessment {
  computed: boolean;
  score: number;
  level: "low" | "moderate" | "elevated" | "high";
  levelLabel: string;
  summary: string;
  signals: FootballIntegritySignal[];
  disclaimer: string;
}

export interface FootballMarketReport {
  matchId: string;
  openingAt: string | null;
  latestAt: string | null;
  snapshotCount: number;
  movement: FootballOddsMovementLeg[];
  edges: FootballMarketEdgeLeg[];
  hhaCondition: string | null;
  hhaMovement: FootballOddsMovementLeg[];
  hilCondition: string | null;
  hilMovement: FootballTwoWayMovementLeg[];
  hilEdges: FootballHilEdgeLeg[];
  overroundLatest: number | null;
  steamAlert: string | null;
  integrity: FootballIntegrityAssessment;
}

export interface FootballReviewResult {
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  actualScore: string;
  actualHome: number;
  actualAway: number;
  hadOutcome: "home" | "draw" | "away";
  integrity: FootballIntegrityAssessment | null;
  hits: FootballReviewHit[];
  hitRate: number;
  crsModelHit: boolean;
  summary: string;
  analyzedAt: string | null;
}

/** 過關單腿（每場取主客和最高公平概率選項） */
export interface FootballAccumulatorLeg {
  matchId: string;
  matchDate: string;
  kickOffTime: string;
  tournament: string;
  homeTeam: string;
  awayTeam: string;
  market: "HAD";
  selection: string;
  selectionKey: string;
  odds: number;
  fairProb: number;
  ev: number;
  reason?: string;
}

export interface FootballAccumulatorSlip {
  fold: number;
  label: string;
  legs: FootballAccumulatorLeg[];
  combinedOdds: number;
  jointFairProb: number;
}

export interface FootballAccumulatorResult {
  scannedAt: string;
  bettableCount: number;
  qualifiedCount: number;
  accaMinOdds: number;
  accaMinFairProb: number;
  /** 依 EV／公平概率排序的單場推介（最多 7 場） */
  topLegs: FootballAccumulatorLeg[];
  slips: FootballAccumulatorSlip[];
  disclaimer: string;
}