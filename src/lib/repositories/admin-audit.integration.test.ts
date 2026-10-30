import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { listAdminAuditEvents } from "./admin-audit";
import { grantMembership, extendMembership, revokeMembership } from "./members";
import { updateUserAdmin } from "./users";
import { setContentPublished } from "./content";
import { deleteAdminArticle } from "./articles";
import { deleteAdminProduct, updateAdminProduct } from "./products";
import type { ProductUpdateData } from "./products";

vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: vi.fn(() => []) }));

const actorEmail = "bw032-audit-admin@byte.test";
const targetEmail = "bw032-audit-user@byte.test";
let actorId = "";
let targetId = "";
let verticalId = "";
const articleSlug = `bw032-audit-${randomUUID()}`;
const productSlug = `bw032-audit-${randomUUID()}`;

beforeAll(async () => {
  const oldActor = await db.user.findUnique({ where: { email: actorEmail }, select: { id: true } });
  const oldTarget = await db.user.findUnique({ where: { email: targetEmail }, select: { id: true } });
  if (oldActor) await db.adminAuditEvent.deleteMany({ where: { actorId: oldActor.id } });
  if (oldTarget) await db.membershipAuditEvent.deleteMany({ where: { targetUserId: oldTarget.id } });
  await db.user.deleteMany({ where: { email: { in: [actorEmail, targetEmail] } } });
  const passwordHash = await bcrypt.hash("ByteAuditFixturePassword123", 10);
  const actor = await db.user.create({ data: { email: actorEmail, username: "bw032_audit_admin", role: "admin", passwordHash, emailVerifiedAt: new Date() } });
  const target = await db.user.create({ data: { email: targetEmail, username: "bw032_audit_user", role: "user", passwordHash, emailVerifiedAt: new Date() } });
  const vertical = await db.vertical.findFirst({ select: { id: true } });
  if (!vertical) throw new Error("The isolated test database must be seeded with a vertical.");
  actorId = actor.id;
  targetId = target.id;
  verticalId = vertical.id;
});

afterAll(async () => {
  if (actorId) await db.adminAuditEvent.deleteMany({ where: { actorId } });
  if (targetId) await db.membershipAuditEvent.deleteMany({ where: { targetUserId: targetId } });
  await db.article.deleteMany({ where: { slug: articleSlug } });
  await db.product.deleteMany({ where: { slug: productSlug } });
  await db.user.deleteMany({ where: { email: { in: [actorEmail, targetEmail] } } });
});

