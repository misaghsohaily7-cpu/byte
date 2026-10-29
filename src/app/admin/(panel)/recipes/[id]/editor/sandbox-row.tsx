"use client";

/**
 * sandbox-row.tsx — R2b-6 UNIFIED SANDBOX mode, shared by ALL SIX builders.
 *
 * AUDIT TRUTH (PART 0): FormulaItem carries NO sandbox columns —
 * ingredientId is required + FK'd, there are no sandbox-name columns, and
 * no needsMapping flag exists anywhere in the schema. A sandbox row is a
 * row whose INGREDIENT is UNCURATED: created ad-hoc, belonging to no
 * world (verticalIds empty). "Needs mapping" is DERIVED from that state
 * (lib/admin/builder-formula#needsMapping), so it survives reloads — the
 * previous registryIds-membership badge was session-state only and
 * silently flipped to reg✓ after reload.
 *
 * This module owns the three shared affordances + one shared wording pair,
 * so all six builders render the SAME toggle, the SAME inline editor and
 * the SAME badge:
 *   - SANDBOX_TOGGLE/SANDBOX_BADGE — one constant, six headers
 *   - SandboxToggle — the REGISTRY ⇄ SANDBOX header switch
 *   - SandboxAddRow — inline editor (name FA + name EN required, amount,
 *     unit select — ratio worlds lock "part"; group = vertical palette)
 *   - SandboxBadge — the muted "needs mapping · نیاز به نگاشت" chip
 *   - SandboxNameEdit — inline name edit of a sandbox row's ingredient
 *   - useSandboxRow — the create+append flow (G10: group is a vocabulary
 *     token, but NO world is assigned — the ingredient stays uncurated
 *     until ONT3b owns PROMOTION; sandbox rows are never free-texted into
 *     the registry, and they participate in every summary like any row)
 */

import { useState } from "react";
import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { CharMeter, RequiredMark } from "@/components/admin/field-affordances";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toNumber } from "@/lib/bread-math";
import { COOKING_UNIT_KEYS } from "@/lib/admin/builder-formula";
import { useRegistryWriteAccess } from "./registry-write-access";
import type { FormulaRow, PickerIngredient } from "./bread-builder";

export type SandboxMode = "registry" | "sandbox";

/** ONE wording pair — identical in all six headers (pinned in tests). */
export const SANDBOX_TOGGLE = {
  en: "REGISTRY ⇄ SANDBOX",
  fa: "رجیستری ⇄ سندباکس",
} as const;

export const SANDBOX_BADGE = {
  en: "needs mapping",
  fa: "نیاز به نگاشت",
} as const;

export const SANDBOX_NAME_MAX = 60; // mirrors the ingredient create schema

/* ── the header switch ─────────────────────────────────────────── */
export function SandboxToggle({
  mode,
  onModeChange,
}: {
  mode: SandboxMode;
  onModeChange: (next: SandboxMode) => void;
}) {
  const canWrite = useRegistryWriteAccess();
  if (!canWrite) return null;
  const on = mode === "sandbox";
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`SANDBOX mode ${on ? "on" : "off"} — SANDBOX adds rows by typing names; the ingredient is created uncurated (no world) until ONT3b maps it`}
      onClick={() => onModeChange(on ? "registry" : "sandbox")}
      title="SANDBOX adds rows by typing names — the ingredient is created uncurated (no world) until ONT3b maps it"
      className={cn(
        "pressable-sm min-h-[30px] border-2 px-2 font-mono text-[9px] font-bold uppercase tracking-widest",
        on
          ? "border-cream bg-cream text-ink"
          : "border-cream/30 text-cream/70 hover:border-cream hover:text-cream",
      )}
    >
      {SANDBOX_TOGGLE.en}
      <span dir="rtl" className="mx-1 opacity-80">·</span>
      <span dir="rtl">{SANDBOX_TOGGLE.fa}</span>
    </button>
  );
}

/* ── the muted row badge (sandbox = queue item, NOT an error) ──── */
export function SandboxBadge() {
  return (
    <span
      role="status"
      aria-label="Sandbox row — uncurated ingredient (no world yet). It participates in every summary; promotion to the registry is ONT3b."
      title="Sandbox row — uncurated ingredient (no world yet). It participates in every summary; promotion to the registry is ONT3b."
      className="ml-1.5 border border-line bg-cream px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-ink-soft"
    >
      {`◈ ${SANDBOX_BADGE.en} · `}
      <span dir="rtl">{SANDBOX_BADGE.fa}</span>
    </span>
  );
}

