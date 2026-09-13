"use client";

/**
 * /admin/registry client (B5) — Tags / Ingredients / Verticals CRUD.
 * Natural keys (Tag.slug, Ingredient.id, Vertical.id) are IMMUTABLE: the
 * key input is disabled in edit mode. Delete is refused server-side with
 * specific codes (tag_in_use / ingredient_in_use / vertical_in_use) which
 * surface as honest toasts with the usage numbers.
 * Every mutation fires revalidateContent() server-side, so tag pages,
 * formula math and world cards stay honest.
 */
import { useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { CharMeter } from "@/components/admin/field-affordances";
import type {
  RegistryIngredient,
  RegistryTag,
  RegistryVertical,
} from "@/lib/repositories/registry";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Kind = "tags" | "ingredients" | "verticals";

type Initial = {
  tags: RegistryTag[];
  ingredients: RegistryIngredient[];
  verticals: RegistryVertical[];
};

const INGREDIENT_TYPES = ["flour", "water", "salt", "leaven", "fat", "additive"] as const;
const VERTICAL_COLORS = ["mustard", "brand", "crust", "leaf", "olive"] as const;
const SUBTITLE_MAX = 160; // ONT1 — mirrors VerticalSubtitleSchema cap

const COLOR_SWATCH: Record<string, string> = {
  mustard: "bg-mustard",
  brand: "bg-brand",
  crust: "bg-crust",
  leaf: "bg-leaf",
  olive: "bg-olive",
};

function slugifyKey(v: string): string {
  return v
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function UsageChip({ total }: { total: number }) {
  return (
    <span
      className={cn(
        "inline-block border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
        total > 0 ? "bg-mustard text-ink" : "bg-surface-dim text-ink-soft",
      )}
    >
      {total > 0 ? `Used ×${total}` : "Unused"}
    </span>
  );
}

function DeleteButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label="Delete"
      className="border border-line p-1.5 text-brand hover:border-brand disabled:opacity-30"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Trash2 className="h-3.5 w-3.5" aria-hidden />}
    </button>
  );
}

