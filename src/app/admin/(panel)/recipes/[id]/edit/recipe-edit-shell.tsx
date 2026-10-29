"use client";

/**
 * U — recipe UNIFIED editor. ONE URL (/admin/recipes/{slug}/edit), ONE tab
 * system (?tab=family|base|builder|steps|seo), ONE shell header (breadcrumb,
 * title, PUBLISH, save-status).
 *
 * The two EXISTING islands mount side by side and toggle via the `hidden`
 * attribute — their state, save buttons, APIs and autosave stay untouched
 * and unsaved edits survive tab switches:
 *   - FAMILY  → RecipeEditClient (the family editor, publish switch removed)
 *   - BASE/BUILDER/STEPS/SEO → RecipeEditor in embedded mode (its own
 *     header/tab bar/publish row suppressed; publish lives in the shell)
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorShell, useEditorTab } from "@/components/admin/editor-shell";
import { RecipeEditClient } from "./edit-client";
import { RecipeEditor } from "../editor/recipe-editor";
import type { RegistryBundle } from "../editor/bread-builder-shared";
import {
  calculatePublishBlockers,
  type PublishBlocker,
} from "@/lib/editor/publish-blockers";
import type { UndoBridge } from "@/lib/editor/undo-stack";
import type { SaveState } from "@/lib/editor/save-state";
import { RegistryWriteAccessProvider } from "../editor/registry-write-access";

type FamilyRecipe = React.ComponentProps<typeof RecipeEditClient>["recipe"];
type FullRecipe = React.ComponentProps<typeof RecipeEditor>["initialRecipe"];
type AuthorOption = React.ComponentProps<typeof RecipeEditClient>["authors"][number];
type VerticalOption = React.ComponentProps<typeof RecipeEditClient>["verticals"][number];
type TagOption = React.ComponentProps<typeof RecipeEditClient>["tags"][number];
type IngredientOption = React.ComponentProps<typeof RecipeEditClient>["ingredients"][number];

const TABS = [
  { key: "family", label: "FAMILY", descFa: "خانواده و واریانت‌ها", descEn: "Family & variations" },
  { key: "builder", label: "BUILDER", descFa: "گروه‌های فرمول و ریاضی زنده", descEn: "Formula groups & live baker's math" },
  { key: "steps", label: "STEPS", descFa: "مراحل مرحله‌به‌مرحله", descEn: "Step-by-step method" },
  { key: "links", label: "LINKS", descFa: "پیوندها و شناسهٔ رسپی", descEn: "Slug & related content" },
] as const;

const TAB_KEYS: string[] = TABS.map((t) => t.key);

/* ?tab= (builder tabs) → the embedded variation editor's internal tab */
const BUILDER_TAB: Record<string, "BASE" | "BUILDER" | "STEPS" | "SEO"> = {
  builder: "BUILDER",
  steps: "STEPS",
  links: "BASE",
};

