import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const langState = vi.hoisted(() => ({
  lang: "fa" as "fa" | "en",
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: langState.lang,
    dir: langState.lang === "fa" ? "rtl" : "ltr",
    isFa: langState.lang === "fa",
    setLang: () => {},
    toggle: () => {},
    t: (_obj: unknown, key: string) => key,
  }),
}));

import { JoinClient } from "./join-client";

const sampleProps = {
  displayName: "شف سارا",
  avatar: "/avatars/sara.jpg",
  instagramHandle: "chef_sara",
  followers: "120K",
  registerHref: "/register?ref=SARA2026",
};

describe("JoinClient SSR bilingual rendering", () => {
  beforeEach(() => {
    langState.lang = "fa";
  });

  it("renders Persian RTL invite copy by default", () => {
    const html = renderToString(<JoinClient {...sampleProps} />).replace(/<!-- -->/g, "");
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("«شف سارا شما را به بایت دعوت کرده است»");
    expect(html).toContain("کریتور تأییدشده");
    expect(html).toContain("@chef_sara");
    expect(html).toContain("120K دنبال‌کننده");
    expect(html).toContain("تأیید سریع حساب کریتور");
    expect(html).toContain("ساخت حساب کاربری");
    expect(html).toContain("ورود به حساب");
    expect(html).toContain('/register?ref=SARA2026');
    expect(html).toContain('/login');
  });

  it("renders English LTR invite copy when toggled to English", () => {
    langState.lang = "en";
    const html = renderToString(<JoinClient {...sampleProps} />).replace(/<!-- -->/g, "");
    expect(html).toContain('dir="ltr"');
    expect(html).toContain("شف سارا invited you to BYTE");
    expect(html).toContain("Verified creator");
    expect(html).toContain("@chef_sara");
    expect(html).toContain("120K followers");
    expect(html).toContain("Fast-track verification");
    expect(html).toContain("Priority approval for your first recipes");
    expect(html).toContain("Join a community of food creators");
    expect(html).toContain("Create your account");
    expect(html).toContain("Sign in");
    expect(html).toContain('/register?ref=SARA2026');
  });
});
