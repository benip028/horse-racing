"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "hkjc_pwa_install_dismissed";

export default function RegisterPwa() {
  const [showIosHint, setShowIosHint] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    void navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((err) => console.warn("[PWA] SW register failed", err));

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (isStandalone) return;

    const dismissed = localStorage.getItem(DISMISS_KEY) === "1";

    const isIos =
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !(window as Window & { MSStream?: unknown }).MSStream;

    if (isIos && !dismissed) {
      setShowIosHint(true);
    }

    function onBip(e: Event) {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      if (!dismissed) setShowInstall(true);
    }

    window.addEventListener("beforeinstallprompt", onBip);
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  async function handleInstall() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setShowInstall(false);
  }

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, "1");
    setShowIosHint(false);
    setShowInstall(false);
  }

  if (!showIosHint && !showInstall) return null;

  return (
    <div className="fixed bottom-20 left-3 right-3 z-50 mx-auto max-w-md lg:bottom-6 lg:left-auto lg:right-6">
      <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-lg ring-1 ring-black/5">
        <p className="text-sm font-semibold text-zinc-900">安裝成 App（PWA）</p>
        {showInstall && deferred ? (
          <p className="mt-1 text-xs text-zinc-600">
            可加到主畫面，像原生 App 全螢幕使用（分析、足球資料）。
          </p>
        ) : (
          <p className="mt-1 text-xs text-zinc-600">
            iPhone／iPad：在 Safari 按「分享」→「加入主畫面」。
          </p>
        )}
        <div className="mt-3 flex gap-2">
          {showInstall && deferred && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"
            >
              安裝
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-700"
          >
            稍後
          </button>
        </div>
      </div>
    </div>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}