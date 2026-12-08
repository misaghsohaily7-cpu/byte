import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SessionProvider } from "next-auth/react";

const langState = vi.hoisted(() => ({ isFa: true }));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: langState.isFa ? ("fa" as const) : ("en" as const),
    isFa: langState.isFa,
    dir: langState.isFa ? ("rtl" as const) : ("ltr" as const),
    t: (_b: Record<string, string>, k: string) => k,
  }),
}));

import { FollowButton } from "./follow-button";

const render = (node: React.ReactNode) =>
  renderToString(<SessionProvider session={null}>{node}</SessionProvider>).replace(/<!-- -->/g, "");

describe("FollowButton (SSR)", () => {
  it("renders Persian labels and Persian digits in FA mode", () => {
    langState.isFa = true;
    const html = render(
      <FollowButton targetType="creator" targetId="u1" initialCount={42} />,
    );
    expect(html).toContain("دنبال کردن");
    expect(html).toContain("۴۲");
    expect(html).toContain('aria-pressed="false"');
  });

  it("renders following state in FA mode", () => {
    langState.isFa = true;
    const html = render(
      <FollowButton
        targetType="partner"
        targetId="p1"
        initialCount={105}
        initialFollowing
      />,
    );
    expect(html).toContain("دنبال می‌کنید");
    expect(html).toContain("۱۰۵");
    expect(html).toContain('aria-pressed="true"');
  });

  it("renders English labels and Latin digits in EN mode", () => {
    langState.isFa = false;
    const html = render(
      <FollowButton targetType="creator" targetId="u1" initialCount={19} />,
    );
    expect(html).toContain("Follow");
    expect(html).toContain("19");
    expect(html).toContain('aria-pressed="false"');
  });

  it("renders safely outside SessionProvider (SSR tests without auth wrapper)", () => {
    langState.isFa = true;
    const html = renderToString(
      <FollowButton targetType="creator" targetId="u1" initialCount={7} />,
    ).replace(/<!-- -->/g, "");
    expect(html).toContain("دنبال کردن");
    expect(html).toContain("۷");
  });
});
