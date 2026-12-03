"use client";

import {
  DEFAULT_FB_CONFIG,
  FB_PARAM_META,
  saveFbConfigToStorage,
  type FbConfig,
} from "@/lib/football/fb-config";
import { useFbConfig } from "./useFbConfig";

export default function FootballSettingsPanel() {
  const [config, setConfig] = useFbConfig();

  function update(key: keyof FbConfig, value: number) {
    const next = { ...config, [key]: value };
    setConfig(next);
    saveFbConfigToStorage(next);
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-zinc-600">
        足球參數與賽馬 V3.8 <strong>完全分開</strong>，儲存在{" "}
        <code className="rounded bg-zinc-100 px-1">hkjc_fb_config</code>。
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {FB_PARAM_META.map((meta) => (
          <div
            key={meta.key}
            className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <label className="text-sm font-medium text-zinc-800">
                {meta.label}
              </label>
              <span className="rounded-lg bg-sky-100 px-2 py-0.5 text-sm font-bold text-sky-900">
                {config[meta.key]}
              </span>
            </div>
            <input
              type="range"
              min={meta.min}
              max={meta.max}
              step={meta.step}
              value={config[meta.key]}
              onChange={(e) => update(meta.key, Number(e.target.value))}
              className="mt-4 h-3 w-full accent-sky-600"
            />
            <p className="mt-2 text-xs text-zinc-500">{meta.hint}</p>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => {
          setConfig({ ...DEFAULT_FB_CONFIG });
          saveFbConfigToStorage({ ...DEFAULT_FB_CONFIG });
        }}
        className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        重置為預設
      </button>
    </div>
  );
}