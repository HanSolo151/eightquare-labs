"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

/** Full-screen dialog layer: Escape closes, focus stays inside and returns, the page behind holds still. */
export default function Overlay({ onClose, label, labelledBy, className, children }: {
  onClose: () => void;
  label?: string;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const layerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    layerRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      const layer = layerRef.current;
      if (!layer) return;
      if (event.key === "Escape") { event.stopPropagation(); onCloseRef.current(); return; }
      if (event.key !== "Tab") return;
      const items = [...layer.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.offsetParent !== null);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) { event.preventDefault(); return; }
      const inside = layer.contains(document.activeElement) && document.activeElement !== layer;
      if (event.shiftKey ? !inside || document.activeElement === first : document.activeElement === last || !layer.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      root.style.overflow = previous;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div ref={layerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} aria-labelledby={labelledBy}
      className={["overlay fixed inset-0 z-[1000] overflow-y-auto overscroll-contain bg-scrim p-3 !outline-none sm:p-6", className].filter(Boolean).join(" ")}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      {children}
    </div>,
    document.body,
  );
}
