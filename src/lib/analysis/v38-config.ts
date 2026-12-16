export interface V38Config {
  /** 近況 vs 賠率先驗 的權重（近況） */
  formWeight: number;
  /** 冷門最低概率（短途/一哩） */
  longshotMin: number;
  /** 冷門最低概率（長途） */
  longshotMinLong: number;
  /** 外檔大熱折讓（draw≥11 且 ≤10倍） */
  outerHotPenalty: number;
  /** 馬房主將加成 */
  stableMain: number;
  /** 馬房盾牌折讓 */
  stableShield: number;
  /** 快步速 + 前速馬 */
  paceFastFront: number;
  /** 慢步速 + 後上馬 */
  paceSlowBack: number;
  /** 內檔偏差加成 */
  drawBiasInner: number;
  /** 外檔偏差加成 */
  drawBiasOuter: number;
  /** 中檔偏差加成 */
  drawBiasMid: number;
  /** 外檔最低概率 — 短途 */
  minOuterSprint: number;
  /** 外檔最低概率 — 一哩 */
  minOuterMile: number;
  /** 外檔最低概率 — 長途 */
  minOuterLong: number;
  /** A 級門檻 */
  gradeA: number;
  /** B 級門檻 */
  gradeB: number;
  /** C 級門檻 */
  gradeC: number;
  /** 騎練組合 top3 加成 */
  jockeyTrainerBoost: number;
  /** 同程同場好表現加成 */
  sameCourseBoost: number;
  /** 評分優勢加成 */
  ratingBoost: number;
  /** 賠率急降（被買）加成 */
  oddsSteamBoost: number;
  /** 賠率急升（飛車）折讓 */
  oddsDriftPenalty: number;
  /** 分段快步速後上加成 */
  sectionalBackBoost: number;
  /** 賽前急變：被買偵測門檻（賠率跌幅比例） */
  lateOddsSteamThreshold: number;
  /** 賽前急變：被買加成（覆蓋 oddsSteamBoost） */
  lateOddsSteamBoost: number;
  /** 三重彩：被買馬優先權 0–1 */
  tierceSteamPriority: number;
  /** 直路賽：檔位偏差保留比例（0.35 ≈ 檔位影響大幅降低） */
  straightDrawWeight: number;
  /** 直路賽：前速馬加成 */
  straightFrontBoost: number;
  /** 新馬/平磅賽 爆冷倍率 */
  upsetGriffin: number;
  /** 第二班讓磅 爆冷倍率 */
  upsetClass2: number;
  /** 第五班讓磅 爆冷倍率 */
  upsetClass5: number;
  /** 五班+泥地濕慢+新騎師 爆冷倍率 */
  upsetWetDirtNewJockey: number;
  /** 泥地／AWT 且四班或以上 額外爆冷倍率 */
  upsetAwtExtra: number;
  /** 高爆冷場次：防冷三重彩權重 0–1 */
  tierceUpsetWeight: number;
  /** 臨場模式：近況權重（覆蓋 formWeight） */
  lateOddsFormWeight: number;
  /** 被買集群：最少馬匹數 */
  lateSteamClusterMinHorses: number;
  /** 被買集群：跌幅門檻（比例） */
  lateSteamClusterDropPct: number;
  /** 被買集群：回看窗口（分鐘） */
  lateSteamClusterWindowMin: number;
  /** 被買速度：短期窗口（秒，通常 60） */
  lateSteamVelocityWindowSec: number;
  /** 被買速度：短期跌幅權重 0–1 */
  lateSteamVelocityWeight: number;
  /** 被買集群：須在概率排名前 N */
  lateSteamClusterProbRank: number;
  /** 被買集群：覆蓋主推的最低信心 0–1 */
  lateSteamClusterMinConfidence: number;
  /** 被買集群：達標時是否自動取代主推（0=否 1=是） */
  lateSteamClusterAutoOverride: number;
  /** 吸資高風險：概率折讓乘數（1=不折讓） */
  fundDecoyProbPenalty: number;
  /** 四連環：高吸資風險馬不當膽（0=關 1=開） */
  fundDecoyBlockQuartetBanker: number;
  /** 吸資偵測：最後幾秒獨贏窗口（秒） */
  fundDecoyFinalSecWindow: number;
  /** 吸資偵測：最後窗口權重（加大可抓臨場回升） */
  fundDecoyFinalMinuteWeight: number;
  fundDecoyWatchScore: number;
  fundDecoyHighScore: number;
  /** 高吸資時是否重排三重彩（剔除單匹熱頭位） */
  fundDecoyDemoteTierceHead: number;
  /** 即時刷新間隔（秒）— 一般 */
  preRaceRefreshSecNormal: number;
  /** 即時刷新間隔（秒）— 開跑前 5 分鐘 */
  preRaceRefreshSecFinal: number;
  /** 即時刷新間隔（秒）— 開跑前 2 分鐘 */
  preRaceRefreshSecUrgent: number;
}

