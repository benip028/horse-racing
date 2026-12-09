import type { AutoTuneChange } from "./auto-tune";
import {
  DEFAULT_V38_CONFIG,
  V38_PARAM_META,
  type V38Config,
} from "./v38-config";

export type V38PresetId = "awt-meeting" | "live-steam";

const PRESET_LABELS: Record<V38PresetId, string> = {
  "awt-meeting": "AWT／泥地賽日（防冷＋前速）",
  "live-steam": "臨場追熱（被買權重）",
};

function clampParam(key: keyof V38Config, value: number): number {
  const meta = V38_PARAM_META.find((m) => m.key === key);
  const min = meta?.min ?? 0;
  const max = meta?.max ?? 2;
  return Math.min(max, Math.max(min, value));
}

function roundStep(key: keyof V38Config, value: number): number {
  const meta = V38_PARAM_META.find((m) => m.key === key);
  const step = meta?.step ?? 0.01;
  return Math.round(value / step) * step;
}

function paramLabel(key: keyof V38Config): string {
  return V38_PARAM_META.find((m) => m.key === key)?.label ?? key;
}

type Delta = { key: keyof V38Config; delta?: number; set?: number; reason: string };

const PRESET_DELTAS: Record<V38PresetId, Delta[]> = {
  "awt-meeting": [
    {
      key: "upsetClass5",
      delta: 0.08,
      reason: "五班 AWT 場冷門較多，提高爆冷係數",
    },
    {
      key: "tierceUpsetWeight",
      delta: 0.12,
      reason: "加重防冷三重彩權重",
    },
    { key: "longshotMin", delta: 0.02, reason: "提高冷門概率保底" },
    { key: "longshotMinLong", delta: 0.02, reason: "長途冷門保底（同卡沿用）" },
    {
      key: "straightFrontBoost",
      delta: 0.04,
      reason: "全天候／直路賽前速馬加成",
    },
    {
      key: "paceFastFront",
      delta: 0.04,
      reason: "快步速時前置馬加成",
    },
    {
      key: "formWeight",
      delta: -0.05,
      reason: "略降近況權重、略跟市場（AW 熱門常準）",
    },
    {
      key: "upsetWetDirtNewJockey",
      delta: 0.05,
      reason: "泥地濕慢＋新騎師爆冷預留",
    },
    {
      key: "upsetAwtExtra",
      delta: 0.03,
      reason: "泥地／AWT 四班以上額外爆冷",
    },
  ],
  "live-steam": [
    {
      key: "lateOddsFormWeight",
      delta: 0.06,
      reason: "臨場模式略跟市場",
    },
    {
      key: "tierceSteamPriority",
      delta: 0.08,
      reason: "三重彩被買馬優先",
    },
    {
      key: "oddsSteamBoost",
      delta: 0.04,
      reason: "賠率急降加成",
    },
    {
      key: "lateOddsSteamBoost",
      delta: 0.04,
      reason: "賽前急變被買加成",
    },
    {
      key: "lateSteamClusterMinConfidence",
      delta: -0.05,
      reason: "略易觸發被買集群提示",
    },
  ],
};

export function getV38PresetLabel(id: V38PresetId): string {
  return PRESET_LABELS[id];
}

export function applyV38Preset(
  current: V38Config = DEFAULT_V38_CONFIG,
  id: V38PresetId,
): { config: V38Config; changes: AutoTuneChange[] } {
  const config = { ...current };
  const changes: AutoTuneChange[] = [];

  for (const d of PRESET_DELTAS[id]) {
    const before = config[d.key];
    const raw =
      d.set != null
        ? d.set
        : before + (d.delta ?? 0);
    const after = roundStep(d.key, clampParam(d.key, raw));
    if (Math.abs(after - before) < 0.0001) continue;
    config[d.key] = after;
    changes.push({
      key: d.key,
      label: paramLabel(d.key),
      before,
      after,
      reason: d.reason,
    });
  }

  return { config, changes };
}