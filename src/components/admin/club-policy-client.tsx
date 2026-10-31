"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock3, Eye, History, LockKeyhole, Save, ShieldCheck } from "lucide-react";
import type { ClubFeaturePolicy, ClubPolicy, ClubPolicyConfig, ClubTier } from "@/lib/club-policy";
import { Input } from "@/components/ui/input";
import { RetroButton } from "@/components/retro/retro-button";
import { cn } from "@/lib/utils";

type CatalogItem = { key: string; type: "tool" | "feature"; nameFa: string; nameEn: string; vertical: string; category: string; status: string };
type Bundle = {
  current: ClubPolicy;
  draft: ClubPolicy | null;
  invalidStoredPolicy: boolean;
  source: "defaults" | "database";
  catalog: CatalogItem[];
  history: Array<{ id: string; revision: number; actorId: string | null; createdAt: string }>;
  plans: Array<{ id: string; slug: string; nameFa: string; nameEn: string; accessLevel: string; interval: string; priceAmount: number; currency: string; isActive: boolean }>;
  readiness: { clubDossiers: number; proDossiers: number; freeSamples: number; gatingEnabled: boolean; clubReady: boolean; proReady: boolean; proToolsReady: boolean; clubToolsReady: boolean; proFeaturesReady: boolean };
};

const TIER_LABEL: Record<ClubTier, string> = { public: "BYTE · Free", club: "BYTE LAB", pro: "BYTE STUDIO" };
const STATUS_LABEL = { active: "Active", soon: "Coming soon", disabled: "Temporarily off" } as const;
const PREVIEW_LEVEL: Record<string, string> = { guest: "public", public: "public", club: "club", pro: "pro", expired: "public" };

function featureAccess(policy: ClubFeaturePolicy | undefined, level: string) {
  const rank: Record<string, number> = { public: 0, club: 1, pro: 2 };
  return Boolean(policy && policy.status === "active" && policy.usageEnabled && (rank[level] ?? -1) >= rank[policy.minAccessLevel]);
}

function cleanConfig(policy: ClubPolicy): ClubPolicyConfig {
  return {
    salesOpen: policy.salesOpen,
    savedFormulaLimit: policy.savedFormulaLimit,
    savedToolPresetLimit: policy.savedToolPresetLimit,
    notebookEntryLimit: policy.notebookEntryLimit,
    notebookPhotoLimitPerEntry: policy.notebookPhotoLimitPerEntry,
    notebookStorageBytes: policy.notebookStorageBytes,
    notebookPhotoMaxBytes: policy.notebookPhotoMaxBytes,
    notebookPhotoMaxDimension: policy.notebookPhotoMaxDimension,
    tools: policy.tools,
    features: policy.features,
  };
}

function toDate(value: string) {
  return new Date(value).toLocaleString();
}

