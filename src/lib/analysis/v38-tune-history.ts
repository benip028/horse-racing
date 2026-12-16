import {
  loadV38ConfigFromStorage,
  saveV38ConfigToStorage,
  type V38Config,
} from "./v38-config";
import { saveRuntimeV38Config } from "@/lib/settings/runtime-config-client";

export const V38_TUNE_HISTORY_KEY = "hkjc_v38_tune_history";
export const V38_TUNE_HISTORY_MAX = 30;

export type TuneHistorySource =
  | "manual"
  | "auto-tune"
  | "reset"
  | "preset"
  | "rollback";

export interface V38TuneChange {
  key: keyof V38Config;
  before: number;
  after: number;
  reason?: string;
}

export interface V38TuneHistoryEntry {
  id: string;
  timestamp: string;
  source: TuneHistorySource;
  label: string;
  /** 此版本還原後會套用的完整參數 */
  config: V38Config;
  changes?: V38TuneChange[];
}

export function configsEqual(a: V38Config, b: V38Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function diffV38Config(
  before: V38Config,
  after: V38Config,
): V38TuneChange[] {
  const changes: V38TuneChange[] = [];
  for (const key of Object.keys(before) as Array<keyof V38Config>) {
    if (Math.abs(before[key] - after[key]) >= 0.0001) {
      changes.push({ key, before: before[key], after: after[key] });
    }
  }
  return changes;
}

export function loadTuneHistory(): V38TuneHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(V38_TUNE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as V38TuneHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistTuneHistory(entries: V38TuneHistoryEntry[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    V38_TUNE_HISTORY_KEY,
    JSON.stringify(entries.slice(0, V38_TUNE_HISTORY_MAX)),
  );
}

export function appendTuneHistory(
  entry: Omit<V38TuneHistoryEntry, "id" | "timestamp"> & {
    id?: string;
    timestamp?: string;
  },
): V38TuneHistoryEntry {
  const full: V38TuneHistoryEntry = {
    id: entry.id ?? crypto.randomUUID(),
    timestamp: entry.timestamp ?? new Date().toISOString(),
    source: entry.source,
    label: entry.label,
    config: entry.config,
    changes: entry.changes,
  };

  const history = loadTuneHistory();
  const latest = history[0];
  if (latest && configsEqual(latest.config, full.config)) {
    return latest;
  }

  persistTuneHistory([full, ...history]);
  return full;
}

export function clearTuneHistory(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(V38_TUNE_HISTORY_KEY);
}

export interface ApplyV38ConfigOptions {
  source?: TuneHistorySource;
  label?: string;
  changes?: V38TuneChange[];
  /** 預設 true；設 false 僅儲存不寫入歷史 */
  recordHistory?: boolean;
  /** 手動調整時傳入編輯前的設定，避免已寫入 storage 後無法 diff */
  previousConfig?: V38Config;
}

/** 儲存參數並可選寫入調參歷史（歷史存的是「還原目標」完整設定） */
export function applyV38Config(
  next: V38Config,
  options?: ApplyV38ConfigOptions,
): void {
  const prev = options?.previousConfig ?? loadV38ConfigFromStorage();
  saveV38ConfigToStorage(next);
  if (typeof window !== "undefined") {
    void saveRuntimeV38Config(next).catch((err) => {
      console.error("[V3.8] 全站參數儲存失敗", err);
    });
  }

  if (options?.recordHistory === false) return;
  if (configsEqual(prev, next)) return;

  appendTuneHistory({
    source: options?.source ?? "manual",
    label: options?.label ?? "手動調整",
    config: next,
    changes: options?.changes ?? diffV38Config(prev, next),
  });
}

/** 還原至指定歷史版本 */
export function rollbackToTuneHistoryEntry(
  entryId: string,
): V38Config | null {
  const history = loadTuneHistory();
  const entry = history.find((h) => h.id === entryId);
  if (!entry) return null;

  const current = loadV38ConfigFromStorage();
  if (configsEqual(current, entry.config)) return entry.config;
  void saveRuntimeV38Config(entry.config).catch(() => {});

  saveV38ConfigToStorage(entry.config);
  appendTuneHistory({
    source: "rollback",
    label: `還原：${entry.label}`,
    config: entry.config,
    changes: diffV38Config(current, entry.config),
  });

  return entry.config;
}

export function sourceLabel(source: TuneHistorySource): string {
  switch (source) {
    case "manual":
      return "手動";
    case "auto-tune":
      return "自動調參";
    case "reset":
      return "還原預設";
    case "preset":
      return "覆盤預設";
    case "rollback":
      return "還原";
    default:
      return source;
  }
}
