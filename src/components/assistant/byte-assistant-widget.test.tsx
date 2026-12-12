import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/recipes",
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: "fa" as const,
    isFa: true,
    dir: "rtl" as const,
  }),
}));

import { DEFAULT_ASSISTANT_CONFIG, toPublicAssistantConfig } from "@/lib/assistant/config";
import { ByteAssistantWidget } from "./byte-assistant-widget";

describe("ByteAssistantWidget Crumb mascot", () => {
  it("renders full-body articulated PNG Crumb mascot on the launcher instead of generic bot icon", () => {
    const html = renderToString(
      <ByteAssistantWidget initialConfig={toPublicAssistantConfig(DEFAULT_ASSISTANT_CONFIG)} />,
    );

    expect(html).toContain("/img/crumb-mascot-og.png");
    expect(html).toContain('data-crumb-variant="awake"');
    expect(html).toContain("crumb-torso");
    expect(html).toContain("crumb-eyelid-left");
    expect(html).toContain("crumb-brow");
    expect(html).toContain("crumb-mouth");
    expect(html).toContain("crumb-arm-right");
    expect(html).toContain("crumb-leg-left");
    expect(html).not.toContain("lucide-bot");
  });
});
