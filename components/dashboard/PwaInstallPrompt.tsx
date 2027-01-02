"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Button from "@/components/ui/Button";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function subscribeDisplayMode(onChange: () => void) {
  const query = window.matchMedia("(display-mode: standalone)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function getDisplayMode() {
  return window.matchMedia("(display-mode: standalone)").matches
    || ("standalone" in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true);
}

function getIosDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export default function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const standalone = useSyncExternalStore(subscribeDisplayMode, getDisplayMode, () => false);
  const iosDevice = useSyncExternalStore(() => () => {}, getIosDevice, () => false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void navigator.serviceWorker?.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error: unknown) => {
      console.warn("PWA offline assets could not be registered:", error);
    });

    const handleInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleInstall);
  }, []);

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallEvent(null);
    if (choice.outcome === "accepted") {
      setMessage("EightSquare is installed on this device.");
    }
  }

  if (standalone) return message ? <p role="status" className="text-[11px] text-baize">{message}</p> : null;
  if (installEvent) return <Button type="button" size="sm" variant="secondary" onClick={() => void install()}>Install EightSquare</Button>;
  if (iosDevice && !standalone) return <p className="max-w-sm text-[10px] leading-4 text-ink-3">Add to Home Screen: tap Share, then choose “Add to Home Screen.”</p>;
  return null;
}

