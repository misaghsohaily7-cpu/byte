/**
 * queue-render.test.tsx (I6) — the admin verification queue client SSR:
 * rows with the handle-check result, proof link, verify/reject actions.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }));

import { VerificationsClient } from "./verifications-client";

const row = {
  id: "c1",
  name: "Chef Test",
  email: "chef@test.byte",
  instagramHandle: "chef_test",
  instagramFollowers: 50000,
  verificationProof: "/uploads/proof.jpg",
  verificationNote: null,
  handleCheckResult: "found",
  handleCheckedAt: "2026-03-04T00:00:00.000Z",
  isVerified: false,
  verifiedAt: null,
};

const clean = (html: string) => html.replace(/<!-- -->/g, "");

describe("I6 — verification queue SSR", () => {
  it("20. shows the handle, follower count, check result, proof + actions", () => {
    const html = clean(renderToString(<VerificationsClient initial={[row]} />));
    expect(html).toContain("@chef_test");
    expect(html).toContain("50,000 followers");
    expect(html).toContain("handle check: found");
    expect(html).toContain("View proof");
    expect(html).toContain("Verify");
    expect(html).toContain("Reject");
  });

  it("renders the empty state when the queue is clear", () => {
    const html = renderToString(<VerificationsClient initial={[]} />);
    expect(html).toContain("No verification requests waiting");
  });
});
