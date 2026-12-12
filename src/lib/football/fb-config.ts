export interface FbConfig {
  /** 主客和：最低 EV（公平概率×賠率−1）才列入主推 */
  hadMinEv: number;
  hhaMinEv: number;
  hilMinEv: number;
  /** 最高可推薦賠率 */
  maxOdds: number;
  /** 1=優先市場隱含熱門，0=純看 EV */
  preferMarketFavorite: number;
  /** 即時刷新間隔（秒） */
  liveRefreshSec: number;
  /** 主客和：最低公平概率（過濾冷門長射） */
  hadMinFairProb: number;
  /** Poisson 波膽顯示場數 */
  crsTopN: number;
  /** 波膽模型概率門檻 */
  crsMinModelProb: number;
  crsMaxOdds: number;
  poissonMaxGoals: number;
  /** Dixon–Coles ρ（通常負值，拉高和局／低比分權重） */
  dcRho: number;
  /** 戰績 λ 最高混合權重（滿 5 場主場＋客場樣本時） */
  formBlendMax: number;
  /** 貝葉斯融合：市場 HAD 公平概率權重（其餘為 Dixon–Coles HAD） */
  bayesianMarketWeight: number;
  /** 1=主推 HAD 使用 Phase C 融合概率（樣本足夠時） */
  useFusedHadForPrimary: number;
  /** 主／客近況各至少幾場才推 HAD */
  minFormSamplesPerVenue: number;
  /** 融合 HAD 最高與次高至少差多少才推 */
  fusedHadMinEdge: number;
  /** 盤口與融合熱門相反時，融合峰值至少多少才視為衝突略過 */
  marketModelConflictMinPeak: number;
  /** 主客和 overround 上限（1.08 = 8%） */
  hadOverroundMax: number;
}

export const DEFAULT_FB_CONFIG: FbConfig = {
  hadMinEv: -0.15,
  hadMinFairProb: 0.28,
  hhaMinEv: -0.15,
  hilMinEv: -0.12,
  maxOdds: 12,
  preferMarketFavorite: 1,
  liveRefreshSec: 15,
  crsTopN: 5,
  crsMinModelProb: 0.06,
  crsMaxOdds: 80,
  poissonMaxGoals: 6,
  dcRho: -0.13,
  formBlendMax: 0.45,
  bayesianMarketWeight: 0.52,
  useFusedHadForPrimary: 1,
  minFormSamplesPerVenue: 3,
  fusedHadMinEdge: 0.07,
  marketModelConflictMinPeak: 0.32,
  hadOverroundMax: 1.11,
};

export const FB_CONFIG_STORAGE_KEY = "hkjc_fb_config";

export function mergeFbConfig(partial?: Partial<FbConfig> | null): FbConfig {
  if (!partial) return { ...DEFAULT_FB_CONFIG };
  return { ...DEFAULT_FB_CONFIG, ...partial };
}

export function loadFbConfigFromStorage(): FbConfig {
  if (typeof window === "undefined") return { ...DEFAULT_FB_CONFIG };
  try {
    const raw = localStorage.getItem(FB_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FB_CONFIG };
    return mergeFbConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_FB_CONFIG };
  }
}

export function saveFbConfigToStorage(config: FbConfig): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(FB_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export const FB_PARAM_META: Array<{
  key: keyof FbConfig;
  label: string;
  min: number;
  max: number;
  step: number;
  hint: string;
}> = [
  {
    key: "hadMinEv",
    label: "主客和最低 EV",
    min: -0.1,
    max: 0.15,
    step: 0.01,
    hint: "隱含概率去水後，EV=概率×賠率−1；達標才列入建議",
  },
  {
    key: "hadMinFairProb",
    label: "主客和最低公平概率",
    min: 0.25,
    max: 0.55,
    step: 0.01,
    hint: "過濾過分冷門的長射建議",
  },
  {
    key: "hhaMinEv",
    label: "讓球最低 EV",
    min: -0.1,
    max: 0.15,
    step: 0.01,
    hint: "主讓球盤（main line）",
  },
  {
    key: "hilMinEv",
    label: "大細最低 EV",
    min: -0.1,
    max: 0.15,
    step: 0.01,
    hint: "主線大細盤",
  },
  {
    key: "maxOdds",
    label: "最高推薦賠率",
    min: 3,
    max: 30,
    step: 1,
    hint: "超過此不主推（控風險）",
  },
  {
    key: "preferMarketFavorite",
    label: "偏好市場熱門",
    min: 0,
    max: 1,
    step: 1,
    hint: "1=同 EV 時優先隱含概率較高的一邊",
  },
  {
    key: "liveRefreshSec",
    label: "臨場刷新間隔",
    min: 5,
    max: 60,
    step: 5,
    hint: "分析頁自動更新賠率秒數",
  },
  {
    key: "crsTopN",
    label: "波膽推介數",
    min: 3,
    max: 10,
    step: 1,
    hint: "Poisson 模型取前 N 組波膽",
  },
  {
    key: "crsMinModelProb",
    label: "波膽最低模型概率",
    min: 0.03,
    max: 0.2,
    step: 0.01,
    hint: "低於此不列入波膽建議",
  },
  {
    key: "crsMaxOdds",
    label: "波膽最高賠率",
    min: 10,
    max: 200,
    step: 5,
    hint: "過長冷門波膽不推",
  },
  {
    key: "poissonMaxGoals",
    label: "Poisson 最大入球",
    min: 4,
    max: 8,
    step: 1,
    hint: "計算比分矩陣邊界",
  },
  {
    key: "dcRho",
    label: "Dixon–Coles ρ",
    min: -0.3,
    max: 0,
    step: 0.01,
    hint: "Phase C 低比分相關修正；越負和局權重越高",
  },
  {
    key: "formBlendMax",
    label: "戰績 λ 混合上限",
    min: 0,
    max: 0.8,
    step: 0.05,
    hint: "近況入球率對 λ 的最大權重",
  },
  {
    key: "bayesianMarketWeight",
    label: "融合時市場權重",
    min: 0.3,
    max: 0.8,
    step: 0.02,
    hint: "融合 HAD：市場公平% vs Dixon–Coles 模型",
  },
  {
    key: "useFusedHadForPrimary",
    label: "主推對齊融合 HAD",
    min: 0,
    max: 1,
    step: 1,
    hint: "1=樣本足夠時用 Phase C 融合定主客和主推",
  },
  {
    key: "minFormSamplesPerVenue",
    label: "HAD 最少戰績場數",
    min: 2,
    max: 8,
    step: 1,
    hint: "主隊主場＋客隊客場各至少幾場",
  },
  {
    key: "fusedHadMinEdge",
    label: "融合 HAD 最小差距",
    min: 0.04,
    max: 0.15,
    step: 0.01,
    hint: "融合方向最高與次高概率差",
  },
  {
    key: "marketModelConflictMinPeak",
    label: "盤模衝突峰值",
    min: 0.28,
    max: 0.45,
    step: 0.01,
    hint: "盤口與融合熱門相反且融合峰值達此才略過",
  },
  {
    key: "hadOverroundMax",
    label: "HAD overround 上限",
    min: 1.05,
    max: 1.15,
    step: 0.01,
    hint: "超過此不推主客和",
  },
];