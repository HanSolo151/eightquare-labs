"use client";

import { useState, type RefObject } from "react";
import { toBlob } from "html-to-image";
import Button from "@/components/ui/Button";
import { trackClient } from "@/lib/analytics/client";

export type ShareArtifactType = "moment" | "signature" | "style_match" | "antysignature" | "autopsy";

export default function PngDownloadButton({ targetRef, artifactType, filename }: {
  targetRef: RefObject<HTMLElement | null>;
  artifactType: ShareArtifactType;
  filename: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    const target = targetRef.current;
    if (!target || busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await toBlob(target, { cacheBust: true, pixelRatio: 2, backgroundColor: "#f7f6f2" });
      if (!blob) throw new Error("Image export was empty.");
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      void trackClient("share.png_downloaded", { artifactType });
    } catch {
      setError("Could not create the PNG on this device. Try again after the image finishes loading.");
    } finally {
      setBusy(false);
    }
  }

  return <span className="inline-flex flex-col items-start gap-1">
    <Button type="button" variant="secondary" onClick={() => void download()} disabled={busy}>
      {busy ? "Preparing PNG…" : "Download PNG"}
    </Button>
    {error && <span role="status" className="max-w-52 text-[11px] text-flag">{error}</span>}
  </span>;
}
