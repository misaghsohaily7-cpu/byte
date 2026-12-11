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
  it("renders PixelCrumb mascot on the launcher instead of generic bot icon", () => {
    const html = renderToString(
      <ByteAssistantWidget initialConfig={toPublicAssistantConfig(DEFAULT_ASSISTANT_CONFIG)} />,
    );

    expect(html).toContain("/img/crumb-mascot.webp");
    expect(html).toContain('data-crumb-variant="awake"');
    expect(html).not.toContain("lucide-bot");
  });
});