export function RegistryClient({ initial }: { initial: Initial }) {
  const { toast } = useToast();

  const [tags, setTags] = useState<RegistryTag[]>(initial.tags);
  const [ingredients, setIngredients] = useState<RegistryIngredient[]>(initial.ingredients);
  const [verticals, setVerticals] = useState<RegistryVertical[]>(initial.verticals);

  /* T1 — tag group filter (All + each distinct group, data-driven) */
  const [tagGroupFilter, setTagGroupFilter] = useState("all");
  const tagGroups = useMemo(
    () => [...new Set(initial.tags.map((t) => t.group).filter((g): g is string => !!g))].sort(),
    [initial.tags],
  );
  const visibleTags =
    tagGroupFilter === "all" ? tags : tags.filter((t) => t.group === tagGroupFilter);

  /* ---- add/edit dialog ---- */
  const [dialog, setDialog] = useState<{
    kind: Kind;
    mode: "add" | "edit";
    key: string; // natural key ("" for add)
  } | null>(null);
  const [busy, setBusy] = useState(false);

  /* tag form */
  const [tSlug, setTSlug] = useState("");
  const [tNameFa, setTNameFa] = useState("");
  const [tNameEn, setTNameEn] = useState("");
  /* ingredient form */
  const [iId, setIId] = useState("");
  const [iNameFa, setINameFa] = useState("");
  const [iNameEn, setINameEn] = useState("");
  const [iType, setIType] = useState<string>("flour");
  const [iWater, setIWater] = useState("1");
  const [iUnit, setIUnit] = useState("");
  /* vertical form */
  const [vId, setVId] = useState("");
  const [vNameFa, setVNameFa] = useState("");
  const [vNameEn, setVNameEn] = useState("");
  const [vColor, setVColor] = useState<string>("mustard");
  const [vTagFa, setVTagFa] = useState("");
  const [vTagEn, setVTagEn] = useState("");
  // ONT1 — bilingual hero subtitle (≤160 each)
  const [vSubFa, setVSubFa] = useState("");
  const [vSubEn, setVSubEn] = useState("");

  /* delete confirm */
  const [deleteTarget, setDeleteTarget] = useState<{ kind: Kind; key: string; label: string } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const total = useMemo(
    () => ({ tags: tags.length, ingredients: ingredients.length, verticals: verticals.length }),
    [tags, ingredients, verticals],
  );

  function openAdd(kind: Kind) {
    setTSlug(""); setTNameFa(""); setTNameEn("");
    setIId(""); setINameFa(""); setINameEn(""); setIType("flour"); setIWater("1"); setIUnit("");
    setVId(""); setVNameFa(""); setVNameEn(""); setVColor("mustard"); setVTagFa(""); setVTagEn("");
    setVSubFa(""); setVSubEn("");
    setDialog({ kind, mode: "add", key: "" });
  }

  function openEdit(kind: Kind, key: string) {
    if (kind === "tags") {
      const t = tags.find((x) => x.slug === key);
      if (!t) return;
      setTSlug(t.slug); setTNameFa(t.nameFa); setTNameEn(t.nameEn);
    } else if (kind === "ingredients") {
      const g = ingredients.find((x) => x.id === key);
      if (!g) return;
      setIId(g.id); setINameFa(g.nameFa); setINameEn(g.nameEn); setIType(g.type);
      setIWater(String(g.waterFactor)); setIUnit(g.unit ?? "");
    } else {
      const v = verticals.find((x) => x.id === key);
      if (!v) return;
      setVId(v.id); setVNameFa(v.nameFa); setVNameEn(v.nameEn); setVColor(v.color);
      setVTagFa(v.taglineFa ?? ""); setVTagEn(v.taglineEn ?? "");
      setVSubFa(v.subtitleFa ?? ""); setVSubEn(v.subtitleEn ?? "");
    }
    setDialog({ kind, mode: "edit", key });
  }

  function fail(code: string, extra?: string) {
    const text: Record<string, string> = {
      invalid_input: "Check the fields — keys are lowercase [a-z0-9-], names required.",
      slug_taken: "That tag slug already exists.",
      id_taken: "That id already exists.",
      tag_in_use: `Refused — this tag is still used by content.${extra ? ` (${extra})` : ""}`,
      ingredient_in_use: `Refused — this ingredient is used by formula rows.${extra ? ` (${extra})` : ""}`,
      vertical_in_use: `Refused — this vertical is used by content.${extra ? ` (${extra})` : ""}`,
      not_found: "The row no longer exists — reloading.",
      forbidden: "Panel role required.",
      unauthorized: "Session expired — re-sign in.",
    };
    toast({ title: "Action failed", description: text[code] ?? `Error: ${code}`, variant: "destructive" });
  }

  async function onSave() {
    if (!dialog || busy) return;
    const { kind, mode, key } = dialog;
    setBusy(true);
    try {
      if (kind === "tags") {
        if (tNameFa.trim().length < 1 || tNameEn.trim().length < 1) {
          fail("invalid_input");
          return;
        }
        const url = mode === "add" ? "/api/admin/registry/tags" : `/api/admin/registry/tags/${encodeURIComponent(key)}`;
        const res = await fetch(url, {
          method: mode === "add" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug: slugifyKey(tSlug), nameFa: tNameFa.trim(), nameEn: tNameEn.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as { tag?: RegistryTag; error?: string };
        if (!res.ok || data.error) { fail(data.error ?? String(res.status)); return; }
        setTags((prev) =>
          mode === "add" ? [...prev, data.tag!] : prev.map((x) => (x.id === data.tag!.id ? data.tag! : x)),
        );
        toast({ title: mode === "add" ? "Tag created" : "Tag saved", description: `#${data.tag!.slug}` });
      } else if (kind === "ingredients") {
        if (iNameFa.trim().length < 1 || iNameEn.trim().length < 1) {
          fail("invalid_input");
          return;
        }
        const body = {
          id: slugifyKey(iId),
          nameFa: iNameFa.trim(),
          nameEn: iNameEn.trim(),
          type: iType,
          waterFactor: Number(iWater) || 1,
          unit: iUnit.trim() || null,
        };
        const url = mode === "add" ? "/api/admin/registry/ingredients" : `/api/admin/registry/ingredients/${encodeURIComponent(key)}`;
        const res = await fetch(url, {
          method: mode === "add" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = (await res.json().catch(() => ({}))) as { ingredient?: RegistryIngredient; error?: string };
        if (!res.ok || data.error) { fail(data.error ?? String(res.status)); return; }
        setIngredients((prev) =>
          mode === "add"
            ? [...prev, data.ingredient!]
            : prev.map((x) => (x.id === data.ingredient!.id ? data.ingredient! : x)),
        );
        toast({ title: mode === "add" ? "Ingredient created" : "Ingredient saved", description: data.ingredient!.id });
      } else {
        if (vNameFa.trim().length < 1 || vNameEn.trim().length < 1) {
          fail("invalid_input");
          return;
        }
        const body = {
          id: slugifyKey(vId),
          nameFa: vNameFa.trim(),
          nameEn: vNameEn.trim(),
          color: vColor,
          taglineFa: vTagFa.trim() || null,
          taglineEn: vTagEn.trim() || null,
          subtitleFa: vSubFa.trim() || null,
          subtitleEn: vSubEn.trim() || null,
        };
        const url = mode === "add" ? "/api/admin/registry/verticals" : `/api/admin/registry/verticals/${encodeURIComponent(key)}`;
        const res = await fetch(url, {
          method: mode === "add" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = (await res.json().catch(() => ({}))) as { vertical?: RegistryVertical; error?: string };
        if (!res.ok || data.error) { fail(data.error ?? String(res.status)); return; }
        setVerticals((prev) =>
          mode === "add"
            ? [...prev, data.vertical!]
            : prev.map((x) => (x.id === data.vertical!.id ? data.vertical! : x)),
        );
        toast({ title: mode === "add" ? "Vertical created" : "Vertical saved", description: data.vertical!.id });
      }
      setDialog(null);
    } catch {
      toast({ title: "Save failed", description: "Network error — try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!deleteTarget || deleteBusy) return;
    const { kind, key } = deleteTarget;
    setDeleteBusy(true);
    try {
      const base = kind === "tags" ? "/api/admin/registry/tags" : kind === "ingredients" ? "/api/admin/registry/ingredients" : "/api/admin/registry/verticals";
      const res = await fetch(`${base}/${encodeURIComponent(key)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        usage?: { total: number };
        usageCount?: number;
      };
      if (!res.ok || data.error) {
        fail(data.error ?? String(res.status), data.usage ? `${data.usage.total} references` : data.usageCount !== undefined ? `${data.usageCount} formula rows` : undefined);
        return;
      }
      if (kind === "tags") setTags((prev) => prev.filter((x) => x.slug !== key));
      else if (kind === "ingredients") setIngredients((prev) => prev.filter((x) => x.id !== key));
      else setVerticals((prev) => prev.filter((x) => x.id !== key));
      toast({ title: "Deleted", description: `${key} removed from the registry.` });
      setDeleteTarget(null);
    } catch {
      toast({ title: "Delete failed", description: "Network error — try again.", variant: "destructive" });
    } finally {
      setDeleteBusy(false);
    }
  }

  const dialogTitle =
    dialog?.kind === "tags" ? "Tag" : dialog?.kind === "ingredients" ? "Ingredient" : "Vertical";

  return (
    <div className="space-y-4">
      <Tabs defaultValue="tags" className="w-full">
        <TabsList className="h-auto w-full justify-start gap-1 rounded-none border-2 border-ink bg-surface p-1">
          <TabsTrigger value="tags" className="rounded-none border-2 border-transparent font-mono text-[11px] font-bold uppercase tracking-widest data-[state=active]:border-ink data-[state=active]:bg-cream">
            Tags ({total.tags})
          </TabsTrigger>
          <TabsTrigger value="ingredients" className="rounded-none border-2 border-transparent font-mono text-[11px] font-bold uppercase tracking-widest data-[state=active]:border-ink data-[state=active]:bg-cream">
            Ingredients ({total.ingredients})
          </TabsTrigger>
          <TabsTrigger value="verticals" className="rounded-none border-2 border-transparent font-mono text-[11px] font-bold uppercase tracking-widest data-[state=active]:border-ink data-[state=active]:bg-cream">
            Verticals ({total.verticals})
          </TabsTrigger>
        </TabsList>

        {/* ================= TAGS ================= */}
        <TabsContent value="tags" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* T1 — group filter: All + each group (mono select, retro chrome) */}
            <label className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Group
              <select
                value={tagGroupFilter}
                onChange={(e) => setTagGroupFilter(e.target.value)}
                className="min-h-[36px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-ink shadow-hard-sm"
              >
                <option value="all">All</option>
                {tagGroups.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              onClick={() => openAdd("tags")}
              className="min-h-[36px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Add tag
            </Button>
          </div>
          <div className="border-2 border-ink bg-surface shadow-hard">
            <Table>
              <TableHeader>
                <TableRow className="border-b-2 border-ink hover:bg-transparent">
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Slug</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Group</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Name (FA)</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Name (EN)</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Used In</TableHead>
                  <TableHead className="text-right font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleTags.map((t) => (
                  <TableRow key={t.id} className="border-b border-line hover:bg-surface-dim/60">
                    <TableCell><span dir="ltr" className="font-mono text-xs font-bold">{t.slug}</span></TableCell>
                    <TableCell>
                      {t.group ? (
                        <span className="border-2 border-line bg-cream px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                          {t.group}
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-ink-soft">—</span>
                      )}
                    </TableCell>
                    <TableCell><span dir="rtl" className="text-sm font-semibold">{t.nameFa}</span></TableCell>
                    <TableCell><span className="text-sm">{t.nameEn}</span></TableCell>
                    <TableCell><UsageChip total={t.usage.total} /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => openEdit("tags", t.slug)} aria-label={`Edit tag ${t.slug}`}
                          className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink">
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <DeleteButton onClick={() => setDeleteTarget({ kind: "tags", key: t.slug, label: t.slug })} busy={false} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* ================= INGREDIENTS ================= */}
        <TabsContent value="ingredients" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={() => openAdd("ingredients")}
              className="min-h-[36px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Add ingredient
            </Button>
          </div>
          <div className="border-2 border-ink bg-surface shadow-hard">
            <Table>
              <TableHeader>
                <TableRow className="border-b-2 border-ink hover:bg-transparent">
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Id</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Name (FA)</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Name (EN)</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Type</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">H₂O</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Used In</TableHead>
                  <TableHead className="text-right font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ingredients.map((g) => (
                  <TableRow key={g.id} className="border-b border-line hover:bg-surface-dim/60">
                    <TableCell><span dir="ltr" className="font-mono text-xs font-bold">{g.id}</span></TableCell>
                    <TableCell><span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span></TableCell>
                    <TableCell><span className="text-sm">{g.nameEn}</span></TableCell>
                    <TableCell><span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{g.type}</span></TableCell>
                    <TableCell><span dir="ltr" className="font-mono text-xs">{g.waterFactor.toFixed(2)}</span></TableCell>
                    <TableCell><UsageChip total={g.usageCount} /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => openEdit("ingredients", g.id)} aria-label={`Edit ingredient ${g.id}`}
                          className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink">
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <DeleteButton onClick={() => setDeleteTarget({ kind: "ingredients", key: g.id, label: g.id })} busy={false} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* ================= VERTICALS ================= */}
        <TabsContent value="verticals" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={() => openAdd("verticals")}
              className="min-h-[36px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Add vertical
            </Button>
          </div>
          <div className="border-2 border-ink bg-surface shadow-hard">
            <Table>
              <TableHeader>
                <TableRow className="border-b-2 border-ink hover:bg-transparent">
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Id</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Name (FA)</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Name (EN)</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Color</TableHead>
                  <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Used In</TableHead>
                  <TableHead className="text-right font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {verticals.map((v) => (
                  <TableRow key={v.id} className="border-b border-line hover:bg-surface-dim/60">
                    <TableCell><span dir="ltr" className="font-mono text-xs font-bold">{v.id}</span></TableCell>
                    <TableCell><span dir="rtl" className="text-sm font-semibold">{v.nameFa}</span></TableCell>
                    <TableCell><span className="text-sm">{v.nameEn}</span></TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span aria-hidden className={cn("inline-block h-3.5 w-3.5 border border-ink", COLOR_SWATCH[v.color] ?? "bg-mustard")} />
                        <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{v.color}</span>
                      </span>
                    </TableCell>
                    <TableCell><UsageChip total={v.usage.total} /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => openEdit("verticals", v.id)} aria-label={`Edit vertical ${v.id}`}
                          className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink">
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <DeleteButton onClick={() => setDeleteTarget({ kind: "verticals", key: v.id, label: v.id })} busy={false} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* ================= ADD/EDIT DIALOG ================= */}
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-md border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              {dialog?.mode === "add" ? "New" : "Edit"} {dialogTitle}
              {dialog?.mode === "edit" && (
                <span className="ms-2 font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                  key: {dialog.key} (immutable)
                </span>
              )}
            </DialogTitle>
          </DialogHeader>

          {dialog?.kind === "tags" && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Slug (natural key)</span>
                <Input value={tSlug} onChange={(e) => setTSlug(slugifyKey(e.target.value))} dir="ltr" required
                  disabled={dialog.mode === "edit"} placeholder="coffee" className="h-9 border-2 border-ink bg-cream font-mono text-sm disabled:opacity-60" />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Name (FA)</span>
                <Input value={tNameFa} onChange={(e) => setTNameFa(e.target.value)} dir="rtl" required className="h-9 border-2 border-ink bg-cream text-sm" />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Name (EN)</span>
                <Input value={tNameEn} onChange={(e) => setTNameEn(e.target.value)} dir="ltr" required className="h-9 border-2 border-ink bg-cream text-sm" />
              </label>
            </div>
          )}

          {dialog?.kind === "ingredients" && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Id (natural key)</span>
                <Input value={iId} onChange={(e) => setIId(slugifyKey(e.target.value))} dir="ltr" required
                  disabled={dialog.mode === "edit"} placeholder="farina-00" className="h-9 border-2 border-ink bg-cream font-mono text-sm disabled:opacity-60" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Name (FA)</span>
                  <Input value={iNameFa} onChange={(e) => setINameFa(e.target.value)} dir="rtl" required className="h-9 border-2 border-ink bg-cream text-sm" />
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Name (EN)</span>
                  <Input value={iNameEn} onChange={(e) => setINameEn(e.target.value)} dir="ltr" required className="h-9 border-2 border-ink bg-cream text-sm" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Type</span>
                  <Select value={iType} onValueChange={setIType}>
                    <SelectTrigger dir="ltr" aria-label="Ingredient type" className="h-9 border-2 border-ink bg-cream font-mono text-xs font-bold uppercase">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-2 border-ink font-mono text-xs">
                      {INGREDIENT_TYPES.map((t) => (
                        <SelectItem key={t} value={t} className="uppercase">{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Water factor</span>
                  <Input type="number" min={0} max={2} step="0.01" value={iWater} onChange={(e) => setIWater(e.target.value)} dir="ltr" className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Unit (optional)</span>
                <Input value={iUnit} onChange={(e) => setIUnit(e.target.value)} dir="ltr" placeholder="g" className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
              </label>
            </div>
          )}

          {dialog?.kind === "verticals" && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Id (natural key)</span>
                <Input value={vId} onChange={(e) => setVId(slugifyKey(e.target.value))} dir="ltr" required
                  disabled={dialog.mode === "edit"} placeholder="bakery" className="h-9 border-2 border-ink bg-cream font-mono text-sm disabled:opacity-60" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Name (FA)</span>
                  <Input value={vNameFa} onChange={(e) => setVNameFa(e.target.value)} dir="rtl" required className="h-9 border-2 border-ink bg-cream text-sm" />
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Name (EN)</span>
                  <Input value={vNameEn} onChange={(e) => setVNameEn(e.target.value)} dir="ltr" required className="h-9 border-2 border-ink bg-cream text-sm" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Color token</span>
                <Select value={vColor} onValueChange={setVColor}>
                  <SelectTrigger dir="ltr" aria-label="Vertical color" className="h-9 border-2 border-ink bg-cream font-mono text-xs font-bold uppercase">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-xs">
                    {VERTICAL_COLORS.map((c) => (
                      <SelectItem key={c} value={c} className="uppercase">
                        <span className="flex items-center gap-2">
                          <span aria-hidden className={cn("inline-block h-3 w-3 border border-ink", COLOR_SWATCH[c])} />
                          {c}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Tagline (FA)</span>
                <Input value={vTagFa} onChange={(e) => setVTagFa(e.target.value)} dir="rtl" className="h-9 border-2 border-ink bg-cream text-sm" />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Tagline (EN)</span>
                <Input value={vTagEn} onChange={(e) => setVTagEn(e.target.value)} dir="ltr" className="h-9 border-2 border-ink bg-cream text-sm" />
              </label>
              {/* ONT1 — bilingual hero subtitle (≤160, CharMeter per D-conventions) */}
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Subtitle (FA)</span>
                <Input value={vSubFa} onChange={(e) => setVSubFa(e.target.value)} dir="rtl" maxLength={SUBTITLE_MAX + 20} className="h-9 border-2 border-ink bg-cream text-sm" />
                <CharMeter value={vSubFa} max={SUBTITLE_MAX} />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">Subtitle (EN)</span>
                <Input value={vSubEn} onChange={(e) => setVSubEn(e.target.value)} dir="ltr" maxLength={SUBTITLE_MAX + 20} className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
                <CharMeter value={vSubEn} max={SUBTITLE_MAX} />
              </label>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              onClick={onSave}
              disabled={busy}
              className="h-9 w-full border-2 border-ink bg-ink font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
              {dialog?.mode === "add" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================= DELETE CONFIRM ================= */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete registry item?</DialogTitle>
          </DialogHeader>
          <p className="font-mono text-xs leading-relaxed text-ink-soft">
            {deleteTarget?.key} will be removed from the registry. Items still
            referenced by content or formulas are refused automatically.
          </p>
          <DialogFooter className="flex-row gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}
              className="h-9 flex-1 border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest shadow-hard-sm">
              Cancel
            </Button>
            <Button type="button" onClick={onDelete} disabled={deleteBusy}
              className="h-9 flex-1 border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep">
              {deleteBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
