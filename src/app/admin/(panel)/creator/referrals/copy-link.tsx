"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { useToast } from "@/hooks/use-toast";

/** CopyLink (I7) — copy the invite URL to the clipboard. */
export function CopyLink({ url }: { url: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast({ title: "Link copied" });
    } catch {
      toast({ title: "Copy failed", description: "Select and copy manually.", variant: "destructive" });
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 truncate border-2 border-ink bg-cream px-3 py-2 font-mono text-sm">
        {url}
      </code>
      <button
        type="button"
        onClick={() => void copy()}
        className="flex min-h-[44px] items-center gap-1.5 border-2 border-ink bg-ink px-4 font-mono text-xs font-bold uppercase tracking-widest text-cream hover:bg-ink-soft"
      >
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {copied ? "Copied" : "Copy link"}
      </button>
      <a
        href={`https://www.instagram.com/`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-[44px] items-center border-2 border-ink bg-surface px-4 font-mono text-xs font-bold uppercase tracking-widest hover:bg-surface-dim"
      >
        Share on Instagram
      </a>
    </div>
  );
}