export const DEFAULT_V38_CONFIG: V38Config = {
  formWeight: 0.47,
  longshotMin: 0.08,
  longshotMinLong: 0.12,
  outerHotPenalty: 0.5,
  stableMain: 1.12,
  stableShield: 0.92,
  paceFastFront: 1.1,
  paceSlowBack: 1.15,
  drawBiasInner: 1.15,
  drawBiasOuter: 1.15,
  drawBiasMid: 1.1,
  minOuterSprint: 0.14,
  minOuterMile: 0.1,
  minOuterLong: 0.12,
  gradeA: 0.4,
  gradeB: 0.2,
  gradeC: 0.1,
  jockeyTrainerBoost: 1.1,
  sameCourseBoost: 1.08,
  ratingBoost: 1.05,
  oddsSteamBoost: 1.12,
  oddsDriftPenalty: 0.88,
  sectionalBackBoost: 1.1,
  lateOddsSteamThreshold: 0.08,
  lateOddsSteamBoost: 1.28,
  tierceSteamPriority: 0.5,
  straightDrawWeight: 0.35,
  straightFrontBoost: 1.18,
  upsetGriffin: 1.15,
  upsetClass2: 1.1,
  upsetClass5: 1.2,
  upsetWetDirtNewJockey: 1.25,
  upsetAwtExtra: 1.1,
  tierceUpsetWeight: 0.52,
  lateOddsFormWeight: 0.42,
  lateSteamClusterMinHorses: 3,
  lateSteamClusterDropPct: 0.08,
  lateSteamClusterWindowMin: 5,
  lateSteamVelocityWindowSec: 60,
  lateSteamVelocityWeight: 0.6,
  lateSteamClusterProbRank: 8,
  lateSteamClusterMinConfidence: 0.75,
  lateSteamClusterAutoOverride: 0,
  fundDecoyProbPenalty: 0.9,
  fundDecoyBlockQuartetBanker: 1,
  fundDecoyFinalSecWindow: 60,
  fundDecoyFinalMinuteWeight: 1.25,
  fundDecoyWatchScore: 25,
  fundDecoyHighScore: 50,
  fundDecoyDemoteTierceHead: 1,
  preRaceRefreshSecNormal: 10,
  preRaceRefreshSecFinal: 5,
  preRaceRefreshSecUrgent: 3,
};

export const V38_CONFIG_STORAGE_KEY = "hkjc_v38_config";

export function mergeV38Config(partial?: Partial<V38Config> | null): V38Config {
  if (!partial) return { ...DEFAULT_V38_CONFIG };
  return { ...DEFAULT_V38_CONFIG, ...partial };
}

let runtimeV38Cache: V38Config = { ...DEFAULT_V38_CONFIG };

export function setRuntimeV38Cache(config: V38Config): void {
  runtimeV38Cache = mergeV38Config(config);
}

/** 瀏覽器端：全站參數快取（來源為 /api/settings/runtime，非會員 local 覆寫） */
export function loadV38ConfigFromStorage(): V38Config {
  return { ...runtimeV38Cache };
}

/** @deprecated 請用 saveRuntimeV38Config（admin API）；保留供舊碼同步快取 */
export function saveV38ConfigToStorage(config: V38Config): void {
  setRuntimeV38Cache(config);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("hkjc-v38-config-updated"));
  }
}

