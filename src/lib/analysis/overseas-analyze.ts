import { mergeV38Config, type V38Config } from "./v38-config";

/** Phase A：海外轉播 — 偏重 HKJC 賠率，近況／同程數據有限 */
export function mergeOverseasV38Config(
  user?: Partial<V38Config> | null,
): Partial<V38Config> {
  const base = mergeV38Config(user);
  return {
    ...user,
    formWeight: Math.min(base.formWeight, 0.38),
    longshotMin: Math.max(base.longshotMin, 0.06),
    tierceUpsetWeight: Math.max(base.tierceUpsetWeight, 0.35),
  };
}

export const OVERSEAS_CALIBRATION_HINT =
  "海外 Phase A：以馬會 pmPools 獨贏為主（S1 完整排位 API 常受限）；馬名可能顯示為編號，宜對照 bet.hkjc；未接入日本深度戰績。";