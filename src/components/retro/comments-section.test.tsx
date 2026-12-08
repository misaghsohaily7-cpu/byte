import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SessionProvider } from "next-auth/react";

vi.mock("next/navigation", () => ({
  usePathname: () => "/recipes/sourdough/classic",
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    lang: "fa" as const,
    isFa: true,
    dir: "rtl" as const,
    t: (bucket: Record<string, string>, k: string) => bucket[`${k}_fa`] ?? k,
  }),
}));

import type { PublicComment } from "@/lib/comments";
import { CommentsSection } from "./comments-section";

const sampleComments: PublicComment[] = [
  {
    id: "p1",
    text: "نون عالی شد!",
    createdAt: "2026-10-20T08:00:00.000Z",
    authorName: "سارا",
    authorUsername: "sara_bakes",
    authorHref: "/members/sara_bakes",
    isStaff: false,
    parentId: null,
    photoUrl: "https://cdn.example.com/sourdough.jpg",
  },
  {
    id: "r1",
    text: "نوش جان! دمای فر چقدر بود؟",
    createdAt: "2026-10-20T09:00:00.000Z",
    authorName: "علی",
    authorUsername: "ali_chef",
    authorHref: "/members/ali_chef",
    isStaff: true,
    parentId: "p1",
    photoUrl: null,
  },
  {
    id: "p2",
    text: "تست لینک مخرب",
    createdAt: "2026-10-19T08:00:00.000Z",
    authorName: "کاربر",
    authorUsername: null,
    authorHref: null,
    isStaff: false,
    parentId: null,
    photoUrl: "javascript:alert(1)",
  },
];

describe("CommentsSection (SSR)", () => {
  it("renders threaded replies indented under parent and renders only safe photo thumbnails", () => {
    const html = renderToString(
      <SessionProvider
        session={{
          user: { id: "u1", name: "Reader", email: "r@test.byte", role: "user" } as never,
          expires: "2099-01-01T00:00:00.000Z",
        }}
      >
        <CommentsSection
          contentType="variation"
          contentId="v1"
          initialComments={sampleComments}
        />
      </SessionProvider>,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("نون عالی شد!");
    expect(html).toContain("نوش جان! دمای فر چقدر بود؟");
    expect(html).toContain('data-parent-id="p1"');
    expect(html).toContain("border-s-2");
    expect(html).toContain('src="https://cdn.example.com/sourdough.jpg"');
    expect(html).toContain('loading="lazy"');
    expect(html).not.toContain("javascript:alert(1)");
    expect(html).toContain("پاسخ");
    expect(html).toContain("افزودن عکس پخت");
  });

  it("shows the login gate for guests", () => {
    const html = renderToString(
      <SessionProvider session={null}>
        <CommentsSection
          contentType="article"
          contentId="a1"
          initialComments={[]}
        />
      </SessionProvider>,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("/login");
    expect(html).not.toContain("افزودن عکس پخت");
  });
});
