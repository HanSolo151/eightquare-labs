"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";

function intentUrl(kind: "x" | "whatsapp" | "reddit" | "linkedin", url: string, text: string): string {
  const payload = encodeURIComponent(`${text} ${url}`);
  switch (kind) {
    case "x": return `https://twitter.com/intent/tweet?text=${payload}`;
    case "whatsapp": return `https://wa.me/?text=${payload}`;
    case "reddit": return `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(text)}`;
    case "linkedin": return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
  }
}

const TARGETS = [
  { kind: "x" as const, label: "Post on X" },
  { kind: "whatsapp" as const, label: "WhatsApp" },
  { kind: "reddit" as const, label: "Reddit" },
  { kind: "linkedin" as const, label: "LinkedIn" },
];

export default function ShareButtons({ url, text }: { url: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      {TARGETS.map((target) => (
        <Button key={target.kind} type="button" variant="secondary" size="sm" href={intentUrl(target.kind, url, text)} target="_blank" rel="noopener noreferrer">
          {target.label}
        </Button>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          });
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </Button>
    </div>
  );
}
