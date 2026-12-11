import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { accountCodeFor } from "@/lib/account-identity";
import { isValidNewPassword } from "@/lib/password-policy";
import { adminCreatePartnerWithAccount, listAdminPartners } from "@/lib/repositories/partners";
import { isSafeExternalUrl } from "@/lib/safe-external-url";
import { usernameSchema } from "@/lib/username";

/**
 * GET /api/admin/partners?status=all|pending|approved|rejected|suspended
 * POST /api/admin/partners — admin creates a verified Partner + User account.
 */
export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const status = new URL(request.url).searchParams.get("status") ?? "all";
  const partners = await listAdminPartners(status);
  return NextResponse.json({
    partners: partners.map((p) => ({
      ...p,
      partnerCode:
        (p as { partnerCode?: string | null }).partnerCode ??
        accountCodeFor({ userId: "", role: "user", partnerId: p.id }),
    })),
  });
}

const createPartnerSchema = z.object({
  name: z.string().trim().min(2).max(40),
  email: z.string().trim().email().max(254),
  username: usernameSchema,
  password: z.string().refine(isValidNewPassword).optional(),
  businessName: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(80).optional(),
  commissionRate: z.coerce.number().min(0).max(50).optional().default(15),
  bioFa: z.string().trim().max(500).optional().nullable(),
  bioEn: z.string().trim().max(500).optional().nullable(),
  website: z
    .string()
    .trim()
    .max(200)
    .refine(isSafeExternalUrl, "Must be an absolute HTTP(S) URL")
    .optional()
    .nullable(),
  instagram: z.string().trim().max(100).optional().nullable(),
  verticalIds: z.array(z.string().trim().min(1)).max(10).optional().default([]),
});

function generatePassword(): string {
  return randomBytes(12).toString("base64url");
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await request.json().catch(() => null);
  const parsed = createPartnerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const password = parsed.data.password ?? generatePassword();
  try {
    const created = await adminCreatePartnerWithAccount({
      ...parsed.data,
      password,
    });
    return NextResponse.json(
      {
        partner: {
          id: created.id,
          partnerCode:
            (created as { partnerCode?: string | null }).partnerCode ??
            accountCodeFor({ userId: "", role: "user", partnerId: created.id }),
          businessName: created.businessName,
          slug: created.slug,
          status: created.status,
          commissionRate: created.commissionRate,
          isTrusted: created.isTrusted,
          createdAt: created.createdAt.toISOString(),
          ownerEmail: created.user.email,
          ownerName: created.user.name,
          verticals: created.verticals.map((v) => ({
            id: v.id,
            nameEn: v.nameEn,
            nameFa: v.nameFa,
          })),
          productCount: created._count.products,
          recipeCount: created._count.recipes,
        },
        credentials: {
          loginUrl: "/login?mode=partner",
          username: parsed.data.username,
          email: created.user.email,
          password,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    if ((error as { code?: string }).code === "P2002") {
      const target = (error as { meta?: { target?: unknown } }).meta?.target;
      const field =
        Array.isArray(target) && target.includes("username")
          ? "username_taken"
          : Array.isArray(target) && target.includes("slug")
            ? "slug_taken"
            : "email_taken";
      return NextResponse.json({ error: field }, { status: 409 });
    }
    console.error("[api/admin/partners POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
