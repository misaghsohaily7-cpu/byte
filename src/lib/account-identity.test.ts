import { describe, expect, it } from "vitest";
import {
  accountCodeFor,
  membershipCodeFor,
  resolvePanelKind,
} from "@/lib/account-identity";

describe("account & membership identity codes and strict panel isolation", () => {
  it("generates deterministic, unique prefixed codes per entity kind", () => {
    const adminCode = accountCodeFor({ userId: "u-1", role: "admin" });
    const editorCode = accountCodeFor({ userId: "u-2", role: "editor" });
    const editorCode2 = accountCodeFor({ userId: "u-3", role: "editor" });
    const partnerCode = accountCodeFor({ userId: "u-4", role: "user", partnerId: "p-1" });
    const userCode = accountCodeFor({ userId: "u-5", role: "user" });

    expect(adminCode).toMatch(/^ADM-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(editorCode).toMatch(/^EDT-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(partnerCode).toMatch(/^PRT-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(userCode).toMatch(/^USR-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(editorCode).not.toBe(editorCode2);
    expect(accountCodeFor({ userId: "u-2", role: "editor" })).toBe(editorCode);
  });

  it("generates PRO and LAB membership pass codes from active subscriptions", () => {
    const proCode = membershipCodeFor({ subscriptionId: "sub-pro-1", accessLevel: "pro" });
    const labCode = membershipCodeFor({ subscriptionId: "sub-lab-1", accessLevel: "club" });

    expect(proCode).toMatch(/^PRO-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(labCode).toMatch(/^LAB-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(membershipCodeFor({ subscriptionId: "sub-1", accessLevel: "public" })).toBeNull();
    expect(membershipCodeFor({ subscriptionId: null, accessLevel: "pro" })).toBeNull();
  });

  it("isolates admin, partner, editor, and plain user panels deterministically", () => {
    expect(resolvePanelKind({ role: "admin", hasPartner: false })).toBe("admin");
    expect(resolvePanelKind({ role: "user", hasPartner: true, creatorEnabled: false })).toBe("partner");
    expect(resolvePanelKind({ role: "editor", hasPartner: false })).toBe("editor");
    expect(resolvePanelKind({ role: "user", creatorEnabled: true, hasPartner: false })).toBe("editor");
    expect(resolvePanelKind({ role: "user", creatorEnabled: false, hasPartner: false })).toBe("user");
  });
});
