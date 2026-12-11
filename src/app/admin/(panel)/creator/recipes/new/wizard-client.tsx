"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";

import {
  canAdvance,
  clampStep,
  EMPTY_WIZARD,
  parseWizard,
  serializeWizard,
  toSubmitPayload,
  WIZARD_STORAGE_KEY,
  type WizardState,
} from "@/lib/creator-wizard";
import { WizardProgress } from "./components/wizard-progress";
import { StepBasics } from "./components/step-basics";
import { StepIngredients } from "./components/step-ingredients";
import { StepSteps } from "./components/step-steps";
import { StepPreview } from "./components/step-preview";

export type WizardVertical = { id: string; nameFa: string; nameEn: string };
export type WizardIngredientOption = { id: string; nameFa: string; nameEn: string; verticals: string[] };

const subscribeToHydration = () => () => undefined;
const getClientHydration = () => true;
const getServerHydration = () => false;

/**
 * WizardClient (I5) — the 4-step creator submission wizard. State is a plain
 * object persisted to localStorage so a refresh mid-flow loses nothing.
 */
export function WizardClient({
  verticals,
  ingredients,
}: {
  verticals: WizardVertical[];
  ingredients: WizardIngredientOption[];
}) {
  const [state, setState] = useState<WizardState>(() => {
    if (typeof window === "undefined") return EMPTY_WIZARD;
    try {
      return parseWizard(localStorage.getItem(WIZARD_STORAGE_KEY));
    } catch {
      return EMPTY_WIZARD;
    }
  });
  const hydrated = useSyncExternalStore(subscribeToHydration, getClientHydration, getServerHydration);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ slug: string; titleFa: string } | null>(null);

  /* Restore from localStorage in the client initializer. The server snapshot
     stays unhydrated until React has attached, so the restored state is not
     rendered into the HTML sent by the server. */
  useEffect(() => {
    if (!hydrated || submitted) return;
    try {
      localStorage.setItem(WIZARD_STORAGE_KEY, serializeWizard(state));
    } catch {
      /* storage disabled — ignore */
    }
  }, [state, hydrated, submitted]);

  const verticalName = verticals.find((v) => v.id === state.basics.vertical)?.nameEn ?? "";

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const payload = toSubmitPayload(state);
    try {
      const res = await fetch("/api/admin/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; slug?: string; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error ?? String(res.status));
      try {
        localStorage.removeItem(WIZARD_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      setSubmitted({ slug: data.slug ?? payload.slug, titleFa: payload.titleFa });
    } catch (e) {
      setError(
        e instanceof Error && e.message === "slug_taken"
          ? "That name is already taken — try a slightly different name."
          : "Something went wrong — please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-lg space-y-6 p-6 text-center" dir="ltr">
        <p className="text-5xl" aria-hidden>✨</p>
        <h1 className="font-display text-3xl font-bold">Recipe submitted!</h1>
        <p className="text-ink-soft">
          Your recipe <strong dir="rtl" className="text-ink">{submitted.titleFa}</strong> is now being
          reviewed by our team. You&apos;ll see it in your dashboard once it&apos;s approved.
        </p>
        <div className="flex flex-col gap-2">
          <Button asChild variant="default" className="w-full">
            <Link href="/admin/creator/recipes">View my recipes</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => {
              setState(EMPTY_WIZARD);
              setSubmitted(null);
            }}
          >
            Add another recipe
          </Button>
        </div>
      </div>
    );
  }

  const step = state.currentStep;
  const ready = canAdvance(state);

  return (
    <div className="mx-auto max-w-xl space-y-5" dir="ltr">
      <AdminPageHeader
        kicker="CREATOR.WIZARD"
        title="Add a recipe"
        subtitle={`Step ${step} of 4 · about 3 minutes`}
      />

      <WizardProgress current={step} />

      <Surface variant="raised" className="p-4 sm:p-5">
        {step === 1 && (
          <StepBasics
            basics={state.basics}
            verticals={verticals}
            onChange={(patch) => setState((s) => ({ ...s, basics: { ...s.basics, ...patch } }))}
          />
        )}
        {step === 2 && (
          <StepIngredients state={state} setState={setState} ingredients={ingredients} vertical={state.basics.vertical} />
        )}
        {step === 3 && <StepSteps state={state} setState={setState} />}
        {step === 4 && <StepPreview state={state} verticalName={verticalName} />}
      </Surface>

      {error && (
        <p role="alert" className="rounded-base border-2 border-brand-deep bg-brand/10 p-2 font-mono text-xs text-brand-deep">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        {step > 1 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setState((s) => ({ ...s, currentStep: clampStep(s.currentStep - 1) }))}
            className="sm:w-40"
          >
            ← Back
          </Button>
        )}
        {step < 4 ? (
          <Button
            type="button"
            variant="ink"
            disabled={!ready}
            onClick={() => setState((s) => ({ ...s, currentStep: clampStep(s.currentStep + 1) }))}
            className="flex-1"
          >
            Next →
          </Button>
        ) : (
          <Button
            type="button"
            variant="default"
            disabled={submitting || !ready}
            onClick={() => void submit()}
            className="flex-1"
          >
            {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "✨"} Submit for review
          </Button>
        )}
      </div>
    </div>
  );
}