export function ClubPolicyClient() {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [config, setConfig] = useState<ClubPolicyConfig | null>(null);
  const [preview, setPreview] = useState("guest");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/club-policy", { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load membership settings (${response.status}).`);
    const next = await response.json() as Bundle;
    setBundle(next);
    setConfig(cleanConfig(next.draft ?? next.current));
  }, []);

  useEffect(() => {
    let active = true;
    const initialLoad = async () => {
      try {
        const response = await fetch("/api/admin/club-policy", { cache: "no-store" });
        if (!response.ok) throw new Error(`Could not load membership settings (${response.status}).`);
        const next = await response.json() as Bundle;
        if (!active) return;
        setBundle(next);
        setConfig(cleanConfig(next.draft ?? next.current));
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load membership settings.");
      }
    };
    void initialLoad();
    return () => { active = false; };
  }, []);

  const filteredCatalog = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return (bundle?.catalog ?? []).filter((item) => !term || `${item.nameFa} ${item.nameEn} ${item.key} ${item.vertical}`.toLocaleLowerCase().includes(term));
  }, [bundle?.catalog, query]);

  function patchFeature(item: CatalogItem, patch: Partial<ClubFeaturePolicy>) {
    setConfig((previous) => {
      if (!previous) return previous;
      const map = item.type === "tool" ? previous.tools : previous.features;
      const nextMap = { ...map, [item.key]: { ...map[item.key], ...patch } };
      return item.type === "tool" ? { ...previous, tools: nextMap } : { ...previous, features: nextMap };
    });
  }

  async function mutate(action: "save-draft" | "publish" | "rollback", extra: Record<string, unknown> = {}) {
    if (!bundle || !config) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/admin/club-policy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expectedRevision: bundle.current.revision, ...(action === "save-draft" ? { config } : {}), ...extra }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error === "club_policy_conflict" ? "The published policy changed in another session. Reload and review it." : payload.error ?? `Request failed (${response.status}).`);
      await load();
      setNotice(action === "save-draft" ? "Draft saved. It does not affect public access until published." : action === "publish" ? "Policy published. Tool access and purchase availability now use this version." : "Previous policy restored as a new revision.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Membership policy could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  if (error && !bundle) return <div role="alert" className="border-2 border-brand-deep bg-surface-raised p-4 font-mono text-xs text-brand-deep">{error}</div>;
  if (!bundle || !config) return <div aria-busy="true" className="surface-raised p-4 font-mono text-xs text-ink-soft">Loading BYTE CLUB policy…</div>;

  const previewLevel = PREVIEW_LEVEL[preview] ?? "public";
  const dirty = JSON.stringify(config) !== JSON.stringify(cleanConfig(bundle.draft ?? bundle.current));
  const hasDraft = bundle.draft !== null;

  return (
    <div className="space-y-4">
      {bundle.invalidStoredPolicy && (
        <div role="alert" className="flex gap-2 border-2 border-brand-deep bg-brand/10 p-3 font-mono text-xs text-brand-deep">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          Saved membership policy is invalid. Public tool access is fail-closed; repair and publish a valid draft before re-enabling features.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Published revision" value={`#${bundle.current.revision}`} icon={<History className="h-4 w-4" aria-hidden />} />
        <Stat label="Policy source" value={bundle.source === "database" ? "DATABASE" : "SAFE DEFAULTS"} icon={<ShieldCheck className="h-4 w-4" aria-hidden />} />
        <Stat label="Sales" value={config.salesOpen ? "OPEN · readiness still enforced" : "CLOSED"} icon={<LockKeyhole className="h-4 w-4" aria-hidden />} danger={!config.salesOpen} />
      </div>

      <section className="surface-raised space-y-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.18em]">BYTE CLUB · rollout controls</h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-ink-soft">Opening the switch does not bypass payment configuration or readiness checks. Keep it off until prices and the merchant flow are ready.</p>
          </div>
          <label className="flex min-h-11 items-center gap-2 border-2 border-ink bg-surface px-3 font-mono text-xs font-bold shadow-hard-sm">
            <input type="checkbox" checked={config.salesOpen} onChange={(event) => setConfig({ ...config, salesOpen: event.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />
            Allow membership sales
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
            Existing saved formulas per account
            <Input type="number" min={1} max={100} value={config.savedFormulaLimit} onChange={(event) => setConfig({ ...config, savedFormulaLimit: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} className="mt-1 h-10 rounded-none border-2 border-ink bg-cream font-mono text-sm text-ink shadow-hard-sm" />
          </label>
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Saved tool presets per account
            <Input type="number" min={1} max={100} value={config.savedToolPresetLimit} onChange={(event) => setConfig({ ...config, savedToolPresetLimit: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} className="mt-1 h-10 rounded-none border-2 border-ink bg-cream font-mono text-sm text-ink shadow-hard-sm" />
          </label>
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Notebook entries per account
            <Input type="number" min={1} max={5000} value={config.notebookEntryLimit} onChange={(event) => setConfig({ ...config, notebookEntryLimit: Math.max(1, Math.min(5000, Number(event.target.value) || 1)) })} className="mt-1 h-10 rounded-none border-2 border-ink bg-cream font-mono text-sm text-ink shadow-hard-sm" />
          </label>
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Photos per notebook entry
            <Input type="number" min={1} max={20} value={config.notebookPhotoLimitPerEntry} onChange={(event) => setConfig({ ...config, notebookPhotoLimitPerEntry: Math.max(1, Math.min(20, Number(event.target.value) || 1)) })} className="mt-1 h-10 rounded-none border-2 border-ink bg-cream font-mono text-sm text-ink shadow-hard-sm" />
          </label>
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Private photo quota · bytes
            <Input type="number" min={10_000_000} max={10_000_000_000} value={config.notebookStorageBytes} onChange={(event) => setConfig({ ...config, notebookStorageBytes: Math.max(10_000_000, Math.min(10_000_000_000, Number(event.target.value) || 10_000_000)) })} className="mt-1 h-10 rounded-none border-2 border-ink bg-cream font-mono text-sm text-ink shadow-hard-sm" />
          </label>
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Max source image · bytes
            <Input type="number" min={250_000} max={10_000_000} value={config.notebookPhotoMaxBytes} onChange={(event) => setConfig({ ...config, notebookPhotoMaxBytes: Math.max(250_000, Math.min(10_000_000, Number(event.target.value) || 250_000)) })} className="mt-1 h-10 rounded-none border-2 border-ink bg-cream font-mono text-sm text-ink shadow-hard-sm" />
          </label>
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Stored image edge · px
            <Input type="number" min={256} max={4096} value={config.notebookPhotoMaxDimension} onChange={(event) => setConfig({ ...config, notebookPhotoMaxDimension: Math.max(256, Math.min(4096, Number(event.target.value) || 256)) })} className="mt-1 h-10 rounded-none border-2 border-ink bg-cream font-mono text-sm text-ink shadow-hard-sm" />
          </label>
        </div>
        <div className="flex items-center gap-2 border border-line bg-cream p-3 text-xs leading-5 text-ink-soft">
          <Clock3 className="h-4 w-4 shrink-0" aria-hidden />
          Lowering a limit blocks new saves or uploads at the limit; existing formulas, presets, notes and photos are not automatically deleted. Expired accounts retain read and delete access to their own workspace.
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
          <Readiness label="LAB dossiers" value={`${bundle.readiness.clubDossiers}/6`} ok={bundle.readiness.clubDossiers >= 6} />
          <Readiness label="Free samples" value={`${bundle.readiness.freeSamples}/2`} ok={bundle.readiness.freeSamples >= 2} />
          <Readiness label="STUDIO dossiers" value={`${bundle.readiness.proDossiers}/2`} ok={bundle.readiness.proDossiers >= 2} />
          <Readiness label="Content gating" value={bundle.readiness.gatingEnabled ? "ON" : "OFF"} ok={bundle.readiness.gatingEnabled} />
          <Readiness label="LAB features" value={bundle.readiness.clubToolsReady ? "READY" : "INCOMPLETE"} ok={bundle.readiness.clubToolsReady} />
          <Readiness label="STUDIO workshop" value={bundle.readiness.proToolsReady ? "READY" : "NOT READY"} ok={bundle.readiness.proToolsReady} />
          <Readiness label="STUDIO features" value={bundle.readiness.proFeaturesReady ? "READY" : "INCOMPLETE"} ok={bundle.readiness.proFeaturesReady} />
        </div>
        <p className="border-s-4 border-mustard bg-cream px-3 py-2 text-xs leading-5 text-ink-soft">
          Prices, plan names and public benefit copy remain in <Link className="font-bold text-brand-deep underline" href="/admin/members">Members → plan catalog</Link>. Payment receipts keep their original purchase snapshots.
        </p>
      </section>

      <section className="surface-raised space-y-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.18em]">Feature-level access matrix</h2>
            <p className="mt-1 text-xs leading-5 text-ink-soft">Choose a minimum tier independently from catalog visibility and execution. The route and API enforce access on the server.</p>
          </div>
          <label className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase text-ink-soft">
            <Eye className="h-4 w-4" aria-hidden />
            Preview as
            <select value={preview} onChange={(event) => setPreview(event.target.value)} className="h-10 border-2 border-ink bg-cream px-2 font-mono text-xs text-ink shadow-hard-sm">
              <option value="guest">Guest</option><option value="public">BYTE · free member</option><option value="club">BYTE LAB</option><option value="pro">BYTE STUDIO</option><option value="expired">Expired member</option>
            </select>
          </label>
        </div>
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tool or feature…" className="h-10 rounded-none border-2 border-ink bg-cream font-mono text-xs text-ink" />
        <div className="space-y-3">
          {filteredCatalog.map((item) => {
            const policy = item.type === "tool" ? config.tools[item.key] : config.features[item.key];
            if (!policy) return null;
            const allowed = featureAccess(policy, previewLevel);
            return (
              <article key={`${item.type}:${item.key}`} className="border-2 border-ink bg-surface p-3 shadow-hard-sm">
                <div className="grid gap-3 xl:grid-cols-[minmax(13rem,1.1fr)_repeat(3,minmax(9rem,.7fr))_minmax(12rem,1fr)] xl:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-bold">{item.nameFa}</p>
                    <p className="truncate font-mono text-[10px] text-ink-soft">{item.nameEn} · <span dir="ltr">{item.key}</span></p>
                  </div>
                  <Field label="Minimum tier">
                    <select value={policy.minAccessLevel} onChange={(event) => patchFeature(item, { minAccessLevel: event.target.value as ClubTier })} className="h-10 w-full border-2 border-ink bg-cream px-2 font-mono text-[10px] text-ink shadow-hard-sm">
                      {Object.entries(TIER_LABEL).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                  </Field>
                  <Field label="Availability">
                    <select value={policy.status} onChange={(event) => patchFeature(item, { status: event.target.value as ClubFeaturePolicy["status"], usageEnabled: event.target.value === "active" && policy.usageEnabled })} className="h-10 w-full border-2 border-ink bg-cream px-2 font-mono text-[10px] text-ink shadow-hard-sm">
                      {Object.entries(STATUS_LABEL).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                  </Field>
                  <label className="flex min-h-10 items-center justify-between gap-2 border border-line px-2 font-mono text-[10px] font-bold uppercase">
                    Allow use
                    <input type="checkbox" checked={policy.usageEnabled} disabled={policy.status !== "active"} onChange={(event) => patchFeature(item, { usageEnabled: event.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />
                  </label>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 font-mono text-[10px] font-bold uppercase">
                    <CheckToggle label="Tools list" checked={policy.showInHub} onChange={(checked) => patchFeature(item, { showInHub: checked })} />
                    <CheckToggle label="Recipe page" checked={policy.showOnRecipe} onChange={(checked) => patchFeature(item, { showOnRecipe: checked })} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                  <details className="group w-full xl:w-auto">
                    <summary className="w-fit cursor-pointer font-mono text-[10px] font-bold uppercase text-brand-deep">Edit bilingual lock and upgrade copy</summary>
                    <div className="mt-2 grid gap-2 md:grid-cols-2">
                      <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Locked message · فارسی<textarea value={policy.lockMessageFa} onChange={(event) => patchFeature(item, { lockMessageFa: event.target.value })} dir="rtl" maxLength={240} className="mt-1 min-h-16 w-full border-2 border-ink bg-cream p-2 font-sans text-sm text-ink" /></label>
                      <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Locked message · English<textarea value={policy.lockMessageEn} onChange={(event) => patchFeature(item, { lockMessageEn: event.target.value })} dir="ltr" maxLength={240} className="mt-1 min-h-16 w-full border-2 border-ink bg-cream p-2 font-sans text-sm text-ink" /></label>
                      <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Upgrade CTA · فارسی<input value={policy.ctaFa} onChange={(event) => patchFeature(item, { ctaFa: event.target.value })} dir="rtl" maxLength={100} className="mt-1 h-9 w-full border-2 border-ink bg-cream px-2 font-sans text-sm text-ink" /></label>
                      <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Upgrade CTA · English<input value={policy.ctaEn} onChange={(event) => patchFeature(item, { ctaEn: event.target.value })} dir="ltr" maxLength={100} className="mt-1 h-9 w-full border-2 border-ink bg-cream px-2 font-sans text-sm text-ink" /></label>
                    </div>
                  </details>
                  <span className={cn("inline-flex items-center gap-1 border border-ink px-2 py-1 font-mono text-[9px] font-bold uppercase", allowed ? "bg-leaf/30 text-ink" : "bg-mustard/35 text-ink")}>
                    {allowed ? <ShieldCheck className="h-3 w-3" aria-hidden /> : <LockKeyhole className="h-3 w-3" aria-hidden />}
                    {allowed ? "Available in preview" : `Locked for ${preview}`}
                  </span>
                </div>
              </article>
            );
          })}
          {filteredCatalog.length === 0 && <p className="border border-line p-4 text-sm text-ink-soft">No matching tools or capabilities.</p>}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 surface-raised p-4">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider">{hasDraft ? "Draft changes are saved" : dirty ? "Unpublished edits" : "Policy is up to date"}</p>
          <p className="mt-1 text-xs text-ink-soft">Published policy is revision {bundle.current.revision}. All writes are server-authorized and audited.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <RetroButton tone="secondary" disabled={busy || !dirty} onClick={() => void mutate("save-draft")} className="gap-2 font-mono text-[10px]"><Save className="h-3.5 w-3.5" aria-hidden /> Save draft</RetroButton>
          <RetroButton tone="primary" disabled={busy || (!dirty && !hasDraft)} onClick={() => void mutate("publish")} className="font-mono text-[10px]">{busy ? "SAVING…" : "Publish policy"}</RetroButton>
        </div>
      </section>

      {notice && <p role="status" className="border-2 border-leaf-deep bg-leaf/15 p-3 font-mono text-xs">{notice}</p>}
      {error && <p role="alert" className="border-2 border-brand-deep bg-brand/10 p-3 font-mono text-xs text-brand-deep">{error}</p>}

      <section className="surface-raised p-4">
        <h2 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.18em]"><History className="h-4 w-4" aria-hidden /> Published history</h2>
        <div className="mt-3 space-y-2">
          {bundle.history.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 border border-line bg-cream p-2 font-mono text-[10px]">
              <span>REV {entry.revision} · {toDate(entry.createdAt)}</span>
              <RetroButton tone="secondary" disabled={busy || entry.revision === bundle.current.revision} onClick={() => void mutate("rollback", { targetRevision: entry.revision })} className="h-8 px-2 font-mono text-[9px]">Restore as new revision</RetroButton>
            </div>
          ))}
          {bundle.history.length === 0 && <p className="text-xs text-ink-soft">No published policy changes have been recorded yet.</p>}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, icon, danger = false }: { label: string; value: string; icon: React.ReactNode; danger?: boolean }) {
  return <div className="surface-raised-sm flex items-center gap-3 p-3"><span className={cn("grid h-9 w-9 place-items-center border-2 border-ink", danger ? "bg-mustard" : "bg-surface-dim")}>{icon}</span><span><span className="block font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">{label}</span><strong className="mt-0.5 block font-mono text-xs uppercase">{value}</strong></span></div>;
}

function Readiness({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return <div className="flex items-center justify-between gap-2 border border-line bg-cream px-2.5 py-2 font-mono text-[9px] uppercase"><span>{label}</span><strong className={cn("border border-ink px-1.5 py-1", ok ? "bg-leaf/35" : "bg-mustard/45")}>{value}</strong></div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">{label}{children}</label>;
}

function CheckToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="inline-flex min-h-8 items-center gap-1.5"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />{label}</label>;
}
