"use client";

import { Download, RefreshCw, Share2, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type BuildVersion = {
  version?: string;
};

const versionKey = "senanglead-build-version";

function isStandaloneDisplay() {
  return window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isAndroidDevice() {
  return /android/i.test(navigator.userAgent);
}

async function readBuildVersion() {
  const response = await fetch(`/build-version.json?ts=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) return null;
  return response.json() as Promise<BuildVersion>;
}

export function PwaManager() {
  const pathname = usePathname();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstall, setShowInstall] = useState(false);
  const [showUpdate, setShowUpdate] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const isLogin = pathname === "/login";

  useEffect(() => {
    if (!("serviceWorker" in navigator) || window.location.protocol !== "https:" && window.location.hostname !== "localhost") {
      return;
    }

    navigator.serviceWorker.register("/sw.js").then((registration) => {
      registration.update().catch(() => undefined);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            setShowUpdate(true);
          }
        });
      });
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    async function checkVersion() {
      try {
        const latest = await readBuildVersion();
        if (!latest?.version) return;
        const current = window.localStorage.getItem(versionKey);
        if (!current) {
          window.localStorage.setItem(versionKey, latest.version);
          return;
        }
        if (current !== latest.version) {
          window.localStorage.setItem(versionKey, latest.version);
          setShowUpdate(true);
        }
      } catch {
        // Version checks are best-effort only.
      }
    }

    checkVersion();
    const timer = window.setInterval(checkVersion, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setIsIos(isIosDevice());
    setIsAndroid(isAndroidDevice());

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
      if (isLogin && !isStandaloneDisplay()) {
        setShowInstall(true);
      }
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  }, [isLogin]);

  useEffect(() => {
    if (!isLogin || isStandaloneDisplay()) {
      setShowInstall(false);
      return;
    }

    const timer = window.setTimeout(() => setShowInstall(true), 900);
    return () => window.clearTimeout(timer);
  }, [installPrompt, isLogin]);

  const installMessage = useMemo(() => {
    if (isIos) return "Open SenangLead in Safari, tap Share, then Add to Home Screen.";
    if (isAndroid) return installPrompt
      ? "Tap Install App to add SenangLead to your Android home screen."
      : "SenangLead can be installed from Android Chrome when the install prompt is ready.";
    return installPrompt
      ? "Tap Install App to add SenangLead to your desktop."
      : "SenangLead can be installed from Chrome or Edge when the install prompt is ready.";
  }, [installPrompt, isAndroid, isIos]);

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => undefined);
    setInstallPrompt(null);
    setShowInstall(false);
  }

  function dismissInstall() {
    setShowInstall(false);
  }

  function reloadForUpdate() {
    window.location.reload();
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[260] flex justify-center px-3">
      {showUpdate ? (
        <div className="alert pointer-events-auto max-w-md grid-cols-[auto_1fr_auto] border border-primary/30 bg-base-100 shadow-2xl">
          <RefreshCw size={18} className="text-primary" />
          <span className="text-sm font-medium">A new SenangLead version is available.</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={reloadForUpdate}>Reload</button>
        </div>
      ) : showInstall ? (
        <div className="alert pointer-events-auto max-w-md grid-cols-[auto_1fr_auto] border border-primary/30 bg-base-100 shadow-2xl">
          {isIos ? <Share2 size={18} className="text-primary" /> : <Download size={18} className="text-primary" />}
          <span className="text-sm font-medium">{installMessage}</span>
          <div className="flex items-center gap-1">
            {installPrompt ? (
              <button type="button" className="btn btn-primary btn-sm whitespace-nowrap" onClick={installApp}>
                Install App
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost btn-sm btn-circle" aria-label="Dismiss install prompt" onClick={dismissInstall}>
              <X size={15} />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