export function RecipeEditShell({
  family,
  full,
  authors,
  verticals,
  tags,
  ingredients,
  registries,
  canPublish = true,
}: {
  family: FamilyRecipe;
  full: FullRecipe;
  authors: AuthorOption[];
  verticals: VerticalOption[];
  tags: TagOption[];
  ingredients: IngredientOption[];
  /** Rail F3 — the full server-loaded bundle rides STRAIGHT into the
   * builder island (one fetch, two consumers, no duplicate round-trip). */
  registries: RegistryBundle;
  /** I2 — influencers submit for approval instead of publishing. */
  canPublish?: boolean;
}) {
  const { active, setTab } = useEditorTab(TAB_KEYS, "family");
  const [familyDirty, setFamilyDirty] = useState(false);
  const [builderDirty, setBuilderDirty] = useState(false);
  /* Rail E1 — the builder island's live publish gate (fail-closed: until
   * the first report lands, the list stays at the SERVER-known blockers). */
  const [publishBlockers, setPublishBlockers] = useState<PublishBlocker[] | null>(null);
  /* Rail E4 — the island's undo/redo bridge + mirrored state (the stack is
   * a mutable class; the shell re-reads it into STATE so render never
   * touches a ref — react-hooks/refs clean). */
  const familyHistoryBridgeRef = useRef<UndoBridge | null>(null);
  const builderHistoryBridgeRef = useRef<UndoBridge | null>(null);
  const [familyHistory, setFamilyHistory] = useState<{
    canUndo: boolean;
    canRedo: boolean;
    label: string | null;
  }>({ canUndo: false, canRedo: false, label: null });
  const [builderHistory, setBuilderHistory] = useState({
    canUndo: false,
    canRedo: false,
    label: null as string | null,
  });
  const isFamily = active === "family";
  const history = isFamily ? familyHistory : builderHistory;
  const refreshBuilderHistory = useCallback(() => {
    const b = builderHistoryBridgeRef.current;
    setBuilderHistory({ canUndo: !!b?.canUndo(), canRedo: !!b?.canRedo(), label: b?.lastLabel() ?? null });
  }, []);
  const refreshFamilyHistory = useCallback(() => {
    const b = familyHistoryBridgeRef.current;
    setFamilyHistory({ canUndo: !!b?.canUndo(), canRedo: !!b?.canRedo(), label: b?.lastLabel() ?? null });
  }, []);
  const registerBuilderHistoryBridge = useCallback(
    (bridge: UndoBridge | null) => {
      builderHistoryBridgeRef.current = bridge;
      refreshBuilderHistory();
    },
    [refreshBuilderHistory],
  );
  const registerFamilyHistoryBridge = useCallback(
    (bridge: UndoBridge | null) => {
      familyHistoryBridgeRef.current = bridge;
      refreshFamilyHistory();
    },
    [refreshFamilyHistory],
  );
  /* Rail E6 — the island's save lifecycle + retry verb, mirrored to the shell */
  const [saveState, setSaveState] = useState<SaveState | null>(null);
  const saveRetryRef = useRef<(() => void) | null>(null);

  const builderTab = BUILDER_TAB[active] ?? "BASE";

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!familyDirty && !builderDirty) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [familyDirty, builderDirty]);

  return (
    <EditorShell
      type="RECIPE"
      slug={full.slug}
      titleFa={full.titleFa}
      tabs={TABS.map((t) => ({ ...t }))}
      activeTab={active}
      onTabChange={setTab}
      publish={{
        published: full.published,
        statusFa: full.statusFa,
        statusEn: full.statusEn,
      }}
      publishApi={`/api/admin/recipes/${full.id}/publish`}
      canPublish={canPublish}
      entityId={full.id}
      statusScope={active.toUpperCase()}
      publishBlockers={publishBlockers ?? serverKnownBlockers(full)}
      onUndo={() => (isFamily ? familyHistoryBridgeRef.current : builderHistoryBridgeRef.current)?.undo()}
      onRedo={() => (isFamily ? familyHistoryBridgeRef.current : builderHistoryBridgeRef.current)?.redo()}
      canUndo={history.canUndo}
      canRedo={history.canRedo}
      undoLabel={history.label}
      saveState={saveState}
      onSaveRetry={() => saveRetryRef.current?.()}
      statusDirty={isFamily ? familyDirty : builderDirty}
    >
      {/* both islands stay mounted; `hidden` preserves their state */}
      <div hidden={!isFamily}>
        <RecipeEditClient
          recipe={family}
          authors={authors}
          verticals={verticals}
          tags={tags}
          ingredients={ingredients}
          onDirtyChange={setFamilyDirty}
          onHistoryBridge={registerFamilyHistoryBridge}
          onHistoryChange={refreshFamilyHistory}
        />
      </div>
      <div hidden={isFamily}>
        <RegistryWriteAccessProvider canWrite={canPublish}>
          <RecipeEditor
            initialRecipe={full}
            embedded
            forcedTab={builderTab}
            onDirtyChange={setBuilderDirty}
            initialRegistries={registries}
            onPublishGate={setPublishBlockers}
            onHistoryBridge={registerBuilderHistoryBridge}
            onHistoryChange={refreshBuilderHistory}
            onSaveStatusChange={setSaveState}
            onSaveRetryReady={(retry) => {
              saveRetryRef.current = retry;
            }}
          />
        </RegistryWriteAccessProvider>
      </div>
    </EditorShell>
  );
}

/** The FIRST blockers render, computed from the server-known payload — the
 * gate is live from paint one (the builder island then reports live edits). */
function serverKnownBlockers(full: FullRecipe): PublishBlocker[] {
  return calculatePublishBlockers({
    titleFa: full.titleFa,
    titleEn: full.titleEn,
    servings: full.servings,
    variation: full.variations[0] ?? null,
  });
}
