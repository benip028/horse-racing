import { applyV38Preset } from "./v38-presets";
import { isDirtOrAllWeather } from "./race-context";
import {
  DEFAULT_V38_CONFIG,
  mergeV38Config,
  type V38Config,
} from "./v38-config";

/** 分析時依跑道覆寫的參數（不寫入 localStorage，避免草地場被全日泥地預設拖累） */
const AWT_TARGET = applyV38Preset(DEFAULT_V38_CONFIG, "awt-meeting").config;

const AWT_FLOOR_KEYS: (keyof V38Config)[] = [
  "upsetClass5",
  "tierceUpsetWeight",
  "longshotMin",
  "longshotMinLong",
  "straightFrontBoost",
  "paceFastFront",
  "upsetWetDirtNewJockey",
  "upsetAwtExtra",
];

const AWT_CEILING_KEYS: (keyof V38Config)[] = ["formWeight"];

function blendAwtFloor(base: V38Config, target: V38Config): V38Config {
  const out = { ...base };
  for (const k of AWT_FLOOR_KEYS) {
    out[k] = Math.max(base[k], target[k]);
  }
  for (const k of AWT_CEILING_KEYS) {
    out[k] = Math.min(base[k], target[k]);
  }
  return out;
}

/** 單場分析用：泥地／AWT 自動套建議下限；草地則收回泥地預設對滑桿的過度影響 */
export function resolveConfigForRace(
  user: Partial<V38Config> | null | undefined,
  surface: string,
): V38Config {
  const base = mergeV38Config(user);
  if (isDirtOrAllWeather(surface)) {
    return blendAwtFloor(base, AWT_TARGET);
  }
  return {
    ...base,
    formWeight: Math.max(base.formWeight, DEFAULT_V38_CONFIG.formWeight - 0.02),
    straightFrontBoost: Math.min(
      base.straightFrontBoost,
      DEFAULT_V38_CONFIG.straightFrontBoost + 0.02,
    ),
    paceFastFront: Math.min(
      base.paceFastFront,
      DEFAULT_V38_CONFIG.paceFastFront + 0.02,
    ),
  };
}