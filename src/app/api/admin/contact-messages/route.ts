import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { readBoundedJson } from "@/lib/bounded-json";
import {
  contactMessageStatusSchema,
  deleteContactMessage,
  deleteContactMessageSchema,
  listContactMessages,
  updateContactMessage,
  updateContactMessageSchema,
  type ContactMessageStatus,
} from "@/lib/contact-messages";

const MAX_ADMIN_BODY_BYTES = 16 * 1024;

export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");
  const rawStatus = searchParams.get("status");

  let filter: ContactMessageStatus | "all" = "all";
  if (rawStatus && rawStatus !== "all") {
    const parsedStatus = contactMessageStatusSchema.safeParse(rawStatus);
    if (!parsedStatus.success) {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    }
    filter = parsedStatus.data;
  }

  try {
    const { messages, counts } = await listContactMessages(filter);
    if (scope === "counts") {
      return NextResponse.json({ counts });
    }
    return NextResponse.json({ messages, counts });
  } catch (error) {
    console.error("[api/admin/contact-messages GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await readBoundedJson(request, MAX_ADMIN_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.reason === "too_large" ? "too_large" : "invalid_json" },
      { status: body.reason === "too_large" ? 413 : 400 },
    );
  }

  const parsed = updateContactMessageSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const updated = await updateContactMessage(parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, message: updated });
  } catch (error) {
    console.error("[api/admin/contact-messages PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const { searchParams } = new URL(request.url);
  let idParam = searchParams.get("id");
  if (!idParam) {
    const body = await readBoundedJson(request, 4 * 1024);
    if (!body.ok) {
      return NextResponse.json(
        { error: body.reason === "too_large" ? "too_large" : "invalid_json" },
        { status: body.reason === "too_large" ? 413 : 400 },
      );
    }
    const parsedBody = deleteContactMessageSchema.safeParse(body.value);
    if (!parsedBody.success) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
    idParam = parsedBody.data.id;
  } else {
    const parsedQuery = deleteContactMessageSchema.safeParse({ id: idParam });
    if (!parsedQuery.success) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
    idParam = parsedQuery.data.id;
  }

  try {
    const deleted = await deleteContactMessage(idParam);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id: idParam });
  } catch (error) {
    console.error("[api/admin/contact-messages DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
