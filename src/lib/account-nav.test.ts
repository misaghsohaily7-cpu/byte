import { describe, expect, it } from "vitest";
import { accountDestinations, type AccountView } from "./account-nav";

const acct = (over: Partial<AccountView>): AccountView => ({
  role: "user",
  isPartner: false,
  email: "x@y.z",
  ...over,
});

describe("accountDestinations — N1 role matrix", () => {
  it("maps every role to its trigger label, quick chip and ordered items", () => {
    /* admin → ADMIN chip, PANEL shortcut, FIRST item Admin Panel */
    expect(accountDestinations(acct({ role: "admin" }))).toEqual({
      triggerLabel: "ADMIN",
      quickChip: { href: "/admin", label: "PANEL" },
      items: [
        { key: "admin_panel", href: "/admin" },
        { key: "my_dash", href: "/me" },
        { key: "favorites", href: "/favorites" },
      ],
    });

    /* editor AND legacy staff → EDITOR chip + Creator Panel (merged workspace) */
    for (const role of ["editor", "staff"] as const) {
      const d = accountDestinations(acct({ role }));
      expect(d.triggerLabel).toBe("EDITOR");
      expect(d.items[0]).toEqual({ key: "editor_panel", href: "/creator/panel" });
      expect(d.quickChip).toEqual({ href: "/creator/panel", label: "PANEL" });
    }

    const creatorEditor = accountDestinations(acct({ role: "editor", isCreator: true }));
    expect(creatorEditor.quickChip).toEqual({ href: "/creator/panel", label: "PANEL" });
    expect(creatorEditor.items).toContainEqual({ key: "creator_studio", href: "/creator/panel" });

    /* approved partner (role user) → PARTNER chip, PARTNER shortcut,
       Partner Dashboard item */
    expect(accountDestinations(acct({ isPartner: true, partnerStatus: "approved" }))).toEqual({
      triggerLabel: "PARTNER",
      quickChip: { href: "/partner/panel", label: "PARTNER" },
      items: [
        { key: "partner_dash", href: "/partner/panel" },
        { key: "my_dash", href: "/me" },
        { key: "favorites", href: "/favorites" },
      ],
    });

    /* pending partner → PARTNER chip but ME shortcut (spec: others→/me),
       Application Status item */
    const pending = accountDestinations(acct({ isPartner: true, partnerStatus: "pending" }));
    expect(pending.quickChip).toEqual({ href: "/me", label: "ME" });
    expect(pending.items[0]).toEqual({ key: "app_status", href: "/partner/panel" });

    /* suspended partner → same status page (NOT the dashboard) */
    expect(
      accountDestinations(acct({ isPartner: true, partnerStatus: "suspended" })).items[0],
    ).toEqual({ key: "app_status", href: "/partner/panel" });

    /* plain user → ME chip, no panel/partner items, favorites present */
    expect(accountDestinations(acct({ role: "user" }))).toEqual({
      triggerLabel: "ME",
      quickChip: { href: "/me", label: "ME" },
      items: [
        { key: "my_dash", href: "/me" },
        { key: "favorites", href: "/favorites" },
      ],
    });

    const creatorOnly = accountDestinations(acct({ role: "user", isCreator: true }));
    expect(creatorOnly.quickChip).toEqual({ href: "/creator/panel", label: "PANEL" });
    expect(creatorOnly.items[0]).toEqual({ key: "creator_studio", href: "/creator/panel" });

    /* admin who is ALSO an approved partner → panel first, partner second */
    const both = accountDestinations(acct({ role: "admin", isPartner: true, partnerStatus: "approved" }));
    expect(both.triggerLabel).toBe("ADMIN");
    expect(both.items.map((i) => i.key)).toEqual(["admin_panel", "partner_dash", "my_dash", "favorites"]);
  });
});
