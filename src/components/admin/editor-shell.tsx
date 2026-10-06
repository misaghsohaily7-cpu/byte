"use client";

/**
 * U — THE shared admin editor shell. ONE header, ONE URL convention
 * (?tab=), ONE tab system for Recipe / Article / Product editors.
 *
 *  - Breadcrumb "ADMIN / {TYPE} / [slug]" + entity title (FA)
 *  - PUBLISH controls (FA / EN / PUBLIC) — the ONLY publish UI in the
 *    editor; they POST { locale, action } to the EXISTING per-type publish
 *    API (no new endpoints, no repo changes)
 *  - save-status slot: "{SCOPE}: UNSAVED | ALL SAVED" — the wrapper feeds
 *    the ACTIVE tab's scope so the badge is never ambiguous
 *  - tab bar driven by ?tab=… — tab switches use window.history.replaceState
 *    (the App-Router shallow equivalent): linkable/bookmarkable, no server
 *    round-trip, and the mounted islands below NEVER unmount, so no
 *    input-reset regressions
 *
 * The shell owns NO entity state. Children = the active tab's island(s);
 * each island keeps its own save button / API / autosave.
 */

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, ExternalLink, Globe, LoaderCircle, Redo2, TriangleAlert, Undo2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { SlugChip } from "@/components/admin/field-affordances";
import { previewRecipeHref } from "@/lib/editor/preview-access";
import { SaveStatusIndicator } from "@/components/editor/save-status-indicator";
import type { SaveState } from "@/lib/editor/save-state";
import {
  blockerLabels,
  gatePublishAction,
  type PublishBlocker,
} from "@/lib/editor/publish-blockers";
import { undoKeyIntent } from "@/lib/editor/undo-stack";

export interface EditorTab {
  /** URL key (e.g. "family", "builder") */
  key: string;
  /** mono label (e.g. "FAMILY") */
  label: string;
  /** D2 — one-line bilingual description under the tab bar */
  descFa?: string;
  descEn?: string;
}

export interface EditorPublishState {
  published: boolean;
  statusFa: string;
  statusEn: string;
}

/**
 * Tab state bound to the ?tab= query param. `router.replace` would trigger
 * a full RSC re-render of the force-dynamic page; history.replaceState is
 * the documented shallow equivalent — same URL convention, zero island
 * remounts. Back/forward still sync via useSearchParams.
 */
export function useEditorTab(
  tabs: readonly string[],
  defaultTab?: string,
): { active: string; setTab: (key: string) => void } {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const requested = searchParams.get("tab") ?? "";

  /* The URL is read ONCE per mount (deep links, bookmarks and full
     remounts — back/forward included). In-session switches go through
     window.history.replaceState below, which never enters history, so
     no cross-navigation re-sync is needed and tabs never remount. */
  const [active, setActive] = useState(
    () =>
      (requested && tabs.includes(requested)
        ? requested
        : defaultTab ?? tabs[0]),
  );

  const setTab = useCallback(
    (key: string) => {
      setActive(key);
      window.history.replaceState(null, "", `${pathname}?tab=${key}`);
    },
    [pathname],
  );

  return { active, setTab };
}

const BREADCRUMB: Record<string, string> = {
  RECIPE: "recipes",
  ARTICLE: "articles",
  PRODUCT: "products",
};

