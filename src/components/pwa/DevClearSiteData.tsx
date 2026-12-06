"use client";

import { useEffect } from "react";

/** 開發模式：卸載 SW 並清本站快取，避免舊版五選單 JS 與分頁一直轉圈 */
export default function DevClearSiteData() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    void (async () => {
      try {
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  return null;
}