export const V38_PARAM_META: Array<{
  key: keyof V38Config;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: "%" | "x" | "ratio";
  hint: string;
}> = [
  {
    key: "formWeight",
    label: "近況權重",
    min: 0.2,
    max: 0.8,
    step: 0.05,
    unit: "ratio",
    hint: "越高越看重近6仗，越低越看重賠率",
  },
  {
    key: "longshotMin",
    label: "冷門最低概率",
    min: 0.03,
    max: 0.15,
    step: 0.01,
    unit: "%",
    hint: "≥20倍冷門的保底概率（短途/一哩）",
  },
  {
    key: "longshotMinLong",
    label: "冷門最低（長途）",
    min: 0.05,
    max: 0.2,
    step: 0.01,
    unit: "%",
    hint: "長途賽 ≥20倍冷門保底",
  },
  {
    key: "outerHotPenalty",
    label: "外檔大熱折讓",
    min: 0.3,
    max: 1.0,
    step: 0.05,
    unit: "x",
    hint: "外檔(≥11)大熱(≤10倍)乘數，越低折讓越大",
  },
  {
    key: "stableMain",
    label: "馬房主將加成",
    min: 1.0,
    max: 1.3,
    step: 0.02,
    unit: "x",
    hint: "同場主將馬概率乘數",
  },
  {
    key: "stableShield",
    label: "馬房盾牌折讓",
    min: 0.7,
    max: 1.0,
    step: 0.02,
    unit: "x",
    hint: "放頭馬概率乘數",
  },
  {
    key: "paceFastFront",
    label: "快步速+前速",
    min: 1.0,
    max: 1.3,
    step: 0.05,
    unit: "x",
    hint: "快步速下前速馬加成",
  },
  {
    key: "paceSlowBack",
    label: "慢步速+後上",
    min: 1.0,
    max: 1.3,
    step: 0.05,
    unit: "x",
    hint: "慢步速下後上馬加成",
  },
  {
    key: "drawBiasInner",
    label: "內檔偏差加成",
    min: 1.0,
    max: 1.3,
    step: 0.05,
    unit: "x",
    hint: "跑道判為內檔有利時",
  },
  {
    key: "drawBiasOuter",
    label: "外檔偏差加成",
    min: 1.0,
    max: 1.3,
    step: 0.05,
    unit: "x",
    hint: "跑道判為外檔有利時",
  },
  {
    key: "drawBiasMid",
    label: "中檔偏差加成",
    min: 1.0,
    max: 1.3,
    step: 0.05,
    unit: "x",
    hint: "中檔馬匹偏差加成",
  },
  {
    key: "minOuterSprint",
    label: "外檔保底（短途）",
    min: 0.04,
    max: 0.2,
    step: 0.01,
    unit: "%",
    hint: "短途外檔(≥8)最低概率",
  },
  {
    key: "minOuterMile",
    label: "外檔保底（一哩）",
    min: 0.04,
    max: 0.2,
    step: 0.01,
    unit: "%",
    hint: "一哩外檔最低概率",
  },
  {
    key: "minOuterLong",
    label: "外檔保底（長途）",
    min: 0.04,
    max: 0.2,
    step: 0.01,
    unit: "%",
    hint: "長途外檔最低概率",
  },
  {
    key: "gradeA",
    label: "A級門檻",
    min: 0.3,
    max: 0.55,
    step: 0.01,
    unit: "%",
    hint: "概率 ≥ 此值為 A",
  },
  {
    key: "gradeB",
    label: "B級門檻",
    min: 0.15,
    max: 0.35,
    step: 0.01,
    unit: "%",
    hint: "概率 ≥ 此值為 B",
  },
  {
    key: "gradeC",
    label: "C級門檻",
    min: 0.05,
    max: 0.2,
    step: 0.01,
    unit: "%",
    hint: "概率 ≥ 此值為 C",
  },
  {
    key: "jockeyTrainerBoost",
    label: "騎練組合加成",
    min: 1.0,
    max: 1.3,
    step: 0.02,
    unit: "x",
    hint: "騎師+練馬師 top3 組合概率乘數",
  },
  {
    key: "sameCourseBoost",
    label: "同程同場加成",
    min: 1.0,
    max: 1.25,
    step: 0.02,
    unit: "x",
    hint: "同場同途程近期好表現加成",
  },
  {
    key: "ratingBoost",
    label: "評分優勢加成",
    min: 1.0,
    max: 1.2,
    step: 0.02,
    unit: "x",
    hint: "評分高於同場平均時加成",
  },
  {
    key: "oddsSteamBoost",
    label: "賠率急降加成",
    min: 1.0,
    max: 1.25,
    step: 0.02,
    unit: "x",
    hint: "賽前賠率被買落（steam）加成",
  },
  {
    key: "oddsDriftPenalty",
    label: "賠率急升折讓",
    min: 0.7,
    max: 1.0,
    step: 0.02,
    unit: "x",
    hint: "賽前賠率飛車（drift）折讓乘數",
  },
  {
    key: "sectionalBackBoost",
    label: "分段後上加成",
    min: 1.0,
    max: 1.3,
    step: 0.02,
    unit: "x",
    hint: "分段快步速下後上馬加成",
  },
  {
    key: "lateOddsSteamThreshold",
    label: "賽前被買門檻",
    min: 0.05,
    max: 0.25,
    step: 0.01,
    unit: "%",
    hint: "開跑前賠率跌幅達此比例視為被買（越低越敏感）",
  },
  {
    key: "lateOddsSteamBoost",
    label: "賽前被買加成",
    min: 1.0,
    max: 1.35,
    step: 0.02,
    unit: "x",
    hint: "開跑前1分鐘刷新模式下的被買馬概率加成",
  },
  {
    key: "tierceSteamPriority",
    label: "三重彩被買優先",
    min: 0,
    max: 0.8,
    step: 0.05,
    unit: "ratio",
    hint: "被買馬在三重彩排序中的優先權重（越高越跟市）",
  },
  {
    key: "straightDrawWeight",
    label: "直路檔位權重",
    min: 0.1,
    max: 0.8,
    step: 0.05,
    unit: "ratio",
    hint: "直路賽保留多少檔位偏差（越低檔位越中性）",
  },
  {
    key: "straightFrontBoost",
    label: "直路前速加成",
    min: 1.0,
    max: 1.35,
    step: 0.02,
    unit: "x",
    hint: "直路賽前速/前置馬概率加成",
  },
  {
    key: "upsetGriffin",
    label: "新馬賽爆冷倍率",
    min: 1.0,
    max: 1.35,
    step: 0.01,
    unit: "x",
    hint: "新馬/少仗場次冷門保底倍率",
  },
  {
    key: "upsetClass2",
    label: "二班爆冷倍率",
    min: 1.0,
    max: 1.25,
    step: 0.01,
    unit: "x",
    hint: "第二班讓磅賽冷門保底倍率",
  },
  {
    key: "upsetClass5",
    label: "五班爆冷倍率",
    min: 1.0,
    max: 1.35,
    step: 0.01,
    unit: "x",
    hint: "第五班讓磅賽冷門保底倍率",
  },
  {
    key: "upsetWetDirtNewJockey",
    label: "五班泥地濕慢倍率",
    min: 1.0,
    max: 1.4,
    step: 0.01,
    unit: "x",
    hint: "五班+泥地/AWT+濕慢+新騎師組合",
  },
  {
    key: "upsetAwtExtra",
    label: "泥地 AWT 額外爆冷",
    min: 1.0,
    max: 1.25,
    step: 0.01,
    unit: "x",
    hint: "全天候／泥地且第四班或以上，疊加爆冷係數",
  },
  {
    key: "tierceUpsetWeight",
    label: "防冷三重彩權重",
    min: 0,
    max: 1,
    step: 0.05,
    unit: "ratio",
    hint: "高爆冷場次防冷組合的優先權重",
  },
  {
    key: "lateOddsFormWeight",
    label: "臨場近況權重",
    min: 0.2,
    max: 0.7,
    step: 0.05,
    unit: "ratio",
    hint: "開跑前即時刷新模式下的近況權重（越低越跟市）",
  },
  {
    key: "lateSteamClusterMinHorses",
    label: "被買集群最少馬",
    min: 2,
    max: 5,
    step: 1,
    unit: "ratio",
    hint: "同步被買幾匹才觸發集群三重彩",
  },
  {
    key: "lateSteamClusterDropPct",
    label: "被買集群跌幅",
    min: 0.04,
    max: 0.2,
    step: 0.01,
    unit: "%",
    hint: "窗口內綜合跌幅達此比例視為被買",
  },
  {
    key: "lateSteamClusterWindowMin",
    label: "被買回看窗口",
    min: 2,
    max: 15,
    step: 1,
    unit: "ratio",
    hint: "回看幾分鐘內的賠率變動（分鐘）",
  },
  {
    key: "lateSteamVelocityWindowSec",
    label: "被買速度窗口",
    min: 30,
    max: 180,
    step: 10,
    unit: "ratio",
    hint: "短期急跌偵測窗口（秒）",
  },
  {
    key: "lateSteamVelocityWeight",
    label: "短期跌幅權重",
    min: 0.3,
    max: 0.9,
    step: 0.05,
    unit: "ratio",
    hint: "60秒跌幅 vs 窗口跌幅的混合權重",
  },
  {
    key: "lateSteamClusterProbRank",
    label: "集群概率排名",
    min: 4,
    max: 12,
    step: 1,
    unit: "ratio",
    hint: "被買馬須在評分排名前 N 才納入集群",
  },
  {
    key: "lateSteamClusterMinConfidence",
    label: "集群覆蓋信心",
    min: 0.5,
    max: 1,
    step: 0.05,
    unit: "ratio",
    hint: "達此信心且開啟「自動覆蓋主推」時，才以被買集群取代主推",
  },
  {
    key: "lateSteamClusterAutoOverride",
    label: "被買集群自動覆蓋主推",
    min: 0,
    max: 1,
    step: 1,
    unit: "ratio",
    hint: "1=臨場達標時直接改主推；0=只顯示被買建議、保留模型主推",
  },
  {
    key: "fundDecoyProbPenalty",
    label: "吸資高風險概率折讓",
    min: 0.75,
    max: 1,
    step: 0.01,
    unit: "ratio",
    hint: "標記高吸資馬後，概率乘以此值（1=不折讓）",
  },
  {
    key: "fundDecoyBlockQuartetBanker",
    label: "四連環避開吸資膽",
    min: 0,
    max: 1,
    step: 1,
    unit: "ratio",
    hint: "1=高吸資馬不當四連環雙膽，原頭馬改入腳池",
  },
  {
    key: "fundDecoyFinalSecWindow",
    label: "吸資最後窗口（秒）",
    min: 30,
    max: 180,
    step: 15,
    unit: "x",
    hint: "開跑前此秒數內獨贏變化，用於抓臨場回升假熱",
  },
  {
    key: "fundDecoyFinalMinuteWeight",
    label: "最後窗口權重",
    min: 0.5,
    max: 2,
    step: 0.05,
    unit: "ratio",
    hint: "愈大愈重視開跑前最後一段賠率",
  },
  {
    key: "fundDecoyWatchScore",
    label: "吸資觀察門檻",
    min: 10,
    max: 40,
    step: 1,
    unit: "x",
    hint: "分數達此為「中」",
  },
  {
    key: "fundDecoyHighScore",
    label: "吸資高風險門檻",
    min: 35,
    max: 80,
    step: 1,
    unit: "x",
    hint: "分數達此為「高」",
  },
  {
    key: "fundDecoyDemoteTierceHead",
    label: "吸資降三重彩頭位",
    min: 0,
    max: 1,
    step: 1,
    unit: "ratio",
    hint: "1=頭馬高吸資時重排主推（保留開跑前首推紀錄）",
  },
  {
    key: "preRaceRefreshSecNormal",
    label: "刷新間隔（一般）",
    min: 5,
    max: 60,
    step: 5,
    unit: "ratio",
    hint: "即時賠率自動刷新秒數",
  },
  {
    key: "preRaceRefreshSecFinal",
    label: "刷新間隔（T-5min）",
    min: 3,
    max: 30,
    step: 1,
    unit: "ratio",
    hint: "開跑前 5 分鐘內刷新秒數",
  },
  {
    key: "preRaceRefreshSecUrgent",
    label: "刷新間隔（T-2min）",
    min: 2,
    max: 15,
    step: 1,
    unit: "ratio",
    hint: "開跑前 2 分鐘內刷新秒數",
  },
];