/* ── the inline add editor (SANDBOX mode only) ─────────────────── */
export type SandboxDraft = {
  nameFa: string;
  nameEn: string;
  amount: number;
  unit: string;
  group: string;
};

export function SandboxAddRow({
  groups,
  /** ratio worlds pass lockUnit="part" — the unit is not a choice there */
  lockUnit,
  onAdd,
}: {
  groups: { key: string; fa: string }[];
  lockUnit?: string;
  onAdd: (draft: SandboxDraft) => Promise<void> | void;
}) {
  const canWrite = useRegistryWriteAccess();
  const [nameFa, setNameFa] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState(lockUnit ?? COOKING_UNIT_KEYS[0]);
  const [group, setGroup] = useState(
    groups.find((g) => g.key === "OTHER")?.key ?? groups[0]?.key ?? "",
  );
  const [busy, setBusy] = useState(false);

  if (!canWrite) return null;

  const unitLocked = typeof lockUnit === "string";
  const ready = nameFa.trim().length > 0 && nameEn.trim().length > 0 && !busy;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    try {
      await onAdd({
        nameFa: nameFa.trim(),
        nameEn: nameEn.trim(),
        amount: toNumber(amount),
        unit: unitLocked ? (lockUnit as string) : unit,
        group,
      });
      setNameFa("");
      setNameEn("");
      setAmount("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <Label className="flex font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          نام (FA) <RequiredMark />
        </Label>
        <Input
          dir="rtl"
          value={nameFa}
          onChange={(e) => setNameFa(e.target.value)}
          maxLength={SANDBOX_NAME_MAX}
          placeholder="نام ماده"
          aria-label="sandbox ingredient name (Farsi)"
          className="h-8 w-40 border-2 border-ink bg-cream text-right text-xs"
        />
        <CharMeter value={nameFa} max={SANDBOX_NAME_MAX} />
      </div>
      <div className="space-y-1">
        <Label className="flex font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          NAME (EN) <RequiredMark />
        </Label>
        <Input
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          maxLength={SANDBOX_NAME_MAX}
          placeholder="Ingredient name"
          aria-label="sandbox ingredient name (English)"
          className="h-8 w-44 border-2 border-ink bg-cream font-mono text-xs"
        />
        <CharMeter value={nameEn} max={SANDBOX_NAME_MAX} />
      </div>
      <div className="space-y-1">
        <Label className="block font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          AMOUNT
        </Label>
        <Input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
          aria-label="sandbox amount"
          className="h-8 w-20 border-2 border-ink bg-cream px-2 text-right font-mono text-xs"
        />
      </div>
      <div className="space-y-1">
        <Label className="block font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          UNIT
        </Label>
        {unitLocked ? (
          <span className="inline-flex h-8 min-w-[64px] items-center justify-center border-2 border-line bg-cream px-2 font-mono text-[10px] font-bold uppercase text-ink-soft">
            {`${lockUnit} · locked`}
          </span>
        ) : (
          <Select value={unit} onValueChange={setUnit}>
            <SelectTrigger aria-label="sandbox unit" className="h-8 w-24 border-2 border-ink bg-cream font-mono text-[10px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-2 border-ink font-mono text-[10px]">
              {COOKING_UNIT_KEYS.map((u) => (
                <SelectItem key={u} value={u}>
                  {u}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <div className="space-y-1">
        <Label className="block font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          GROUP
        </Label>
        <Select value={group} onValueChange={setGroup}>
          <SelectTrigger aria-label="sandbox group" className="h-8 w-32 border-2 border-ink bg-cream font-mono text-[10px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-[10px]">
            {groups.map((g) => (
              <SelectItem key={g.key} value={g.key}>
                {g.key}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button
        variant="outline"
        onClick={() => void submit()}
        disabled={!ready}
        className="min-h-[32px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm"
      >
        {busy ? (
          <LoaderCircle className="mr-0.5 inline h-3 w-3 animate-spin" />
        ) : (
          <Plus className="mr-0.5 inline h-3 w-3" />
        )}
        + ROW · <span dir="rtl">افزودن ردیف</span>
      </Button>
    </div>
  );
}

/* ── inline name edit for an existing sandbox row ──────────────── */
export function SandboxNameEdit({
  ingredient,
  onSaved,
}: {
  ingredient: PickerIngredient;
  onSaved: (next: { nameFa: string; nameEn: string }) => void;
}) {
  const canWrite = useRegistryWriteAccess();
  const [open, setOpen] = useState(false);
  const [fa, setFa] = useState(ingredient.nameFa);
  const [en, setEn] = useState(ingredient.nameEn);
  const [busy, setBusy] = useState(false);

  if (!canWrite) return null;

  async function save() {
    if (!fa.trim() || !en.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/ingredients/${ingredient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameFa: fa.trim(), nameEn: en.trim() }),
      });
      if (!res.ok) throw new Error(String(res.status));
      onSaved({ nameFa: fa.trim(), nameEn: en.trim() });
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`edit sandbox names for ${ingredient.nameEn}`}
        title="Edit this sandbox ingredient's names (registry-wide — it is in use by this row)"
        className="ml-1.5 inline-flex items-center border border-line bg-cream px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-ink-soft hover:border-ink hover:text-ink"
      >
        <Pencil className="inline h-2.5 w-2.5" /> edit
      </button>
    );
  }
  return (
    <span className="ml-1.5 inline-flex flex-wrap items-center gap-1 border-2 border-line bg-cream p-1">
      <Input
        dir="rtl"
        value={fa}
        onChange={(e) => setFa(e.target.value)}
        maxLength={SANDBOX_NAME_MAX}
        aria-label="sandbox name (Farsi)"
        className="h-7 w-28 border-2 border-ink bg-surface text-right text-xs"
      />
      <Input
        value={en}
        onChange={(e) => setEn(e.target.value)}
        maxLength={SANDBOX_NAME_MAX}
        aria-label="sandbox name (English)"
        className="h-7 w-32 border-2 border-ink bg-surface font-mono text-xs"
      />
      <button
        type="button"
        onClick={() => void save()}
        disabled={busy || !fa.trim() || !en.trim()}
        className="inline-flex h-7 items-center border-2 border-ink bg-ink px-1.5 font-mono text-[8px] font-bold uppercase text-cream disabled:opacity-40"
      >
        {busy ? <LoaderCircle className="inline h-2.5 w-2.5 animate-spin" /> : "save"}
      </button>
      <button
        type="button"
        onClick={() => {
          setFa(ingredient.nameFa);
          setEn(ingredient.nameEn);
          setOpen(false);
        }}
        className="inline-flex h-7 items-center border-2 border-line px-1.5 font-mono text-[8px] font-bold uppercase text-ink-soft"
      >
        ✕
      </button>
    </span>
  );
}

/* ── the shared create+append flow (G10: vocabulary group, NO world) ─ */
export function useSandboxRow(opts: {
  verticalId: string;
  rows: FormulaRow[];
  setFormula: (next: FormulaRow[]) => void;
  onCreated?: (name: string) => void;
  onError?: () => void;
}) {
  return async function addSandboxRow(draft: SandboxDraft): Promise<void> {
    const res = await fetch("/api/admin/ingredients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nameFa: draft.nameFa,
        nameEn: draft.nameEn,
        type: "additive",
        waterFactor: 0.0,
        // G10 — the group is a palette token (the select offers nothing
        // else), but NO world is assigned: the ingredient stays UNCURATED,
        // so the row keeps its needs-mapping badge until ONT3b promotes it
        defaultGroupJson: { [opts.verticalId]: draft.group },
      }),
    });
    if (res.status !== 201) {
      opts.onError?.();
      throw new Error(String(res.status));
    }
    const created = (await res.json()) as { id: string };
    opts.setFormula([
      ...opts.rows,
      {
        ingredientId: created.id,
        bakersPct: draft.amount, // same column every mode uses
        unit: draft.unit,
        isFlour: false,
        isWater: false,
        ingredient: {
          id: created.id,
          nameFa: draft.nameFa,
          nameEn: draft.nameEn,
          type: "additive",
          waterFactor: 0.0,
          verticalIds: [], // uncurated → needsMapping stays true after reload
          defaultGroups: { [opts.verticalId]: draft.group },
        },
      },
    ]);
    opts.onCreated?.(draft.nameEn);
  };
}
