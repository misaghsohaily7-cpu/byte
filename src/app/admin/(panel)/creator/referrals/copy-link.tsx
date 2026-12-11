"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";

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
      <code className="min-w-0 flex-1 truncate rounded-base border-2 border-border bg-cream px-3 py-2 font-mono text-sm">
        {url}
      </code>
      <Button type="button" variant="ink" onClick={() => void copy()}>
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {copied ? "Copied" : "Copy link"}
      </Button>
      <Button asChild variant="outline">
        <a
          href={`https://www.instagram.com/`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Share on Instagram
        </a>
      </Button>
    </div>
  );
}
