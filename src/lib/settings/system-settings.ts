import { mergeV38Config, type V38Config } from "@/lib/analysis/v38-config";
import { mergeFbConfig, type FbConfig } from "@/lib/football/fb-config";
import { createServerClient } from "@/lib/supabase/server";
import type { CurrentMember } from "@/lib/auth/session";

export const SYSTEM_SETTING_V38 = "v38_config";
export const SYSTEM_SETTING_FB = "fb_config";

export async function loadSystemSettingPartial(
  key: string,
): Promise<Record<string, unknown> | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("app_system_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (error || !data?.value || typeof data.value !== "object") return null;
  return data.value as Record<string, unknown>;
}

export async function saveSystemSetting(
  key: string,
  value: Record<string, unknown>,
): Promise<void> {
  const supabase = createServerClient();
  if (!supabase) {
    throw new Error("Supabase 未設定，無法儲存全站參數");
  }

  const { error } = await supabase.from("app_system_settings").upsert(
    {
      key,
      value,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );

  if (error) throw new Error(error.message);
}

export async function getRuntimeV38Config(): Promise<V38Config> {
  const partial = await loadSystemSettingPartial(SYSTEM_SETTING_V38);
  if (!partial) return mergeV38Config(null);
  return mergeV38Config(partial as Partial<V38Config>);
}

export async function getRuntimeFbConfig(): Promise<FbConfig> {
  const partial = await loadSystemSettingPartial(SYSTEM_SETTING_FB);
  if (!partial) return mergeFbConfig(null);
  return mergeFbConfig(partial as Partial<FbConfig>);
}

export async function saveRuntimeV38Config(config: V38Config): Promise<void> {
  const merged = mergeV38Config(config);
  const patch: Partial<V38Config> = {};
  for (const key of Object.keys(merged) as Array<keyof V38Config>) {
    patch[key] = merged[key];
  }
  await saveSystemSetting(SYSTEM_SETTING_V38, patch as Record<string, unknown>);
}

export async function saveRuntimeFbConfig(config: FbConfig): Promise<void> {
  const merged = mergeFbConfig(config);
  await saveSystemSetting(
    SYSTEM_SETTING_FB,
    merged as unknown as Record<string, unknown>,
  );
}

export function isAdminMember(
  member: CurrentMember | { plan: string },
): boolean {
  return member.plan === "admin";
}

/** API：一律使用資料庫全站設定（忽略請求 body，防止會員竄改） */
export async function resolveV38ConfigForRequest(): Promise<V38Config> {
  return getRuntimeV38Config();
}

export async function resolveFbConfigForRequest(): Promise<FbConfig> {
  return getRuntimeFbConfig();
}