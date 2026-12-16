import type { V38Config } from "@/lib/analysis/v38-config";
import type { FbConfig } from "@/lib/football/fb-config";

export type RuntimeSettingsResponse = {
  v38: V38Config;
  fb: FbConfig;
};

export async function fetchRuntimeSettings(): Promise<RuntimeSettingsResponse | null> {
  try {
    const res = await fetch("/api/settings/runtime", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as RuntimeSettingsResponse;
  } catch {
    return null;
  }
}

export async function saveRuntimeV38Config(config: V38Config): Promise<void> {
  const res = await fetch("/api/admin/settings/runtime", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ v38: config }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      (data as { error?: string }).error ?? "儲存全站 V3.8 參數失敗",
    );
  }
}

export async function saveRuntimeFbConfig(config: FbConfig): Promise<void> {
  const res = await fetch("/api/admin/settings/runtime", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fb: config }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      (data as { error?: string }).error ?? "儲存全站足球參數失敗",
    );
  }
}