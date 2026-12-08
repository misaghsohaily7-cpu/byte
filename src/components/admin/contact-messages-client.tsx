"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Mail,
  MailOpen,
  Phone,
  RotateCw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminFilterBar,
  AdminLoadingCard,
} from "@/components/admin/admin-ui";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import type {
  ContactMessage,
  ContactMessageCounts,
  ContactMessageStatus,
} from "@/lib/contact-messages";

type Filter = "all" | ContactMessageStatus;

const FILTERS: { key: Filter; fa: string; en: string }[] = [
  { key: "all", fa: "همه", en: "All" },
  { key: "new", fa: "جدید", en: "New" },
  { key: "read", fa: "خوانده‌شده", en: "Read" },
  { key: "resolved", fa: "بسته‌شده", en: "Resolved" },
];

const TOPIC_LABELS: Record<string, { fa: string; en: string }> = {
  general: { fa: "عمومی", en: "General" },
  order: { fa: "سفارش و فروشگاه", en: "Order & Shop" },
  recipe: { fa: "دستورپخت و محتوا", en: "Recipes & Content" },
  partnership: { fa: "همکاری", en: "Partnership" },
  support: { fa: "پشتیبانی", en: "Support" },
};

function statusLabel(status: ContactMessageStatus, isFa: boolean): string {
  if (status === "new") return isFa ? "جدید" : "New";
  if (status === "read") return isFa ? "خوانده‌شده" : "Read";
  return isFa ? "بسته‌شده" : "Resolved";
}

function statusBadgeVariant(status: ContactMessageStatus) {
  if (status === "new") return "solidBrand" as const;
  if (status === "read") return "mustard" as const;
  return "success" as const;
}

function formatDateTime(iso: string, isFa: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(isFa ? "fa-IR" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return iso;
  }
}

