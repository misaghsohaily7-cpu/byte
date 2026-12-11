/**
 * join-page.test.tsx (I7) — /join?ref: a valid code renders the invite;
 * missing/invalid codes redirect to the generic signup. The repo is mocked.
 */
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/context/language-context";

const h = vi.hoisted(() => ({
  referrer: null as
    | { id: string; name: string | null; instagramHandle: string | null; instagramFollowers: number | null; avatar: string | null }
    | null,
}));

vi.mock("@/lib/repositories/referrals", () => ({ findReferrerByCode: async () => h.referrer }));

import JoinPage, { metadata } from "./page";

const render = async (ref?: string) =>
  renderToString(
    <LanguageProvider>
      {(await JoinPage({ searchParams: Promise.resolve(ref ? { ref } : {}) })) as React.ReactElement}
    </LanguageProvider>,
  ).replace(/<!-- -->/g, "");

async function catchRedirect(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return "no-redirect";
  } catch (e) {
    return String((e as { digest?: string }).digest ?? (e as Error).message);
  }
}

beforeEach(() => {
  h.referrer = {
    id: "r1",
    name: "Chef Ali",
    instagramHandle: "chef_ali",
    instagramFollowers: 50000,
    avatar: "/a.jpg",
  };
});

describe("I7 — /join landing", () => {
  it("exposes bilingual metadata title", () => {
    expect(metadata.title).toBe("دعوت به بایت · You're invited to BYTE");
  });

  it("4. a valid ref renders the Persian RTL invite by default with referrer info", async () => {
    const html = await render("abcd2345");
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("«Chef Ali شما را به بایت دعوت کرده است»");
    expect(html).toContain("کریتور تأییدشده");
    expect(html).toContain("@chef_ali");
    expect(html).toContain("50K دنبال‌کننده");
    expect(html).toContain("ساخت حساب کاربری");
    expect(html).toContain("/register?ref=ABCD2345"); // normalized, carried forward
  });

  it("5. an invalid ref redirects to /register", async () => {
    h.referrer = null;
    expect(await catchRedirect(() => render("BADCODE1"))).toContain("/register");
  });

  it("6. no ref redirects to /register", async () => {
    expect(await catchRedirect(() => render())).toContain("/register");
  });
});
