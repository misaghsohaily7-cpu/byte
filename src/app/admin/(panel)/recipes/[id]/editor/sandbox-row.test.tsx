/**
 * sandbox-row.test.tsx — R2b-6 shared sandbox contract.
 *
 * Node env, NO jsdom: the pieces render through react-dom/server. What is
 * pinned here is the ONE wording pair all six headers share, the badge
 * text, and the inline editor's required-field/unit/group affordances —
 * including the ratio-world unit lock. Sandbox components live ONLY under
 * src/app/admin/(panel) (never imported by public pages — the affordances
 * are admin-only by construction).
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  SANDBOX_BADGE,
  SANDBOX_TOGGLE,
  SandboxAddRow,
  SandboxBadge,
  SandboxToggle,
  SandboxNameEdit,
} from "./sandbox-row";
import type { PickerIngredient } from "./bread-builder";

const GROUPS = [
  { key: "BEANS", fa: "دانه‌های قهوه" },
  { key: "OTHER", fa: "دیگر" },
];

describe("the one shared wording pair (identical in all six headers)", () => {
  it("SANDBOX_TOGGLE is the exact bilingual switch label", () => {
    expect(SANDBOX_TOGGLE.en).toBe("REGISTRY ⇄ SANDBOX");
    expect(SANDBOX_TOGGLE.fa).toBe("رجیستری ⇄ سندباکس");
  });
  it("SANDBOX_BADGE is the exact bilingual chip label", () => {
    expect(SANDBOX_BADGE.en).toBe("needs mapping");
    expect(SANDBOX_BADGE.fa).toBe("نیاز به نگاشت");
  });
});

describe("SandboxToggle — default REGISTRY, pressed reveals SANDBOX", () => {
  it("renders the shared wording, unpressed by default", () => {
    const html = renderToString(
      <SandboxToggle mode="registry" onModeChange={() => {}} />,
    );
    expect(html).toContain(SANDBOX_TOGGLE.en);
    expect(html).toContain(SANDBOX_TOGGLE.fa);
    expect(html).toContain('aria-pressed="false"');
  });
  it("sandbox mode presses the switch", () => {
    const html = renderToString(
      <SandboxToggle mode="sandbox" onModeChange={() => {}} />,
    );
    expect(html).toContain('aria-pressed="true"');
  });
  /* Rail F2 — the toggle + badge carry aria labels alongside icon tooltips */
  it("the toggle + badge are keyboard-speakable (aria-label present)", () => {
    expect(
      renderToString(<SandboxToggle mode="registry" onModeChange={() => {}} />),
    ).toContain("aria-label=");
    const badge = renderToString(<SandboxBadge />);
    expect(badge).toContain('role="status"');
    expect(badge).toContain("aria-label=\"Sandbox row — uncurated ingredient");
  });
});

describe("SandboxBadge — the muted needs-mapping chip", () => {
  it("renders both languages", () => {
    const html = renderToString(<SandboxBadge />);
    expect(html).toContain(SANDBOX_BADGE.en);
    expect(html).toContain(SANDBOX_BADGE.fa);
  });
});

describe("SandboxAddRow — the inline editor", () => {
  it("both names are required with live meters", () => {
    const html = renderToString(
      <SandboxAddRow groups={GROUPS} onAdd={() => {}} />,
    );
    expect(html).toContain("REQUIRED / الزامی");
    // CharMeter: 0 / 60 (React SSR splits the text with comments — match around them)
    expect(html).toMatch(/0<!-- -->\s*\/\s*<!-- -->60/);
    expect(html).toContain("+ ROW");
    expect(html).toContain("افزودن ردیف");
    // the add button is disabled while either name is empty
    expect(html).toContain('disabled=""');
  });
  it("offers the vertical palette as the GROUP select", () => {
    const html = renderToString(
      <SandboxAddRow groups={GROUPS} onAdd={() => {}} />,
    );
    // Radix only resolves the trigger text after hydration; the select's
    // presence + default (OTHER) is what SSR can prove
    expect(html).toContain('aria-label="sandbox group"');
    expect(html).toContain('data-slot="select-trigger"');
  });
  it("lockUnit replaces the unit select with a locked chip (ratio worlds)", () => {
    const html = renderToString(
      <SandboxAddRow groups={GROUPS} lockUnit="part" onAdd={() => {}} />,
    );
    expect(html).toContain("part · locked");
    // no unit select is offered
    expect(html).not.toContain('aria-label="sandbox unit"');
  });
  it("without a lock, the kitchen unit palette is offered", () => {
    const html = renderToString(
      <SandboxAddRow groups={GROUPS} onAdd={() => {}} />,
    );
    expect(html).toContain('aria-label="sandbox unit"');
    expect(html).toContain('data-slot="select-trigger"');
  });
});

describe("SandboxNameEdit — inline rename of a sandbox ingredient", () => {
  const ing: PickerIngredient = {
    id: "ghost", nameFa: "نامشخص", nameEn: "Ghost", type: "additive",
    waterFactor: 0, verticalIds: [],
  };
  it("collapsed: an edit affordance on the row", () => {
    const html = renderToString(
      <SandboxNameEdit ingredient={ing} onSaved={() => {}} />,
    );
    expect(html).toContain("edit");
    expect(html).toContain('aria-label="edit sandbox names for Ghost"');
  });
});