export function ContactMessagesClient() {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [counts, setCounts] = useState<ContactMessageCounts>({
    all: 0,
    new: 0,
    read: 0,
    resolved: 0,
  });
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [pendingDelete, setPendingDelete] = useState<ContactMessage | null>(null);

  const load = useCallback(async (statusFilter: Filter) => {
    try {
      const res = await fetch(`/api/admin/contact-messages?status=${statusFilter}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Failed to load messages (${res.status})`);
      const data = (await res.json()) as {
        messages?: ContactMessage[];
        counts?: ContactMessageCounts;
      };
      setLoadError(null);
      setMessages(data.messages ?? []);
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load messages");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/contact-messages?status=${filter}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load messages (${res.status})`);
        return (await res.json()) as {
          messages?: ContactMessage[];
          counts?: ContactMessageCounts;
        };
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadError(null);
        setMessages(data.messages ?? []);
        if (data.counts) setCounts(data.counts);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load messages");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filter]);

  function refresh() {
    setLoading(true);
    setLoadError(null);
    void load(filter);
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return messages;
    return messages.filter((msg) =>
      [msg.name, msg.email, msg.phone ?? "", msg.topic, msg.message, msg.adminNote ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [messages, query]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = useMemo(
    () => sliceAdminPage(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  );

  async function patchMessage(
    id: string,
    payload: { status?: ContactMessageStatus; adminNote?: string | null },
    successMsg: string,
  ) {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/contact-messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      if (!res.ok) {
        toast({
          title: text("به‌روزرسانی پیام ناموفق بود", "Failed to update message"),
          variant: "destructive",
        });
        return;
      }
      toast({ title: successMsg });
      await load(filter);
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/contact-messages?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast({
          title: text("حذف پیام ناموفق بود", "Failed to delete message"),
          variant: "destructive",
        });
        return;
      }
      toast({ title: text("پیام حذف شد", "Message deleted") });
      setPendingDelete(null);
      await load(filter);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div dir={dir} className="space-y-4">
      <AdminFilterBar className="justify-between">
        <Tabs
          value={filter}
          onValueChange={(value) => {
            setFilter(value as Filter);
            setPage(1);
          }}
        >
          <TabsList className="h-auto flex-wrap">
            {FILTERS.map((item) => (
              <TabsTrigger key={item.key} value={item.key} className="gap-1.5 text-xs">
                <span>{text(item.fa, item.en)}</span>
                <Badge variant="outline" size="xs" className="tabular-nums">
                  {num(counts[item.key])}
                </Badge>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-1 flex-wrap items-center gap-2 sm:max-w-sm sm:justify-end">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={text("جستجو در نام، ایمیل یا متن…", "Search name, email, or message…")}
              className="h-9 ps-8 text-xs"
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={loading}>
            <RotateCw className="h-3.5 w-3.5" aria-hidden />
            <span>{text("بروزرسانی", "Refresh")}</span>
          </Button>
        </div>
      </AdminFilterBar>

      {loading ? (
        <AdminLoadingCard />
      ) : loadError ? (
        <AdminErrorCard message={loadError} onRetry={refresh} />
      ) : visible.length === 0 ? (
        <AdminEmptyState
          icon={<Mail className="h-6 w-6" aria-hidden />}
          message={text(
            "پیامی در این بخش نیست — وقتی کاربری از صفحهٔ تماس با بایت پیام ارسال کند، اینجا نمایش داده می‌شود.",
            "No messages in this view — submissions from /contact will appear here.",
          )}
        />
      ) : (
        <div className="space-y-3">
          {visible.map((msg) => {
            const isBusy = busyId === msg.id;
            const draftNote = noteDrafts[msg.id] ?? msg.adminNote ?? "";
            const noteChanged = draftNote.trim() !== (msg.adminNote ?? "").trim();
            const topicLabel = TOPIC_LABELS[msg.topic]
              ? text(TOPIC_LABELS[msg.topic].fa, TOPIC_LABELS[msg.topic].en)
              : msg.topic;

            return (
              <Surface key={msg.id} variant="raised-sm" className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-ink">{msg.name}</span>
                      <Badge variant={statusBadgeVariant(msg.status)} size="xs">
                        {statusLabel(msg.status, isFa)}
                      </Badge>
                      <Badge variant="outline" size="xs">
                        {topicLabel}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                      <a
                        href={`mailto:${msg.email}`}
                        dir="ltr"
                        className="inline-flex items-center gap-1 font-mono text-[11px] hover:text-brand-deep hover:underline"
                      >
                        <Mail className="h-3 w-3" aria-hidden />
                        {msg.email}
                      </a>
                      {msg.phone && (
                        <a
                          href={`tel:${msg.phone}`}
                          dir="ltr"
                          className="inline-flex items-center gap-1 font-mono text-[11px] hover:text-brand-deep hover:underline"
                        >
                          <Phone className="h-3 w-3" aria-hidden />
                          {msg.phone}
                        </a>
                      )}
                      <span className="text-[11px] text-ink-soft">
                        {formatDateTime(msg.createdAt, isFa)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {msg.status !== "read" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={isBusy}
                        onClick={() =>
                          void patchMessage(
                            msg.id,
                            { status: "read" },
                            text("وضعیت پیام «خوانده‌شده» ثبت شد", "Marked as read"),
                          )
                        }
                      >
                        <MailOpen className="h-3.5 w-3.5" aria-hidden />
                        <span>{text("خوانده‌شده", "Mark read")}</span>
                      </Button>
                    )}
                    {msg.status !== "resolved" && (
                      <Button
                        type="button"
                        variant="default"
                        size="xs"
                        disabled={isBusy}
                        onClick={() =>
                          void patchMessage(
                            msg.id,
                            { status: "resolved" },
                            text("پیام بسته شد", "Marked as resolved"),
                          )
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                        <span>{text("بسته‌شده", "Resolve")}</span>
                      </Button>
                    )}
                    {msg.status !== "new" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={isBusy}
                        onClick={() =>
                          void patchMessage(
                            msg.id,
                            { status: "new" },
                            text("پیام به وضعیت «جدید» برگشت", "Reopened as new"),
                          )
                        }
                      >
                        <span>{text("بازگشایی", "Reopen")}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={isBusy}
                      aria-label={text("حذف پیام", "Delete message")}
                      onClick={() => setPendingDelete(msg)}
                      className="text-brand-deep hover:border-brand-deep"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  </div>
                </div>

                <p className="whitespace-pre-wrap rounded-base border border-line bg-cream/60 p-3 text-sm leading-6 text-ink">
                  {msg.message}
                </p>

                <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor={`note-${msg.id}`}
                      className="block text-[11px] font-semibold text-ink-soft"
                    >
                      {text("یادداشت داخلی مدیر", "Internal admin note")}
                    </label>
                    <Textarea
                      id={`note-${msg.id}`}
                      value={draftNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [msg.id]: e.target.value.slice(0, 1000) }))
                      }
                      rows={2}
                      disabled={isBusy}
                      placeholder={text("یادداشت پیگیری یا نتیجهٔ پاسخ…", "Follow-up note or response summary…")}
                      className="text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy || !noteChanged}
                    onClick={() =>
                      void patchMessage(
                        msg.id,
                        { adminNote: draftNote.trim() || null },
                        text("یادداشت ذخیره شد", "Admin note saved"),
                      )
                    }
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden />
                    <span>{text("ذخیره یادداشت", "Save note")}</span>
                  </Button>
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      {filtered.length > 0 && (
        <AdminListPagination
          total={filtered.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {text("حذف پیام تماس؟", "Delete contact message?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? text(
                    `پیام ارسال‌شده توسط «${pendingDelete.name}» برای همیشه حذف خواهد شد.`,
                    `The message from "${pendingDelete.name}" will be permanently removed.`,
                  )
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{text("انصراف", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmDelete()}>
              {text("حذف پیام", "Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