describe("admin audit on isolated PostgreSQL", () => {
  it("atomically records role and manual membership changes with safe before/after snapshots", async () => {
    const roleChange = await updateUserAdmin(targetId, { role: "editor" }, actorId);
    expect(roleChange.ok).toBe(true);

    const plan = await db.membershipPlan.findFirst({ where: { isActive: true }, select: { id: true } });
    if (!plan) throw new Error("The isolated test database must be seeded with an active plan.");

    const granted = await grantMembership({ userId: targetId, planId: plan.id, days: 30, actorId });
    expect(granted).toEqual({ ok: true });
    await expect(grantMembership({ userId: targetId, planId: plan.id, days: 30, actorId })).resolves.toEqual({ ok: false, code: "already_active" });
    const subscription = await db.subscription.findFirstOrThrow({ where: { userId: targetId, source: "manual" }, select: { id: true } });

    await expect(extendMembership(subscription.id, 14, actorId)).resolves.toEqual({ ok: true });
    await expect(revokeMembership(subscription.id, actorId)).resolves.toBe(true);

    const roleAudit = await db.adminAuditEvent.findFirstOrThrow({ where: { actorId, entityId: targetId, action: "user_admin_access_updated" } });
    expect(roleAudit.beforeJson).toMatchObject({ role: "user", isActive: true });
    expect(roleAudit.afterJson).toMatchObject({ role: "editor", isActive: true });
    const membershipAudit = await db.membershipAuditEvent.findMany({ where: { actorId, targetUserId: targetId }, orderBy: { createdAt: "asc" } });
    expect(membershipAudit.map((event) => event.action)).toEqual(["manual_membership_granted", "membership_extended", "membership_revoked"]);
    expect(membershipAudit[0].beforeJson).toMatchObject({ activeMembership: false });
    expect(membershipAudit[0].afterJson).toMatchObject({ planId: plan.id, days: 30, status: "active" });
    expect(membershipAudit[1].beforeJson).toMatchObject({ status: "active" });
    expect(membershipAudit[1].afterJson).toMatchObject({ days: 14, status: "active" });
    expect(membershipAudit[2].beforeJson).toMatchObject({ status: "active" });
    expect(membershipAudit[2].afterJson).toMatchObject({ status: "cancelled" });

    const visible = await listAdminAuditEvents(1000);
    const safeEvent = visible.find((event) => event.id === roleAudit.id);
    expect(safeEvent).toMatchObject({ actorEmail, action: "user_admin_access_updated" });
    expect(Object.keys(safeEvent ?? {}).sort()).toEqual(["action", "actorEmail", "after", "before", "createdAt", "entityId", "entityType", "id"]);
    expect(JSON.stringify(safeEvent)).not.toMatch(/password|token|secret|credential/i);
  });

  it("records publish, product-price, and delete changes with allowlisted snapshots", async () => {
    const article = await db.article.create({ data: {
      slug: articleSlug,
      verticalId,
      titleFa: "مقالهٔ آزمایش audit",
      titleEn: "Audit test article",
      excerptFa: "متن آزمایشی",
      excerptEn: "Test excerpt",
      bodyFa: [],
      bodyEn: [],
      cover: "/placeholder.svg",
      publishDate: new Date(),
      published: false,
      statusFa: "draft",
      statusEn: "draft",
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
      authorId: actorId,
    } });
    await expect(setContentPublished("article", article.id, true, actorId)).resolves.toMatchObject({ id: article.id, published: true });
    const publishAudit = await db.adminAuditEvent.findFirstOrThrow({ where: { actorId, entityId: article.id, action: "content_publication_changed" } });
    expect(publishAudit.beforeJson).toEqual({ published: false });
    expect(publishAudit.afterJson).toEqual({ published: true });
    await expect(deleteAdminArticle(article.id, actorId)).resolves.toBe(true);
    const articleDeleteAudit = await db.adminAuditEvent.findFirstOrThrow({ where: { actorId, entityId: article.id, action: "content_deleted" } });
    expect(articleDeleteAudit.beforeJson).toMatchObject({ slug: articleSlug, titleFa: "مقالهٔ آزمایش audit", published: true });
    expect(articleDeleteAudit.afterJson).toEqual({ deleted: true });

    const product = await db.product.create({ data: {
      slug: productSlug,
      verticalId,
      nameFa: "محصول آزمایش audit",
      nameEn: "Audit test product",
      blurbFa: "متن آزمایشی",
      blurbEn: "Test blurb",
      priceFa: "۱۰۰ تومان",
      priceEn: "$1",
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    } });
    const update: ProductUpdateData = { priceFa: null };
    await expect(updateAdminProduct(product.id, update, actorId)).resolves.toBe(true);
    const priceAudit = await db.adminAuditEvent.findFirstOrThrow({ where: { actorId, entityId: product.id, action: "product_price_changed" } });
    expect(priceAudit.beforeJson).toEqual({ priceFa: "۱۰۰ تومان", priceEn: "$1", priceAmountToman: null });
    expect(priceAudit.afterJson).toEqual({ priceFa: null, priceEn: "$1", priceAmountToman: null });
    await expect(deleteAdminProduct(product.id, actorId)).resolves.toBe(true);
    const productDeleteAudit = await db.adminAuditEvent.findFirstOrThrow({ where: { actorId, entityId: product.id, action: "content_deleted" } });
    expect(productDeleteAudit.beforeJson).toMatchObject({ slug: productSlug, priceFa: null, priceEn: "$1" });
    expect(productDeleteAudit.afterJson).toEqual({ deleted: true });
  });
});