export function EditorShell({
  type,
  slug,
  titleFa,
  tabs,
  activeTab,
  onTabChange,
  publish: initialPublish,
  publishApi,
  canPublish = true,
  entityId,
  statusScope,
  statusDirty,
  publishBlockers,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  undoLabel,
  saveState,
  onSaveRetry,
  children,
}: {
  type: "RECIPE" | "ARTICLE" | "PRODUCT";
  slug: string;
  /** entity title in Persian (FA is BYTE's editorial language) */
  titleFa: string;
  tabs: EditorTab[];
  activeTab: string;
  onTabChange: (key: string) => void;
  publish: EditorPublishState;
  publishApi: string;
  /** I2 — when false (influencer) the publish controls are replaced by a
   * "submit for approval" hint; the API also refuses non-panel publishers. */
  canPublish?: boolean;
  /** D2 — entity row id for the self-excluding slug chip */
  entityId?: string;
  /** label of the ACTIVE tab, e.g. "FAMILY" / "SEO" — keeps the badge unambiguous */
  statusScope: string;
  statusDirty: boolean;
  /**
   * Rail E1 — the recipe island reports its LIVE publish blockers (pure
   * calculatePublishBlockers) up here. While any exist, PUBLISH clicks
   * (FA / EN / ALL) are disabled and the blockers are shown in place;
   * UNPUBLISH stays possible — a live-but-incomplete recipe must remain
   * pullable. Articles/products leave this undefined → legacy behavior.
   */
  publishBlockers?: PublishBlocker[];
  /** Rail E4 — undo/redo verbs from the island bridge (absent for articles/products). */
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  /** label of the next undo target, shown as the Undo tooltip */
  undoLabel?: string | null;
  /** Rail E6 — the island's save lifecycle (undefined for articles/products). */
  saveState?: SaveState | null;
  /** Rail E6 — retry verb for the error state (bound on the island). */
  onSaveRetry?: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [publish, setPublish] = useState<EditorPublishState>(initialPublish);
  const [publishing, setPublishing] = useState<string | null>(null);

  async function doPublish(
    locale: "fa" | "en" | "all",
    action: "publish" | "unpublish",
  ) {
    if (publishing) return;
    setPublishing(`${locale}:${action}`);
    try {
      const res = await fetch(publishApi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        published?: boolean;
        statusFa?: string;
        statusEn?: string;
        error?: string;
      };
      if (!res.ok || data.error) throw new Error(data.error ?? String(res.status));
      setPublish({
        published: data.published ?? publish.published,
        statusFa: data.statusFa ?? publish.statusFa,
        statusEn: data.statusEn ?? publish.statusEn,
      });
      toast({
        title: action === "publish" ? "Published" : "Unpublished",
        description: `${type.toLowerCase()} ${slug} · ${locale.toUpperCase()} — public pages revalidated.`,
      });
      router.refresh();
    } catch {
      toast({
        title: "Publish failed",
        description: "The state was NOT changed — try again.",
        variant: "destructive",
      });
    } finally {
      setPublishing(null);
    }
  }

  const listHref = `/admin/${BREADCRUMB[type] ?? "content"}`;

  /* Rail E4 — Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z (or Ctrl+Y) drive the island's
     history. In the admin EDITOR this intentionally intercepts while a text
     field is focused (snapshot-level undo beats native text undo here — the
     editor's whole point is undoing a COMMITTED save). Only bound when the
     island actually registered a bridge. */
  useEffect(() => {
    if (!onUndo && !onRedo) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const intent = undoKeyIntent(event);
      if (!intent) return;
      if (intent === "undo" && onUndo) {
        event.preventDefault();
        onUndo();
      } else if (intent === "redo" && onRedo) {
        event.preventDefault();
        onRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onUndo, onRedo]);

  return (
    <div className="space-y-4" dir="ltr">
      {/* ── header ─────────────────────────────────────────────── */}
      <div className="border-2 border-ink bg-surface p-4 shadow-hard">
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Breadcrumb" className="font-mono text-[11px] font-bold uppercase tracking-widest text-ink-soft">
            <Link href="/admin" className="hover:text-ink">ADMIN</Link>
            <span aria-hidden> / </span>
            <Link href={listHref} className="hover:text-ink">{type}</Link>
            <span aria-hidden> / </span>
            <span className="text-ink" dir="ltr">{slug}</span>
            {/* D2 — availability check on EDIT pages too (excludes self) */}
            {entityId && (
              <SlugChip
                kind={(BREADCRUMB[type] ?? "content") as "recipes" | "articles" | "products"}
                slug={slug}
                excludeId={entityId}
                className="ms-2 align-middle"
              />
            )}
          </nav>
          {/* Rail E6 — continuous save lifecycle (idle/dirty/saving/saved/error) */}
          {saveState && (
            <span className="ml-auto flex items-center gap-2">
              <SaveStatusIndicator
                status={saveState.status}
                lastSavedAt={saveState.lastSavedAt}
                error={saveState.error}
                onRetry={onSaveRetry}
              />
            </span>
          )}
          {/* save-status slot — ACTIVE scope only (WHICH tab is dirty) */}
          <span
            className={cn(
              saveState ? "" : "ml-auto",
              "border-2 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest",
              statusDirty
                ? "border-mustard bg-mustard/20 text-crust"
                : "border-leaf-deep bg-leaf/10 text-leaf-deep",
            )}
          >
            {statusScope}: {statusDirty ? "UNSAVED" : "ALL SAVED"}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <h1 dir="rtl" className="font-display text-xl font-bold">
            {titleFa}
          </h1>

          {/* PUBLISH — lives ONLY here (islands carry no publish UI) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Rail E8 — open the DRAFT on the public chrome (new tab) */}
            {type === "RECIPE" && slug && (
              <a
                href={previewRecipeHref(slug)}
                target="_blank"
                rel="noopener noreferrer"
                title="Preview this recipe (current draft) in a new tab"
                className="pressable-sm flex min-h-[36px] items-center gap-1.5 border-2 border-ink bg-mustard px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                Preview
              </a>
            )}
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              publish:
            </span>
            {/* Rail E4 — Undo / Redo (toolbar). Disabled when the stack is
                empty; the Undo tooltip names the next action to reverse. */}
            {(onUndo || onRedo) && (
              <span className="mr-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUndo?.()}
                  disabled={!canUndo}
                  aria-label={canUndo && undoLabel ? `Undo: ${undoLabel}` : "Undo"}
                  title={canUndo && undoLabel ? `Undo: ${undoLabel}` : "Undo — nothing to undo"}
                  className="pressable-sm flex min-h-[36px] items-center gap-1 border-2 border-ink bg-surface px-2.5 font-mono text-[10px] font-bold uppercase tracking-widest disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden />
                  <span className="hidden md:inline">Undo</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRedo?.()}
                  disabled={!canRedo}
                  aria-label="Redo"
                  title={canRedo ? "Redo" : "Redo — nothing to redo"}
                  className="pressable-sm flex min-h-[36px] items-center gap-1 border-2 border-ink bg-surface px-2.5 font-mono text-[10px] font-bold uppercase tracking-widest disabled:opacity-40"
                >
                  <Redo2 className="h-3.5 w-3.5" aria-hidden />
                  <span className="hidden md:inline">Redo</span>
                </button>
              </span>
            )}
            {!canPublish ? (
              <span className="border-2 border-mustard bg-mustard/10 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-crust">
                submit for approval to publish
              </span>
            ) : (
            <>
            {(
              [
                ["fa", "FA", publish.statusFa === "published"],
                ["en", "EN", publish.statusEn === "published"],
              ] as Array<["fa" | "en", string, boolean]>
            ).map(([locale, label, on]) => {
              const action: "publish" | "unpublish" = on ? "unpublish" : "publish";
              const blocked = gatePublishAction(action, publishBlockers ?? []);
              return (
                <button
                  key={locale}
                  type="button"
                  onClick={() => void doPublish(locale, action)}
                  disabled={!!publishing || blocked}
                  aria-pressed={on}
                  aria-label={blocked ? `${label} publish blocked — ${blockerLabels(publishBlockers ?? []).join(", ")}` : undefined}
                  title={blocked ? blockerLabels(publishBlockers ?? []).join(" · ") : undefined}
                  className={cn(
                    "pressable-sm flex min-h-[36px] items-center border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest disabled:opacity-50",
                    on ? "bg-leaf text-surface hover:bg-leaf-deep" : "bg-surface hover:bg-surface-dim",
                  )}
                >
                  {on ? <Eye className="mr-1 inline h-3.5 w-3.5" /> : <EyeOff className="mr-1 inline h-3.5 w-3.5" />}
                  {label}
                </button>
              );
            })}
            {(() => {
              const action: "publish" | "unpublish" = publish.published ? "unpublish" : "publish";
              const blocked = gatePublishAction(action, publishBlockers ?? []);
              return (
                <button
                  type="button"
                  onClick={() => void doPublish("all", action)}
                  disabled={!!publishing || blocked}
                  aria-pressed={publish.published}
                  aria-label={blocked ? `publish blocked — ${blockerLabels(publishBlockers ?? []).join(", ")}` : undefined}
                  title={blocked ? blockerLabels(publishBlockers ?? []).join(" · ") : undefined}
                  className={cn(
                    "pressable-sm flex min-h-[36px] items-center border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest disabled:opacity-50",
                    publish.published ? "bg-brand text-surface hover:bg-brand-deep" : "bg-surface hover:bg-surface-dim",
                  )}
                >
                  {publishing ? <LoaderCircle className="mr-1 inline h-3.5 w-3.5 animate-spin" /> : <Globe className="mr-1 inline h-3.5 w-3.5" />}
                  {publish.published ? "PUBLIC" : "HIDDEN"}
                </button>
              );
            })()}
            </>
            )}
          </div>
        </div>
        {/* Rail E1 — the blocker list, the SAME oracle the standalone editor chips on */}
        {publishBlockers && publishBlockers.length > 0 && !publish.published && (
          <p className="mt-3 flex flex-wrap items-center gap-1.5 border-2 border-mustard bg-mustard/10 px-2 py-1 font-mono text-[10px] text-crust" role="status">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
            publish blocked: {blockerLabels(publishBlockers).join(" · ")}
          </p>
        )}
      </div>

      {/* ── tab bar (?tab= is the ONE URL convention) ──────────── */}
      <div className="flex gap-1 overflow-x-auto border-b-2 border-ink" role="tablist" aria-label="Editor sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={activeTab === t.key}
            onClick={() => onTabChange(t.key)}
            className={cn(
              "min-h-[40px] shrink-0 border-2 border-b-0 px-4 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors",
              activeTab === t.key
                ? "border-ink bg-ink text-cream"
                : "border-transparent text-ink-soft hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* D2 — one-line bilingual description of the ACTIVE tab */}
      {(() => {
        const t = tabs.find((x) => x.key === activeTab);
        if (!t?.descFa && !t?.descEn) return null;
        return (
          <p dir="rtl" className="-mt-2 font-mono text-[10px] leading-4 text-ink-soft">
            {t.descFa && <span>{t.descFa}</span>}
            {t.descFa && t.descEn && <span> / </span>}
            {t.descEn && (
              <span dir="ltr" className="uppercase tracking-wider">
                {t.descEn}
              </span>
            )}
          </p>
        );
      })()}

      {/* active tab's island(s) — mounted by the wrapper */}
      {children}
    </div>
  );
}
