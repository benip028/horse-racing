"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_FB_CONFIG,
  loadFbConfigFromStorage,
  saveFbConfigToStorage,
  type FbConfig,
} from "@/lib/football/fb-config";

export function useFbConfig() {
  const [config, setConfig] = useState<FbConfig>(DEFAULT_FB_CONFIG);

  useEffect(() => {
    const merged = loadFbConfigFromStorage();
    setConfig(merged);
    saveFbConfigToStorage(merged);
  }, []);

  function persist(next: FbConfig) {
    setConfig(next);
    saveFbConfigToStorage(next);
  }

  return [config, persist] as const;
}