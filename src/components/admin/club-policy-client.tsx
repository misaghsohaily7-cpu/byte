"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock3, Eye, History, LockKeyhole, Save, ShieldCheck } from "lucide-react";
import type { ClubFeaturePolicy, ClubPolicy, ClubPolicyConfig, ClubTier } from "@/lib/club-policy";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { Textarea } from "@/components/ui/textarea";
import { AdminErrorCard, AdminLoadingCard } from "@/components/admin/admin-ui";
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

  function retryLoad() {
    setError("");
    void load().catch((reason) => {
      setError(reason instanceof Error ? reason.message : "Could not load membership settings.");
    });
  }

  if (error && !bundle) return <AdminErrorCard message={error} onRetry={retryLoad} />;
  if (!bundle || !config) return <AdminLoadingCard label="Loading BYTE CLUB policy…" />;

  const previewLevel = PREVIEW_LEVEL[preview] ?? "public";
  const dirty = JSON.stringify(config) !== JSON.stringify(cleanConfig(bundle.draft ?? bundle.current));
  const hasDraft = bundle.draft !== null;

  return (
    <div className="space-y-4" data-number-locale="latin">
      {bundle.invalidStoredPolicy && (
        <div role="alert" className="flex gap-2 rounded-base border-2 border-brand-deep bg-brand/10 p-3 font-mono text-xs text-brand-deep">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          Saved membership policy is invalid. Public tool access is fail-closed; repair and publish a valid draft before re-enabling features.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Published revision" value={`#${bundle.current.revision}`} icon={<History className="h-4 w-4" aria-hidden />} />
        <Stat label="Policy source" value={bundle.source === "database" ? "DATABASE" : "SAFE DEFAULTS"} icon={<ShieldCheck className="h-4 w-4" aria-hidden />} />
        <Stat label="Sales" value={config.salesOpen ? "OPEN · readiness still enforced" : "CLOSED"} icon={<LockKeyhole className="h-4 w-4" aria-hidden />} danger={!config.salesOpen} />
      </div>

      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase tracking-[0.18em]">BYTE CLUB · rollout controls</h2>
              <p className="mt-1 max-w-3xl text-xs leading-5 text-ink-soft">Opening the switch does not bypass payment configuration or readiness checks. Keep it off until prices and the merchant flow are ready.</p>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-base border-2 border-border bg-surface px-3 font-mono text-xs font-bold shadow-hard-sm">
              <Switch checked={config.salesOpen} onCheckedChange={(checked) => setConfig({ ...config, salesOpen: checked })} />
              <span>Allow membership sales</span>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
              Existing saved formulas per account
              <Input type="number" min={1} max={100} value={config.savedFormulaLimit} onChange={(event) => setConfig({ ...config, savedFormulaLimit: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} className="mt-1 bg-cream font-mono text-sm" />
            </label>
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Saved tool presets per account
              <Input type="number" min={1} max={100} value={config.savedToolPresetLimit} onChange={(event) => setConfig({ ...config, savedToolPresetLimit: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} className="mt-1 bg-cream font-mono text-sm" />
            </label>
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Notebook entries per account
              <Input type="number" min={1} max={5000} value={config.notebookEntryLimit} onChange={(event) => setConfig({ ...config, notebookEntryLimit: Math.max(1, Math.min(5000, Number(event.target.value) || 1)) })} className="mt-1 bg-cream font-mono text-sm" />
            </label>
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Photos per notebook entry
              <Input type="number" min={1} max={20} value={config.notebookPhotoLimitPerEntry} onChange={(event) => setConfig({ ...config, notebookPhotoLimitPerEntry: Math.max(1, Math.min(20, Number(event.target.value) || 1)) })} className="mt-1 bg-cream font-mono text-sm" />
            </label>
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Private photo quota · bytes
              <Input type="number" min={10_000_000} max={10_000_000_000} value={config.notebookStorageBytes} onChange={(event) => setConfig({ ...config, notebookStorageBytes: Math.max(10_000_000, Math.min(10_000_000_000, Number(event.target.value) || 10_000_000)) })} className="mt-1 bg-cream font-mono text-sm" />
            </label>
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Max source image · bytes
              <Input type="number" min={250_000} max={10_000_000} value={config.notebookPhotoMaxBytes} onChange={(event) => setConfig({ ...config, notebookPhotoMaxBytes: Math.max(250_000, Math.min(10_000_000, Number(event.target.value) || 250_000)) })} className="mt-1 bg-cream font-mono text-sm" />
            </label>
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Stored image edge · px
              <Input type="number" min={256} max={4096} value={config.notebookPhotoMaxDimension} onChange={(event) => setConfig({ ...config, notebookPhotoMaxDimension: Math.max(256, Math.min(4096, Number(event.target.value) || 256)) })} className="mt-1 bg-cream font-mono text-sm" />
            </label>
          </div>
          <Surface variant="flat" className="flex items-center gap-2 bg-cream p-3 text-xs leading-5 text-ink-soft">
            <Clock3 className="h-4 w-4 shrink-0" aria-hidden />
            Lowering a limit blocks new saves or uploads at the limit; existing formulas, presets, notes and photos are not automatically deleted. Expired accounts retain read and delete access to their own workspace.
          </Surface>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
            <Readiness label="LAB dossiers" value={`${bundle.readiness.clubDossiers}/6`} ok={bundle.readiness.clubDossiers >= 6} />
            <Readiness label="Free samples" value={`${bundle.readiness.freeSamples}/2`} ok={bundle.readiness.freeSamples >= 2} />
            <Readiness label="STUDIO dossiers" value={`${bundle.readiness.proDossiers}/2`} ok={bundle.readiness.proDossiers >= 2} />
            <Readiness label="Content gating" value={bundle.readiness.gatingEnabled ? "ON" : "OFF"} ok={bundle.readiness.gatingEnabled} />
            <Readiness label="LAB features" value={bundle.readiness.clubToolsReady ? "READY" : "INCOMPLETE"} ok={bundle.readiness.clubToolsReady} />
            <Readiness label="STUDIO workshop" value={bundle.readiness.proToolsReady ? "READY" : "NOT READY"} ok={bundle.readiness.proToolsReady} />
            <Readiness label="STUDIO features" value={bundle.readiness.proFeaturesReady ? "READY" : "INCOMPLETE"} ok={bundle.readiness.proFeaturesReady} />
          </div>
          <p className="rounded-base border-s-4 border-mustard bg-cream px-3 py-2 text-xs leading-5 text-ink-soft">
            Prices, plan names and public benefit copy remain in <Link className="font-bold text-brand-deep underline" href="/admin/members">Members → plan catalog</Link>. Payment receipts keep their original purchase snapshots.
          </p>
        </section>
      </Surface>

      <Surface variant="raised" asChild className="space-y-3 p-4">
        <section>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase tracking-[0.18em]">Feature-level access matrix</h2>
              <p className="mt-1 text-xs leading-5 text-ink-soft">Choose a minimum tier independently from catalog visibility and execution. The route and API enforce access on the server.</p>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase text-ink-soft">
              <Eye className="h-4 w-4" aria-hidden />
              <span>Preview as</span>
              <Select value={preview} onValueChange={setPreview}>
                <SelectTrigger aria-label="Preview tier" className="h-10 w-44 bg-cream font-mono text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="guest">Guest</SelectItem>
                  <SelectItem value="public">BYTE · free member</SelectItem>
                  <SelectItem value="club">BYTE LAB</SelectItem>
                  <SelectItem value="pro">BYTE STUDIO</SelectItem>
                  <SelectItem value="expired">Expired member</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tool or feature…" className="bg-cream font-mono text-xs" />
          <div className="space-y-3">
            {filteredCatalog.map((item) => {
              const policy = item.type === "tool" ? config.tools[item.key] : config.features[item.key];
              if (!policy) return null;
              const allowed = featureAccess(policy, previewLevel);
              return (
                <Surface key={`${item.type}:${item.key}`} variant="flat" asChild className="p-3 shadow-hard-sm">
                  <article>
                    <div className="grid gap-3 xl:grid-cols-[minmax(13rem,1.1fr)_repeat(3,minmax(9rem,.7fr))_minmax(12rem,1fr)] xl:items-center">
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold">{item.nameFa}</p>
                        <p className="truncate font-mono text-[10px] text-ink-soft">{item.nameEn} · <span dir="ltr">{item.key}</span></p>
                      </div>
                      <Field label="Minimum tier">
                        <Select value={policy.minAccessLevel} onValueChange={(value) => patchFeature(item, { minAccessLevel: value as ClubTier })}>
                          <SelectTrigger className="bg-cream font-mono text-[10px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Object.entries(TIER_LABEL).map(([value, label]) => <SelectItem value={value} key={value}>{label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field label="Availability">
                        <Select value={policy.status} onValueChange={(value) => patchFeature(item, { status: value as ClubFeaturePolicy["status"], usageEnabled: value === "active" && policy.usageEnabled })}>
                          <SelectTrigger className="bg-cream font-mono text-[10px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Object.entries(STATUS_LABEL).map(([value, label]) => <SelectItem value={value} key={value}>{label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </Field>
                      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-base border border-line px-2.5 font-mono text-[10px] font-bold uppercase has-[:disabled]:cursor-not-allowed">
                        <span>Allow use</span>
                        <Switch size="sm" checked={policy.usageEnabled} disabled={policy.status !== "active"} onCheckedChange={(checked) => patchFeature(item, { usageEnabled: checked })} />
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
                          <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Locked message · فارسی<Textarea value={policy.lockMessageFa} onChange={(event) => patchFeature(item, { lockMessageFa: event.target.value })} dir="rtl" maxLength={240} className="mt-1 min-h-16 bg-cream font-sans text-sm" /></label>
                          <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Locked message · English<Textarea value={policy.lockMessageEn} onChange={(event) => patchFeature(item, { lockMessageEn: event.target.value })} dir="ltr" maxLength={240} className="mt-1 min-h-16 bg-cream font-sans text-sm" /></label>
                          <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Upgrade CTA · فارسی<Input value={policy.ctaFa} onChange={(event) => patchFeature(item, { ctaFa: event.target.value })} dir="rtl" maxLength={100} className="mt-1 h-9 bg-cream font-sans text-sm" /></label>
                          <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Upgrade CTA · English<Input value={policy.ctaEn} onChange={(event) => patchFeature(item, { ctaEn: event.target.value })} dir="ltr" maxLength={100} className="mt-1 h-9 bg-cream font-sans text-sm" /></label>
                        </div>
                      </details>
                      <Badge variant={allowed ? "success" : "mustard"} size="xs" className="gap-1 font-mono uppercase">
                        {allowed ? <ShieldCheck className="h-3 w-3" aria-hidden /> : <LockKeyhole className="h-3 w-3" aria-hidden />}
                        {allowed ? "Available in preview" : `Locked for ${preview}`}
                      </Badge>
                    </div>
                  </article>
                </Surface>
              );
            })}
            {filteredCatalog.length === 0 && <p className="rounded-base border border-line p-4 text-sm text-ink-soft">No matching tools or capabilities.</p>}
          </div>
        </section>
      </Surface>

      <Surface variant="raised" asChild className="flex flex-wrap items-center justify-between gap-3 p-4">
        <section>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider">{hasDraft ? "Draft changes are saved" : dirty ? "Unpublished edits" : "Policy is up to date"}</p>
            <p className="mt-1 text-xs text-ink-soft">Published policy is revision {bundle.current.revision}. All writes are server-authorized and audited.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={busy || !dirty} onClick={() => void mutate("save-draft")} className="gap-2 font-mono text-[10px] uppercase"><Save className="h-3.5 w-3.5" aria-hidden /> Save draft</Button>
            <Button size="sm" disabled={busy || (!dirty && !hasDraft)} onClick={() => void mutate("publish")} className="font-mono text-[10px] uppercase">{busy ? "SAVING…" : "Publish policy"}</Button>
          </div>
        </section>
      </Surface>

      {notice && <p role="status" className="rounded-base border-2 border-leaf-deep bg-leaf/15 p-3 font-mono text-xs">{notice}</p>}
      {error && <p role="alert" className="rounded-base border-2 border-brand-deep bg-brand/10 p-3 font-mono text-xs text-brand-deep">{error}</p>}

      <Surface variant="raised" asChild className="p-4">
        <section>
          <h2 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.18em]"><History className="h-4 w-4" aria-hidden /> Published history</h2>
          <div className="mt-3 space-y-2">
            {bundle.history.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-line bg-cream p-2 font-mono text-[10px]">
                <span>REV {entry.revision} · {toDate(entry.createdAt)}</span>
                <Button variant="outline" size="xs" disabled={busy || entry.revision === bundle.current.revision} onClick={() => void mutate("rollback", { targetRevision: entry.revision })} className="font-mono text-[9px] uppercase">Restore as new revision</Button>
              </div>
            ))}
            {bundle.history.length === 0 && <p className="text-xs text-ink-soft">No published policy changes have been recorded yet.</p>}
          </div>
        </section>
      </Surface>
    </div>
  );
}

function Stat({ label, value, icon, danger = false }: { label: string; value: string; icon: React.ReactNode; danger?: boolean }) {
  return (
    <Surface variant="raised" className="flex items-center gap-3 p-3">
      <span className={cn("grid h-9 w-9 place-items-center rounded-base border-2 border-border", danger ? "bg-mustard text-ink-on-accent" : "bg-surface-dim")}>
        {icon}
      </span>
      <span>
        <span className="block font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">{label}</span>
        <strong className="mt-0.5 block font-mono text-xs uppercase">{value}</strong>
      </span>
    </Surface>
  );
}

function Readiness({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-base border border-line bg-cream px-2.5 py-2 font-mono text-[9px] uppercase">
      <span>{label}</span>
      <Badge variant={ok ? "success" : "mustard"} size="xs" className="font-mono">{value}</Badge>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><span className="block font-mono text-[9px] font-bold uppercase text-ink-soft">{label}</span>{children}</div>;
}

function CheckToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-2">
      <Switch size="sm" checked={checked} onCheckedChange={onChange} />
      <span>{label}</span>
    </label>
  );
}
