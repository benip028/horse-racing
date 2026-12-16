"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_FB_CONFIG,
  loadFbConfigFromStorage,
  saveFbConfigToStorage,
  type FbConfig,
} from "@/lib/football/fb-config";
import { fetchRuntimeSettings } from "@/lib/settings/runtime-config-client";
import { useMemberPlan } from "@/components/auth/useMemberPlan";
import { saveRuntimeFbConfig } from "@/lib/settings/runtime-config-client";

export function useFbConfig() {
  const [config, setConfig] = useState<FbConfig>(DEFAULT_FB_CONFIG);
  const { isAdmin } = useMemberPlan();

  useEffect(() => {
    let cancelled = false;
    void fetchRuntimeSettings().then((data) => {
      if (cancelled || !data) return;
      saveFbConfigToStorage(data.fb);
      setConfig(data.fb);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function persist(next: FbConfig) {
    setConfig(next);
    saveFbConfigToStorage(next);
    if (isAdmin) {
      void saveRuntimeFbConfig(next).catch((err) => {
        console.error("[足球參數] 全站儲存失敗", err);
      });
    }
  }

  return [config, persist] as const;
}