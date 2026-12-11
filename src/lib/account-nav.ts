/**
 * N1 — ROLE-AWARE ACCOUNT NAVIGATION (pure, client-safe).
 *
 * THE single role→destinations matrix the header chip, the account menu
 * and the mobile drawer all read from — one place defines what each role
 * sees, so the three surfaces can never drift. Server side builds the
 * AccountView (src/lib/account.ts); nothing here touches the DB.
 *
 * Labels are key-referenced (ui.json "acct" block) — this file owns only
 * the ROUTES and the mono LTR chrome labels (ADMIN/EDITOR/PARTNER/ME,
 * PANEL), which are by design NOT translated (§4 bilingual rules).
 */

export type AccountRole = "admin" | "editor" | "staff" | "user";

export interface AccountView {
  role: AccountRole;
  /** a Partner row exists for this user (any status — pending applications count) */
  isPartner: boolean;
  /** raw Partner.status ("approved" | "pending" | "suspended" | …) when isPartner */
  partnerStatus?: string;
  email: string;
  /** D4 — independent creator studio access, alongside the account role */
  isCreator?: boolean;
}

/** ui.json acct keys driving the bilingual menu lines. */
export type AccountMenuKey =
  | "admin_panel"
  | "editor_panel"
  | "creator_studio"
  | "partner_dash"
  | "app_status"
  | "my_dash"
  | "favorites";

export interface AccountMenuItem {
  key: AccountMenuKey;
  href: string;
}

export interface AccountDestinations {
  /** mono chip label on the account trigger */
  triggerLabel: "ADMIN" | "EDITOR" | "PARTNER" | "ME";
  /** desktop one-click shortcut beside the cart (null → no quick chip) */
  quickChip: { href: string; label: "PANEL" | "PARTNER" | "ME" } | null;
  /** dropdown/drawer items IN ORDER (Sign Out is appended by the surfaces) */
  items: AccountMenuItem[];
}

const isPanel = (role: AccountRole) => role === "admin" || role === "editor" || role === "staff";

export function accountDestinations(account: AccountView): AccountDestinations {
  const { role, isPartner, partnerStatus } = account;
  const approvedPartner = isPartner && partnerStatus === "approved";

  /* trigger label priority: panel roles win, then partner, then plain ME.
     (an editor who also sells is still EDITOR on the trigger — the menu
     carries BOTH destinations.) */
  const triggerLabel =
    role === "admin" ? "ADMIN" : isPanel(role) ? "EDITOR" : isPartner ? "PARTNER" : "ME";

  /* quick chip (desktop, one click, no menu): staff→PANEL, APPROVED
     partner→PARTNER, everyone else signed-in→ME (pending/suspended
     partners land on /me — their application status is one menu tap). */
  const quickChip: AccountDestinations["quickChip"] = role === "admin"
    ? { href: "/admin", label: "PANEL" }
    : isPanel(role) || account.isCreator
      ? { href: "/creator/panel", label: "PANEL" }
    : approvedPartner
      ? { href: "/partner/panel", label: "PARTNER" }
      : { href: "/me", label: "ME" };

  const items: AccountMenuItem[] = [];
  if (role === "admin") items.push({ key: "admin_panel", href: "/admin" });
  else if (isPanel(role)) items.push({ key: "editor_panel", href: "/creator/panel" }); // staff ≡ editor
  if (account.isCreator) items.push({ key: "creator_studio", href: "/creator/panel" });
  if (isPartner) {
    items.push(
      approvedPartner
        ? { key: "partner_dash", href: "/partner/panel" }
        : { key: "app_status", href: "/partner/panel" },
    );
  }
  items.push({ key: "my_dash", href: "/me" }, { key: "favorites", href: "/favorites" });

  return { triggerLabel, quickChip, items };
}
