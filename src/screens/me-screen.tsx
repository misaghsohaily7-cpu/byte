"use client";

/**
 * /me — MY.ACCOUNT (C5-2; R2: real server route — metadata lives in the page).
 * Protected BYTE.ID file: profile card (name edit via PATCH /api/me +
 * session update()), then a tab strip — FAVORITES (typed shelf: recipes /
 * products / articles) · FORMULAS · COMMENTS · PAYMENT HISTORY.
 *
 * Tabs live in the URL (?tab=favorites|formulas|comments|payments) like every other
 * BYTE screen state. Signed-out visitors are bounced to /login.
 */

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Award,
  BookOpenText,
  Calculator,
  Check,
  ChefHat,
  Copy,
  CreditCard,
  Heart,
  History,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  Truck,
  Crown,
  LoaderCircle,
  LogOut,
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites, type FavType } from "@/context/favorites-context";
import { useMyFormulas } from "@/hooks/use-my-formulas";
import { UI, formulaHydration, useContent } from "@/data/client";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import {
  EMPTY_KITCHEN_ACTIVITY,
  KITCHEN_ACTIVITY_EVENT,
  clearKitchenActivity,
  computeKitchenMilestones,
  loadKitchenActivity,
  type KitchenActivityState,
} from "@/lib/kitchen-activity";
import { toPersianDigits } from "@/lib/design/numbers";
import { PageHero } from "@/components/layout/page-hero";
import { PageSection } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Surface } from "@/components/ui/surface";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ProductCard } from "@/components/retro/product-card";
import { ArticleCard } from "@/components/retro/article-card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { usernameSchema, memberProfileHref } from "@/lib/username";
import { MembershipStatusChip } from "@/screens/club-screen";
import { VerticalPixelMark } from "@/components/brand/vertical-pixel-mark";
import type { MembershipView } from "@/lib/repositories/members";
import type { MyShopOrderView } from "@/lib/repositories/shop-fulfillments";

const ChangePasswordCard = dynamic(() =>
  import("@/components/auth/change-password-card").then((m) => m.ChangePasswordCard),
);
const GoogleAccountLinkCard = dynamic(() =>
  import("@/components/auth/google-account-link-card").then((m) => m.GoogleAccountLinkCard),
);
const SmsPreferencesCard = dynamic(() =>
  import("@/components/auth/sms-preferences-card").then((m) => m.SmsPreferencesCard),
);

type MeUser = {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  role: string;
  createdAt: string;
};

type MePayload = {
  user: MeUser;
  counts: { favorites: number; formulas: number; comments: number; payments: number };
};

type MeTab = "favorites" | "formulas" | "activity" | "comments" | "payments";
const TABS: MeTab[] = ["favorites", "formulas", "activity", "comments", "payments"];
const TAB_KEY: Partial<Record<MeTab, string>> = {
  favorites: "tab_favorites",
  formulas: "tab_formulas",
  comments: "tab_comments",
  payments: "tab_payments",
};

type MyPayment = {
  orderRef: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
  planNameFa?: string | null;
  planNameEn?: string | null;
  membershipPeriod?: { startedAt: string; expiresAt: string } | null;
};

export function MeScreen() {
  const { getVariation, getRecipeBySlug, getProductBySlug, getArticleBySlug } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.me as Record<string, string>;
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { favorites } = useFavorites();
  const { list: formulas, remove } = useMyFormulas();
  const [activity, setActivity] = useState<KitchenActivityState>(EMPTY_KITCHEN_ACTIVITY);
  const milestones = computeKitchenMilestones(activity);

  const tabTitle = (key: MeTab): string => {
    if (key === "activity") return isFa ? "آشپزخانه من" : "Kitchen";
    const k = TAB_KEY[key];
    return k ? t(ui, k) : key;
  };

  useEffect(() => {
    const sync = () => setActivity(loadKitchenActivity());
    sync();
    window.addEventListener(KITCHEN_ACTIVITY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(KITCHEN_ACTIVITY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    void import("@/lib/kitchen-activity").then((m) =>
      (m as { syncKitchenActivityWithCloud?: () => Promise<void> }).syncKitchenActivityWithCloud?.(),
    );
  }, [status]);

  /* -------- guard: bounce signed-out visitors to /login -------- */
  useEffect(() => {
    if (status === "unauthenticated") {
      const query = searchParams.toString();
      const requestedPath = pathname + (query ? "?" + query : "");
      router.replace("/login?next=" + encodeURIComponent(requestedPath));
    }
  }, [status, router, pathname, searchParams]);

  /* -------- profile payload (counts + member since) -------- */
  const [me, setMe] = useState<MePayload | null>(null);
  const [meFailed, setMeFailed] = useState(false);
  useEffect(() => {
    if (status !== "authenticated") return;
    let ok = true;
    void (async () => {
      try {
        const res = await fetch("/api/me");
        if (!res.ok) throw new Error(`me_${res.status}`);
        const data = (await res.json()) as MePayload;
        if (ok) {
          setMe(data);
          setMeFailed(false);
        }
      } catch {
        if (ok) setMeFailed(true);
      }
    })();
    return () => {
      ok = false;
    };
  }, [status]);

  /* -------- tab state in the URL (?tab=…) -------- */
  const rawTab = searchParams.get("tab");
  const tab: MeTab = TABS.includes(rawTab as MeTab) ? (rawTab as MeTab) : "favorites";
  function setTab(next: MeTab) {
    const params = new URLSearchParams();
    if (next !== "favorites") params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex flex-1 items-center justify-center bg-cream px-4 py-24">
        <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-ink-soft">
          <span aria-hidden className="h-2.5 w-2.5 animate-blink bg-brand" />
          {isFa ? ui.redirecting_fa : ui.redirecting_en}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: isFa ? ui.title_fa : ui.title_en }]}
        kicker={ui.kicker}
        title={isFa ? ui.title_fa : ui.title_en}
        description={t(ui, "sub")}
        className="[&>div]:md:py-12"
      />

      {/* ---------------- body ---------------- */}
      <PageSection tone="dim" border="none" className="flex-1" containerClassName="py-8 md:py-10">
          <Card className="mb-6 gap-0 overflow-hidden bg-panel-dark p-0 text-panel-text shadow-hard-lg">
            <div className="flex items-center justify-between gap-5 border-b-2 border-panel-text/15 px-5 py-5 sm:px-7 sm:py-6">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-mustard">
                  {isFa ? ui.welcome_fa : ui.welcome_en} · BYTE.ID
                </p>
                <h2 className="mt-2 truncate font-display text-2xl font-bold sm:text-3xl">
                  {isFa ? "سلام، " : "Hello, "}
                  {me?.user.name || session?.user?.name || (me?.user.username ? `@${me.user.username}` : (isFa ? "دوست بایت" : "BYTE friend"))}
                </h2>
                <p className="mt-2 max-w-[62ch] text-sm leading-6 text-panel-muted">
                  {isFa ? ui.welcome_sub_fa : ui.welcome_sub_en}
                </p>
              </div>
              <span aria-hidden className="hidden shrink-0 rounded-base border-2 border-panel-text/20 bg-panel-text p-2 sm:block">
                <PixelCrumb size={64} />
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-7">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-panel-muted">
                {me?.user.username ? `@${me.user.username}` : (isFa ? "حساب کاربری" : "PERSONAL ACCOUNT")}
              </span>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-panel-text/40 bg-transparent text-[10px] text-panel-text shadow-none hover:bg-mustard hover:text-ink"
              >
                <Link href="/recipes">
                  {isFa ? "کشف دستورها" : "EXPLORE RECIPES"}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
            <aside className="order-1 space-y-4 lg:order-2">
              <ProfileCard
                me={me}
                meFailed={meFailed}
                sessionName={session?.user?.name ?? null}
                sessionEmail={session?.user?.email ?? null}
                onUpdateUsername={async (username) => {
                  const res = await fetch("/api/me/username", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ username }),
                  });
                  const payload = (await res.json().catch(() => ({}))) as { error?: string; username?: string };
                  if (!res.ok || !payload.username) throw new Error(payload.error ?? `username_${res.status}`);
                  await update({ username: payload.username });
                  return payload.username;
                }}
                role={session?.user?.role ?? "user"}
                onUpdateName={async (name) => {
                  const res = await fetch("/api/me", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name }),
                  });
                  if (!res.ok) throw new Error(`rename_${res.status}`);
                  await update({ name });
                }}
                onRenamed={(name) => {
                  setMe((prev) => (prev ? { ...prev, user: { ...prev.user, name } } : prev));
                }}
                onUsernameChanged={(username) => {
                  setMe((prev) => (prev ? { ...prev, user: { ...prev.user, username } } : prev));
                }}
              />
              <MembershipCard />
              <ChangePasswordCard />
              {process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true" && session?.user?.email && <GoogleAccountLinkCard />}
              <SmsPreferencesCard />
              <Button
                type="button"
                variant="destructive"
                onClick={() => void signOut({ callbackUrl: "/login" })}
                className="min-h-11 w-full text-[10px] tracking-widest"
              >
                <LogOut className="h-4 w-4" aria-hidden />
                {isFa ? ui.signout_fa : ui.signout_en}
              </Button>
            </aside>

            <div className="order-2 min-w-0 lg:order-1">
              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {([
                  { key: "favorites", icon: Heart, count: me?.counts.favorites ?? favorites.recipes.length + favorites.products.length + favorites.articles.length, color: "text-brand-deep", label: t(ui, "summary_saved") },
                  { key: "formulas", icon: Calculator, count: me?.counts.formulas ?? formulas.length, color: "text-crust", label: t(ui, "summary_formulas") },
                  { key: "activity", icon: ChefHat, count: milestones.totalCooks, color: "text-brand-deep", label: isFa ? "پخت‌های من" : "Cooks" },
                  { key: "comments", icon: MessageCircle, count: me?.counts.comments ?? 0, color: "text-leaf-deep", label: t(ui, "summary_comments") },
                  { key: "payments", icon: ReceiptText, count: me?.counts.payments ?? 0, color: "text-ink", label: t(ui, "summary_payments") },
                ] as const).map((item) => {
                  const Icon = item.icon;
                  return (
                    <Button
                      key={item.key}
                      type="button"
                      variant={tab === item.key ? "mustard" : "outline"}
                      aria-pressed={tab === item.key}
                      onClick={() => setTab(item.key)}
                      aria-label={`${tabTitle(item.key)}: ${item.count}`}
                      className="hover-lift h-auto min-h-24 w-full flex-col items-stretch justify-between whitespace-normal p-3 text-start normal-case tracking-normal"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <Icon className={cn("h-4 w-4", item.color)} aria-hidden />
                        <span dir="ltr" className={cn("font-mono text-lg font-bold", tab === item.key ? "text-ink-on-accent" : "text-ink")}>
                          {String(item.count).padStart(2, "0")}
                        </span>
                      </span>
                      <span className={cn("mt-2 block font-mono text-[9px] font-bold uppercase tracking-wider", tab === item.key ? "text-ink-on-accent/80" : "text-ink-soft")}>
                        {item.label}
                      </span>
                    </Button>
                  );
                })}
              </div>

              <Tabs
                dir={isFa ? "rtl" : "ltr"}
                value={tab}
                onValueChange={(next) => setTab(next as typeof tab)}
              >
                <TabsList
                  aria-label={isFa ? ui.title_fa : ui.title_en}
                  className="grid h-auto w-full grid-cols-2 gap-2 rounded-none border-0 bg-transparent p-0 shadow-none sm:grid-cols-3 lg:grid-cols-5"
                >
                  {TABS.map((key) => (
                    <TabsTrigger
                      key={key}
                      id={`me-tab-${key}`}
                      value={key}
                      className="pressable-sm flex min-h-12 w-full items-center justify-between gap-2 rounded-base border-2 border-border bg-surface px-3 py-2 text-start font-mono text-[10px] font-bold uppercase tracking-wider text-ink hover:bg-cream data-[state=active]:bg-ink data-[state=active]:text-cream"
                    >
                      <span className="truncate">{tabTitle(key)}</span>
                      <span dir="ltr" className={tab === key ? "text-mustard" : "text-brand-deep"}>
                        {key === "favorites"
                          ? String(me?.counts.favorites ?? favorites.recipes.length + favorites.products.length + favorites.articles.length).padStart(2, "0")
                          : key === "formulas"
                            ? String(me?.counts.formulas ?? formulas.length).padStart(2, "0")
                            : key === "activity"
                              ? String(milestones.totalCooks).padStart(2, "0")
                              : key === "comments"
                                ? String(me?.counts.comments ?? 0).padStart(2, "0")
                                : String(me?.counts.payments ?? 0).padStart(2, "0")}
                      </span>
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value={tab} className="mt-5 min-w-0">
                  {tab === "favorites" && <FavoritesTab />}
                  {tab === "formulas" && <FormulasTab />}
                  {tab === "activity" && <ActivityTab />}
                  {tab === "comments" && <CommentsTab />}
                  {tab === "payments" && <PaymentsTab />}
                </TabsContent>
              </Tabs>
            </div>
          </div>
      </PageSection>
    </div>
  );

  /* =================== FAVORITES =================== */

  function FavoritesTab() {
    const [type, setType] = useState<FavType | "all">("all");
    /* resolve slugs through the content data — deleted/renamed entries drop
       silently so counts stay honest against what actually renders */
    const resolved: Record<FavType, string[]> = {
      recipe: favorites.recipes.filter((s) => Boolean(getRecipeBySlug(s))),
      product: favorites.products.filter((s) => Boolean(getProductBySlug(s))),
      article: favorites.articles.filter((s) => Boolean(getArticleBySlug(s))),
    };
    const types: Array<{ key: FavType | "all"; label: string; list: string[]; empty: string; browse: string; browseTo: string }> = [
      {
        key: "all",
        label: isFa ? ui.type_all_fa : ui.type_all_en,
        list: [...resolved.recipe, ...resolved.article, ...resolved.product],
        empty: isFa ? ui.empty_favorites_fa : ui.empty_favorites_en,
        browse: isFa ? ui.browse_recipes_fa : ui.browse_recipes_en,
        browseTo: "/recipes",
      },
      {
        key: "recipe",
        label: t(ui, "type_recipes"),
        list: resolved.recipe,
        empty: isFa ? ui.empty_recipes_fa : ui.empty_recipes_en,
        browse: isFa ? ui.browse_recipes_fa : ui.browse_recipes_en,
        browseTo: "/recipes",
      },
      {
        key: "product",
        label: t(ui, "type_products"),
        list: resolved.product,
        empty: isFa ? ui.empty_products_fa : ui.empty_products_en,
        browse: isFa ? ui.browse_products_fa : ui.browse_products_en,
        browseTo: "/shop",
      },
      {
        key: "article",
        label: t(ui, "type_articles"),
        list: resolved.article,
        empty: isFa ? ui.empty_articles_fa : ui.empty_articles_en,
        browse: isFa ? ui.browse_articles_fa : ui.browse_articles_en,
        browseTo: "/log",
      },
    ];
    const active = types.find((x) => x.key === type)!;

    return (
      <div>
        {/* type chips */}
        <div className="flex flex-wrap gap-2">
          {types.map((x) => (
            <Button
              key={x.key}
              type="button"
              size="sm"
              variant={type === x.key ? "mustard" : "outline"}
              aria-pressed={type === x.key}
              onClick={() => setType(x.key)}
              className="text-[10px] tracking-widest"
            >
              {x.label}
              <span dir="ltr" className="ms-1.5">
                {String(x.list.length).padStart(2, "0")}
              </span>
            </Button>
          ))}
        </div>

        {/* shelf */}
        {active.list.length > 0 ? (
          <div className="mt-6">
            <p className="mb-4 font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
              <span dir="ltr" className="text-brand-deep">
                {String(active.list.length).padStart(2, "0")}
              </span>{" "}
              {isFa ? ui.count_fa : ui.count_en}
            </p>
            <div className="grid gap-6 md:grid-cols-2">
              {type === "all" && (
                <>
                  {favorites.recipes.map((slug) => <FavoriteRecipeCell key={`recipe:${slug}`} slug={slug} />)}
                  {favorites.products.map((slug) => <FavoriteProductCell key={`product:${slug}`} slug={slug} />)}
                  {favorites.articles.map((slug) => <FavoriteArticleCell key={`article:${slug}`} slug={slug} />)}
                </>
              )}
              {type === "recipe" &&
                favorites.recipes.map((slug) => <FavoriteRecipeCell key={slug} slug={slug} />)}
              {type === "product" &&
                favorites.products.map((slug) => <FavoriteProductCell key={slug} slug={slug} />)}
              {type === "article" &&
                favorites.articles.map((slug) => <FavoriteArticleCell key={slug} slug={slug} />)}
            </div>
          </div>
        ) : (
          <Surface variant="dashed" className="mt-6 flex flex-col items-center px-6 py-12 text-center">
            <PixelCrumb size={90} />
            <p className="mt-5 max-w-[42ch] font-display text-lg font-bold leading-relaxed">
              {active.empty}
            </p>
            <Button asChild className="mt-5 text-xs">
              <Link href={active.browseTo}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {active.browse}
              </Link>
            </Button>
          </Surface>
        )}
      </div>
    );
  }

  /** Recipe favorites resolve through the content data — stale slugs drop silently. */
  function FavoriteRecipeCell({ slug }: { slug: string }) {
    const recipe = getRecipeBySlug(slug);
    if (!recipe) return null;
    return <RecipeCard recipe={recipe} />;
  }

  function FavoriteProductCell({ slug }: { slug: string }) {
    const product = getProductBySlug(slug);
    if (!product) return null;
    return <ProductCard product={product} />;
  }

  function FavoriteArticleCell({ slug }: { slug: string }) {
    const article = getArticleBySlug(slug);
    if (!article) return null;
    return <ArticleCard article={article} />;
  }

  /* =================== FORMULAS =================== */

  function FormulasTab() {
    if (formulas.length === 0) {
      return (
        <Surface variant="dashed" className="flex flex-col items-center px-6 py-12 text-center">
          <PixelCrumb size={90} />
          <p className="mt-5 max-w-[42ch] font-display text-lg font-bold leading-relaxed">
            {isFa ? ui.formulas_empty_fa : ui.formulas_empty_en}
          </p>
          <Button asChild className="mt-5 text-xs">
            <Link href="/tools/bread-scaler">{isFa ? ui.formulas_cta_fa : ui.formulas_cta_en}</Link>
          </Button>
        </Surface>
      );
    }

    return (
      <div>
        <p className="mb-4 font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
          <span dir="ltr" className="text-brand-deep">
            {String(formulas.length).padStart(2, "0")}
          </span>{" "}
          {isFa ? ui.tab_formulas_fa : ui.tab_formulas_en}
        </p>
        <ol className="max-h-[34rem] overflow-y-auto surface-raised-sm scrollbar-thin scrollbar-thumb-ink/30">
          {formulas.map((f, i) => {
            const [recipeSlug, variationSlug] = f.key.split("/");
            const canonical = getVariation(recipeSlug ?? "", variationSlug ?? "");
            const hyd = canonical ? formulaHydration(canonical.variation.formula) : null;
            const target =
              f.anchor.totalG ?? (f.anchor.pieces && f.anchor.pieceG ? f.anchor.pieces * f.anchor.pieceG : f.anchor.flourG);
            return (
              <li
                key={f.ts}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-line px-3 py-3 last:border-b-0"
              >
                <span dir="ltr" className="font-mono text-[10px] font-bold text-ink-soft">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs font-bold">
                  {isFa ? f.label_fa : f.label_en}
                </span>
                <span
                  dir="ltr"
                  className="rounded-base border-2 border-border bg-surface-dim px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest"
                >
                  {f.mode}
                </span>
                {hyd !== null && (
                  <span dir="ltr" className="font-mono text-[9px] font-bold text-brand-deep">
                    HYD {hyd.toFixed(1)}%
                  </span>
                )}
                {target !== undefined && (
                  <span dir="ltr" className="font-mono text-[9px] font-bold text-ink-soft">
                    ≈ {Math.round(target).toLocaleString("en-US")} G
                  </span>
                )}
                <div className="ms-auto flex items-center gap-1.5">
                  <Button asChild variant="outline" size="sm" className="h-8 min-h-8 px-2.5 text-[10px]">
                    <Link
                      href={
                        recipeSlug && variationSlug
                          ? `/tools/bread-scaler?recipe=${encodeURIComponent(recipeSlug)}&variation=${encodeURIComponent(variationSlug)}`
                          : `/tools/bread-scaler?v=${encodeURIComponent(f.key)}`
                      }
                    >
                      {isFa ? ui.formula_open_fa : ui.formula_open_en}
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      remove(f.ts);
                      toast({ description: isFa ? ui.formula_deleted_fa : ui.formula_deleted_en });
                    }}
                    aria-label={`${isFa ? ui.formula_del_aria_fa : ui.formula_del_aria_en} — ${isFa ? f.label_fa : f.label_en}`}
                    className="h-8 w-8 min-h-8 text-brand-deep"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  /* =================== COMMENTS =================== */

  type MyCommentRow = {
    id: string;
    excerpt: string;
    status: "published" | "hidden";
    createdAt: string;
    contentType: "article" | "variation";
    href: string | null;
    titleFa: string | null;
    titleEn: string | null;
  };

  /** P2 — MY_COMMENTS: own comment history with honest status badges. */
  function CommentsTab() {
    const [rows, setRows] = useState<MyCommentRow[] | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      let ok = true;
      void (async () => {
        try {
          const res = await fetch("/api/me/comments");
          if (!res.ok) throw new Error(`my_comments_${res.status}`);
          const data = (await res.json()) as { comments: MyCommentRow[] };
          if (ok) setRows(data.comments);
        } catch {
          if (ok) {
            setRows([]);
            setFailed(true);
          }
        }
      })();
      return () => {
        ok = false;
      };
    }, []);

    if (rows === null) {
      return (
        <Surface variant="dashed" className="flex flex-col items-center px-6 py-12 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-ink-soft">
            {isFa ? ui.loading_fa : ui.loading_en}
          </p>
        </Surface>
      );
    }
    if (failed) {
      return (
        <Surface variant="dashed" className="flex flex-col items-center px-6 py-12 text-center">
          <p className="max-w-[48ch] font-display text-lg font-bold leading-relaxed text-brand-deep">
            {isFa ? ui.comments_err_fa : ui.comments_err_en}
          </p>
        </Surface>
      );
    }
    if (rows.length === 0) {
      return (
        <Surface variant="dashed" className="flex flex-col items-center px-6 py-12 text-center">
          <PixelCrumb size={90} />
          <p className="mt-5 max-w-[48ch] font-display text-lg font-bold leading-relaxed">
            {isFa ? ui.comments_empty_fa : ui.comments_empty_en}
          </p>
        </Surface>
      );
    }
    return (
      <div>
        <p className="mb-4 font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
          <span dir="ltr" className="text-brand-deep">
            {String(rows.length).padStart(2, "0")}
          </span>{" "}
          {isFa ? ui.tab_comments_fa : ui.tab_comments_en}
        </p>
        <ol className="max-h-[34rem] overflow-y-auto surface-raised-sm scrollbar-thin scrollbar-thumb-ink/30">
          {rows.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b-2 border-line px-3 py-3 last:border-b-0"
            >
              <span className="min-w-0 flex-1">
                {c.href ? (
                  <Link
                    href={c.href}
                    className="block truncate font-mono text-xs font-bold hover:underline"
                  >
                    {isFa ? c.titleFa ?? "—" : c.titleEn ?? "—"}
                  </Link>
                ) : (
                  <span className="block font-mono text-xs font-bold text-ink-soft line-through">
                    {isFa ? ui.comments_dead_fa : ui.comments_dead_en}
                  </span>
                )}
                <p dir="auto" className="mt-1 text-sm leading-6 text-ink-soft">
                  {c.excerpt}
                </p>
              </span>
              <Badge
                variant={c.status === "published" ? "success" : "mustard"}
                className="shrink-0 text-[9px] tracking-widest"
              >
                {c.status === "published"
                  ? t(ui, "comments_pub")
                  : t(ui, "comments_pending")}
              </Badge>
              <span dir="ltr" className="shrink-0 font-mono text-[10px] text-ink-soft">
                {c.createdAt.slice(0, 10)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  function PaymentsTab() {
    const [payments, setPayments] = useState<MyPayment[] | null>(null);
    const [orders, setOrders] = useState<MyShopOrderView[]>([]);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
      let alive = true;
      setPayments(null);
      setFailed(false);
      void (async () => {
        try {
          const [res, ordersRes] = await Promise.all([
            fetch("/api/me/payments", { cache: "no-store" }),
            fetch("/api/me/shop-orders", { cache: "no-store" }).catch(() => null),
          ]);
          if (!res.ok) throw new Error(`my_payments_${res.status}`);
          const data = (await res.json()) as { payments: MyPayment[] };
          const ordersData = ordersRes && ordersRes.ok
            ? ((await ordersRes.json()) as { orders?: MyShopOrderView[] })
            : { orders: [] };
          if (alive) {
            setPayments(data.payments);
            setOrders(ordersData.orders ?? []);
          }
        } catch {
          if (alive) setFailed(true);
        }
      })();
      return () => {
        alive = false;
      };
    }, [attempt]);

    const statusKey = (value: string) => {
      if (value === "paid") return { label: isFa ? ui.payment_paid_fa : ui.payment_paid_en, cls: "bg-leaf text-ink-on-accent" };
      if (value === "pending") return { label: isFa ? ui.payment_pending_fa : ui.payment_pending_en, cls: "bg-mustard text-ink-on-accent" };
      if (value === "cancelled") return { label: isFa ? ui.payment_cancelled_fa : ui.payment_cancelled_en, cls: "bg-surface-dim text-ink-soft" };
      if (value === "failed") return { label: isFa ? ui.payment_failed_fa : ui.payment_failed_en, cls: "bg-brand text-ink-on-accent" };
      return { label: isFa ? ui.payment_unknown_fa : ui.payment_unknown_en, cls: "bg-surface-dim text-ink-soft" };
    };

    const fulfillmentLabel = (status: string) => {
      const map: Record<string, [string, string]> = {
        PENDING_PAYMENT: ["در انتظار پرداخت", "Awaiting payment"],
        PAID: ["تأیید شده · آمادهٔ بسته‌بندی", "Paid · Preparing"],
        PREPARING: ["در حال آماده‌سازی", "Preparing"],
        SHIPPED: ["ارسال‌شده", "Shipped"],
        DELIVERED: ["تحویل‌داده‌شده", "Delivered"],
        CANCELLED: ["لغوشده", "Cancelled"],
      };
      const pair = map[status];
      return pair ? (isFa ? pair[0] : pair[1]) : status;
    };

    if (payments === null && !failed) {
      return <AccountMessage>{isFa ? ui.payments_loading_fa : ui.payments_loading_en}</AccountMessage>;
    }
    if (failed) {
      return (
        <AccountMessage tone="error">
          <p>{isFa ? ui.payments_error_fa : ui.payments_error_en}</p>
          <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)} className="mt-4 text-[10px]">
            {isFa ? ui.payments_retry_fa : ui.payments_retry_en}
          </Button>
        </AccountMessage>
      );
    }
    if (!payments?.length && !orders.length) {
      return (
        <AccountMessage icon={<CreditCard className="h-8 w-8 text-brand-deep" aria-hidden />}>
          <p className="font-display text-lg font-bold">{isFa ? ui.payments_empty_fa : ui.payments_empty_en}</p>
          <p className="mt-2 max-w-[58ch] text-sm leading-6 text-ink-soft">{isFa ? ui.payments_scope_fa : ui.payments_scope_en}</p>
          <Button asChild size="sm" className="mt-5 text-[10px]">
            <Link href="/club">{isFa ? ui.club_cta_fa : ui.club_cta_en}</Link>
          </Button>
        </AccountMessage>
      );
    }

    return (
      <div className="space-y-6">
        {orders.length > 0 && (
          <section aria-label={t(ui, "orders_title")} className="space-y-3">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-brand-deep" aria-hidden />
              <h3 className="font-display text-base font-bold">
                {t(ui, "orders_title")}
              </h3>
            </div>
            <ol className="space-y-3">
              {orders.map((order) => {
                const orderBadgeVariant =
                  order.status === "DELIVERED" || order.status === "PAID"
                    ? "solidLeaf"
                    : order.status === "PREPARING" || order.status === "SHIPPED"
                      ? "mustard"
                      : order.status === "CANCELLED"
                        ? "solidBrand"
                        : "outline";
                const fulfillmentSteps = [
                  { key: "PAID", label: t(ui, "step_paid") },
                  { key: "PREPARING", label: t(ui, "step_preparing") },
                  { key: "SHIPPED", label: t(ui, "step_shipped") },
                  { key: "DELIVERED", label: t(ui, "step_delivered") },
                ] as const;

                return (
                <li key={order.id} className="surface-raised-sm p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p dir="ltr" className="font-mono text-xs font-bold text-ink">{order.orderRef}</p>
                        <Badge variant={orderBadgeVariant} size="xs">
                          {fulfillmentLabel(order.status)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">
                        {new Date(order.createdAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")} ·{" "}
                        {order.shippingMethod === "tipax"
                          ? (isFa ? "تیپاکس (پس‌کرایه)" : "Tipax (COD)")
                          : order.shippingMethod === "pishtaz"
                            ? (isFa ? "پست پیشتاز" : "Iran Post Pishtaz")
                            : "—"}
                      </p>
                    </div>
                    {order.totalAmountToman && (
                      <p dir="ltr" className="font-mono text-xs font-bold text-ink">
                        {Number(order.totalAmountToman).toLocaleString(isFa ? "fa-IR" : "en-US")}{" "}
                        {isFa ? "تومان" : "Toman"}
                      </p>
                    )}
                  </div>

                  <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-2">
                        <span>
                          {isFa ? item.productNameFa : item.productNameEn}
                          {item.variantNameFa ? ` (${isFa ? item.variantNameFa : item.variantNameEn})` : ""} × {item.quantity}
                        </span>
                        <span dir="ltr" className="font-mono text-ink-soft">
                          {Number(item.lineTotalAmountToman).toLocaleString(isFa ? "fa-IR" : "en-US")}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.fulfillments.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-dashed border-line pt-3">
                      {order.fulfillments.map((f) => {
                        const activeStepIdx = fulfillmentSteps.findIndex((s) => s.key === f.status);
                        return (
                        <div key={f.id} className="space-y-2 rounded-base border border-line bg-cream px-3 py-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <Truck className="h-3.5 w-3.5 text-brand-deep" aria-hidden />
                              {f.partnerBusinessName ?? "BYTE"} · {fulfillmentLabel(f.status)}
                            </span>
                            {f.trackingCode && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span dir="ltr" className="font-mono text-[11px] font-bold text-leaf-deep">
                                  {isFa ? "کد رهگیری:" : "Tracking:"} {f.trackingCode}
                                </span>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    if (!f.trackingCode || !navigator.clipboard?.writeText) return;
                                    void navigator.clipboard
                                      .writeText(f.trackingCode)
                                      .then(() => toast({ description: t(ui, "tracking_copied") }))
                                      .catch(() => {});
                                  }}
                                  className="h-7 min-h-7 px-2 text-[10px]"
                                >
                                  <Copy className="h-3 w-3" aria-hidden />
                                  {t(ui, "copy_tracking")}
                                </Button>
                              </div>
                            )}
                          </div>
                          {activeStepIdx >= 0 && (
                            <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                              {fulfillmentSteps.map((step, idx) => {
                                const done = idx < activeStepIdx || (idx === activeStepIdx && f.status === "DELIVERED");
                                const current = idx === activeStepIdx && f.status !== "DELIVERED";
                                return (
                                  <li
                                    key={step.key}
                                    className={cn(
                                      "flex items-center justify-center gap-1 rounded-base border px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider",
                                      done
                                        ? "border-border bg-leaf-deep text-cream"
                                        : current
                                          ? "border-border bg-mustard text-ink-on-accent"
                                          : "border-line bg-surface text-ink-soft",
                                    )}
                                  >
                                    {done && <Check className="h-2.5 w-2.5 shrink-0" aria-hidden />}
                                    <span className="truncate">{step.label}</span>
                                  </li>
                                );
                              })}
                            </ol>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  )}
                </li>
                );
              })}
            </ol>
          </section>
        )}

        <div>
          <Surface variant="flat" className="mb-4 flex items-start gap-2 border-0 border-s-4 border-s-mustard px-4 py-3 text-sm leading-6 text-ink-soft">
            <CreditCard className="mt-1 h-4 w-4 shrink-0 text-brand-deep" aria-hidden />
            <p>{isFa ? ui.payments_scope_fa : ui.payments_scope_en}</p>
          </Surface>
          {payments && payments.length > 0 && (
            <ol className="space-y-3">
              {payments.map((payment) => {
                const status = statusKey(payment.status);
                return (
                  <li key={payment.orderRef} className="surface-raised-sm p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
                          {isFa ? ui.payment_ref_fa : ui.payment_ref_en}
                        </p>
                        <p dir="ltr" className="mt-1 break-all font-mono text-xs font-bold text-ink">{payment.orderRef}</p>
                      </div>
                      <Badge className={cn("shrink-0 text-[9px] tracking-wider", status.cls)}>
                        {status.label}
                      </Badge>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-3">
                      <div>
                        <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? ui.payment_amount_fa : ui.payment_amount_en}</p>
                        <p dir="ltr" className="mt-1 font-mono text-xs font-bold">
                          {payment.amount.toLocaleString(isFa ? "fa-IR" : "en-US")} {payment.currency === "IRR" ? (isFa ? ui.payment_currency_irr_fa : ui.payment_currency_irr_en) : payment.currency}
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? ui.payment_date_fa : ui.payment_date_en}</p>
                        <p dir="ltr" className="mt-1 font-mono text-xs font-bold">{new Date(payment.createdAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")}</p>
                        {payment.membershipPeriod && (
                          <p className="mt-1 text-[10px] leading-5 text-ink-soft">
                            {isFa ? "اعتبار" : "Term"}: {new Date(payment.membershipPeriod.startedAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")} – {new Date(payment.membershipPeriod.expiresAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")}
                          </p>
                        )}
                      </div>
                      <Link href={`/payments/result?ref=${encodeURIComponent(payment.orderRef)}`} className="inline-flex min-h-10 items-center gap-1 self-end font-mono text-[9px] font-bold uppercase tracking-wider text-brand-deep underline underline-offset-4 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                        {isFa ? "نمایش رسید" : "VIEW RECEIPT"}
                        <ArrowUpRight className="h-3 w-3" aria-hidden />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    );
  }

  /* =================== ACTIVITY / KITCHEN LOG =================== */

  function ActivityTab() {
    const formatStat = (value: number) =>
      isFa ? toPersianDigits(String(value)) : String(value);

    const kpis = [
      {
        label: isFa ? "تداوم هفتگی" : "Week streak",
        value: isFa ? `${formatStat(milestones.currentWeekStreak)} هفته` : `${formatStat(milestones.currentWeekStreak)}w`,
      },
      {
        label: isFa ? "پخت‌های تکمیل‌شده" : "Completed cooks",
        value: formatStat(milestones.totalCooks),
      },
      {
        label: isFa ? "دستورهای یکتا" : "Unique recipes",
        value: formatStat(milestones.uniqueRecipesCooked),
      },
      {
        label: isFa ? "بخش‌های تجربه‌شده" : "Sections explored",
        value: formatStat(milestones.uniqueWorldsCooked),
      },
      {
        label: isFa ? "استفاده از ابزارها" : "Tool runs",
        value: formatStat(milestones.totalToolUses),
      },
    ];

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {kpis.map((kpi) => (
            <Surface key={kpi.label} variant="raised-sm" className="bg-surface p-4">
              <p className="font-mono text-2xl font-bold text-ink">{kpi.value}</p>
              <p className="mt-1 font-body text-xs font-medium text-ink-soft">{kpi.label}</p>
            </Surface>
          ))}
        </div>

        <Surface variant="raised-sm" className="space-y-4 bg-surface p-5">
          <div className="flex items-center gap-2 border-b-2 border-line pb-3">
            <Award className="size-4 text-brand-deep" aria-hidden />
            <h3 className="font-display text-base font-bold">
              {isFa ? "نشان‌ها و دستاوردهای آشپزخانه" : "Kitchen milestones"}
            </h3>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {milestones.badges.map((badge) => (
              <li
                key={badge.id}
                className={cn(
                  "flex items-start gap-3 rounded-base border-2 border-border p-3",
                  badge.unlocked ? "bg-mustard/25" : "bg-surface-dim opacity-75",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-base border border-border",
                    badge.unlocked
                      ? "bg-mustard text-ink-on-accent"
                      : "bg-cream text-ink-soft",
                  )}
                >
                  <Check className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-ink">
                    {isFa ? badge.labelFa : badge.labelEn}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-soft">
                    {isFa ? badge.hintFa : badge.hintEn}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Surface>

        <Surface variant="raised-sm" className="space-y-4 bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-line pb-3">
            <div className="flex items-center gap-2">
              <ChefHat className="size-4 text-brand-deep" aria-hidden />
              <h3 className="font-display text-base font-bold">
                {isFa ? "دفترچه پخت‌های من" : "My cook log"}
              </h3>
            </div>
            {(activity.cookedRecipes.length > 0 ||
              activity.recentTools.length > 0 ||
              activity.recentReads.length > 0) && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  clearKitchenActivity();
                  setActivity(EMPTY_KITCHEN_ACTIVITY);
                  toast({
                    title: isFa
                      ? "سابقه این مرورگر پاک شد"
                      : "Cleared activity in this browser",
                  });
                }}
                className="gap-1.5 border-brand-deep font-mono text-[10px] text-brand-deep hover:bg-brand-deep hover:text-surface"
              >
                <Trash2 className="size-3.5" aria-hidden />
                {isFa ? "پاک کردن سابقه این مرورگر" : "Clear browser history"}
              </Button>
            )}
          </div>

          {activity.cookedRecipes.length > 0 ? (
            <ol className="space-y-3">
              {activity.cookedRecipes.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-border bg-cream p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold text-ink">
                      {isFa ? entry.titleFa : entry.titleEn}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {isFa ? entry.variationFa : entry.variationEn} ·{" "}
                      <span dir="ltr">
                        {new Date(entry.cookedAt).toLocaleDateString(
                          isFa ? "fa-IR" : "en-US",
                        )}
                      </span>
                    </p>
                    {entry.note && (
                      <p className="mt-2 border-s-2 border-mustard ps-2.5 text-xs leading-5 text-ink">
                        {entry.note}
                      </p>
                    )}
                  </div>
                  <Button asChild size="xs" variant="mustard" className="font-body text-xs font-bold">
                    <Link href={`/recipes/${entry.recipeSlug}/${entry.variationSlug}/cook`}>
                      {isFa ? "پخت دوباره" : "Cook again"}
                    </Link>
                  </Button>
                </li>
              ))}
            </ol>
          ) : (
            <div className="rounded-base border-2 border-dashed border-line bg-cream p-6 text-center">
              <p className="text-sm text-ink-soft">
                {isFa
                  ? "هنوز هیچ پختی را با حالت اجرا تا انتها نرفته‌اید."
                  : "You haven't finished any recipe in Cook Mode yet."}
              </p>
              <Button asChild variant="mustard" size="sm" className="mt-3 font-body text-xs font-bold">
                <Link href="/recipes">
                  {isFa ? "انتخاب اولین دستور" : "Browse recipes"}
                </Link>
              </Button>
            </div>
          )}
        </Surface>

        <div className="grid gap-4 md:grid-cols-2">
          <Surface variant="raised-sm" className="space-y-3 bg-surface p-5">
            <div className="flex items-center gap-2 border-b border-line pb-2.5">
              <Calculator className="size-4 text-brand-deep" aria-hidden />
              <h3 className="font-display text-sm font-bold">
                {isFa ? "ابزارهای اخیر" : "Recent tools"}
              </h3>
            </div>
            {activity.recentTools.length > 0 ? (
              <ul className="space-y-2">
                {activity.recentTools.slice(0, 6).map((item) => {
                  const def = CALCULATORS.find((c) => c.slug === item.slug);
                  if (!def) return null;
                  return (
                    <li key={item.slug}>
                      <Link
                        href={`/tools/${def.slug}`}
                        className="flex items-center justify-between gap-2 rounded-base border border-line bg-cream px-3 py-2 text-xs font-semibold text-ink hover:border-border hover:bg-surface-dim"
                      >
                        <span className="truncate">{isFa ? def.nameFa : def.nameEn}</span>
                        <Badge variant="outline" size="xs" className="font-mono">
                          ×{formatStat(item.useCount)}
                        </Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-ink-soft">
                {isFa ? "هنوز ابزاری در این مرورگر اجرا نشده." : "No recent calculator runs yet."}
              </p>
            )}
          </Surface>

          <Surface variant="raised-sm" className="space-y-3 bg-surface p-5">
            <div className="flex items-center gap-2 border-b border-line pb-2.5">
              <History className="size-4 text-brand-deep" aria-hidden />
              <h3 className="font-display text-sm font-bold">
                {isFa ? "مطالعه و مرورهای اخیر" : "Recently viewed"}
              </h3>
            </div>
            {activity.recentReads.length > 0 ? (
              <ul className="space-y-2">
                {activity.recentReads.slice(0, 6).map((read) => (
                  <li key={`${read.kind}:${read.slug}`}>
                    <Link
                      href={read.kind === "recipe" ? `/recipes/${read.slug}` : `/log/${read.slug}`}
                      className="flex items-center justify-between gap-2 rounded-base border border-line bg-cream px-3 py-2 text-xs font-semibold text-ink hover:border-border hover:bg-surface-dim"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        {read.kind === "recipe" ? (
                          <ChefHat className="size-3.5 shrink-0 text-leaf-deep" aria-hidden />
                        ) : (
                          <BookOpenText className="size-3.5 shrink-0 text-brand-deep" aria-hidden />
                        )}
                        <span className="truncate">{isFa ? read.titleFa : read.titleEn}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-soft">
                {isFa ? "هنوز دستور یا مقاله‌ای باز نشده است." : "No recently viewed recipes or articles yet."}
              </p>
            )}
          </Surface>
        </div>
      </div>
    );
  }
}

function AccountMessage({
  children,
  icon,
  tone = "normal",
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "normal" | "error";
}) {
  return (
    <Surface variant="dashed" role={tone === "error" ? "alert" : "status"} aria-live="polite" className={cn("flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center", tone === "error" && "border-brand/50")}>
      {icon && <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-base border-2 border-border bg-mustard/20">{icon}</span>}
      {children}
    </Surface>
  );
}

/* =================== BYTE CLUB membership card =================== */

/**
 * BYTE.CLUB.SYS card (R5b Phase 4) — the /me membership file.
 * Non-member: honest empty card + CTA to /club. Member: plan, expiry
 * (or مادام‌العمر), days remaining, status chip, mustard warning ≤7d.
 * One fetch to /api/me/membership per mount (1 query server-side).
 */
function MembershipCard() {
  const { isFa } = useLanguage();
  const ui = UI.me as Record<string, string>;
  const { status } = useSession();

  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") return;
    let alive = true;
    void (async () => {
      try {
        const res = await fetch("/api/me/membership", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { membership: MembershipView | null };
        if (alive) {
          setMembership(data.membership);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [status]);

  const isMember = membership?.status === "active";
  const daysLeft =
    membership?.expiresAt && isMember
      ? Math.max(0, Math.ceil((new Date(membership.expiresAt).getTime() - Date.now()) / 86_400_000))
      : null;

  return (
    <Card className="gap-0 overflow-hidden p-0">
      {/* ink title bar */}
      <div className="flex items-center justify-between gap-2 border-b-2 border-border bg-panel-dark px-3 py-2">
        <VerticalPixelMark />
        <span dir="ltr" className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-panel-text">
          <Crown className="h-3 w-3 text-mustard" aria-hidden />
          BYTE CLUB
        </span>
        {membership && <MembershipStatusChip status={membership.status} isFa={isFa} />}
      </div>

      <div className="p-4 sm:p-5">
        {loading ? (
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-ink-soft">
            <span aria-hidden className="h-2 w-2 animate-blink bg-brand" />
            {isFa ? ui.club_loading_fa : ui.club_loading_en}
          </p>
        ) : failed ? (
          <p className="font-mono text-xs font-bold text-brand">
            {isFa ? ui.club_err_fa : ui.club_err_en}
          </p>
        ) : membership ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold">
                {isFa ? membership.planNameFa : membership.planNameEn}
              </h3>
              <Badge
                dir={isFa ? "rtl" : "ltr"}
                variant="solidLeaf"
                size="sm"
                className="gap-1.5 font-bold"
              >
                <Crown className="h-3 w-3" aria-hidden />
                {isFa ? ui.club_title_fa : ui.club_title_en}
              </Badge>
            </div>
            <dl className="mt-4 space-y-2 border-t-2 border-line pt-3 font-mono text-[11px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="uppercase tracking-widest text-ink-soft">
                  {isFa ? ui.club_expires_fa : ui.club_expires_en}
                </dt>
                <dd dir="ltr" className="font-bold">
                  {membership.expiresAt
                    ? new Date(membership.expiresAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")
                    : isFa
                      ? ui.club_lifetime_fa
                      : ui.club_lifetime_en}
                </dd>
              </div>
              {daysLeft !== null && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="uppercase tracking-widest text-ink-soft">
                    {isFa ? ui.club_days_fa : ui.club_days_en}
                  </dt>
                  <dd dir="ltr" className="font-bold">
                    {String(daysLeft).padStart(3, "0")}
                  </dd>
                </div>
              )}
            </dl>
            {!isMember && (
              <p className="mt-3 text-sm leading-6 text-ink-soft">
                {membership.status === "expired"
                  ? (isFa ? ui.club_expired_fa : ui.club_expired_en)
                  : (isFa ? ui.club_cancelled_fa : ui.club_cancelled_en)}
              </p>
            )}
            {daysLeft !== null && daysLeft <= 7 && (
              <Alert className="mt-3 px-3 py-2 shadow-none">
                <AlertDescription className="font-mono text-[11px] font-bold leading-relaxed text-ink-on-accent">
                  {isFa ? ui.club_soon_fa : ui.club_soon_en}
                </AlertDescription>
              </Alert>
            )}
            <Button asChild variant={isMember ? "outline" : "default"} size="sm" className="mt-4 text-[10px]">
              <Link href="/club">{isMember ? (isFa ? ui.club_manage_fa : ui.club_manage_en) : (isFa ? ui.club_cta_fa : ui.club_cta_en)}</Link>
            </Button>
          </>
        ) : (
          <>
            <h3 className="font-display text-lg font-bold">
              {isFa ? ui.club_not_member_fa : ui.club_not_member_en}
            </h3>
            <p className="mt-1.5 text-sm leading-7 text-ink-soft">
              {isFa ? ui.club_not_member_sub_fa : ui.club_not_member_sub_en}
            </p>
            <Button asChild className="mt-4 text-xs">
              <Link href="/club">{isFa ? ui.club_cta_fa : ui.club_cta_en}</Link>
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

function ProfileCard({
  me,
  meFailed,
  sessionName,
  sessionEmail,
  onUpdateUsername,
  role,
  onUpdateName,
  onRenamed,
  onUsernameChanged,
}: {
  me: MePayload | null;
  meFailed: boolean;
  sessionName: string | null;
  sessionEmail: string | null;
  onUpdateUsername: (username: string) => Promise<string>;
  role: string;
  onUpdateName: (name: string) => Promise<unknown>;
  onRenamed: (name: string) => void;
  onUsernameChanged: (username: string) => void;
}) {
  const { isFa, t } = useLanguage();
  const ui = UI.me as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const { toast } = useToast();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [usernameDraft, setUsernameDraft] = useState("");
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameBusy, setUsernameBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const name = me?.user.name ?? sessionName;
  const email = me?.user.email ?? sessionEmail;
  const username = me?.user.username ?? null;
  const initials = name
    ? name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
    : (email?.[0] ?? "?").toUpperCase();

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  function startEdit() {
    setDraft(name ?? "");
    setEditing(true);
  }

  async function saveName() {
    const clean = draft.trim();
    if (clean.length < 2 || clean.length > 40) {
      toast({ description: isFa ? ui.name_err_fa : ui.name_err_en });
      return;
    }
    setBusy(true);
    try {
      await onUpdateName(clean);
      onRenamed(clean);
      setEditing(false);
      toast({ description: isFa ? ui.name_ok_fa : ui.name_ok_en });
    } catch {
      toast({ description: isFa ? ui.err_generic_fa : ui.err_generic_en });
    } finally {
      setBusy(false);
    }
  }

  async function saveUsername() {
    const parsed = usernameSchema.safeParse(usernameDraft);
    if (!parsed.success) {
      toast({ description: isFa ? "نام کاربری باید ۳ تا ۳۰ کاراکتر و شامل حروف انگلیسی کوچک، عدد یا زیرخط باشد." : "Use 3–30 lowercase English letters, numbers or underscores." });
      return;
    }
    setUsernameBusy(true);
    try {
      const saved = await onUpdateUsername(parsed.data);
      onUsernameChanged(saved);
      setUsernameDraft(saved);
      setEditingUsername(false);
      toast({ description: isFa ? "نام کاربری ذخیره شد." : "Username saved." });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      toast({ description: code.includes("username_taken")
        ? (isFa ? "این نام کاربری قبلاً انتخاب شده است." : "That username is already taken.")
        : (isFa ? ui.err_generic_fa : ui.err_generic_en) });
    } finally {
      setUsernameBusy(false);
    }
  }

  return (
    <div className="overflow-hidden surface-raised">
      {/* restrained account-card title bar */}
      <div dir="ltr" className="flex min-h-10 items-center justify-center gap-2 border-b-2 border-border bg-panel-dark px-3 py-2">
        <VerticalPixelMark />
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-panel-text">
          BYTE ID
        </span>
      </div>

      <div className="p-4 sm:p-5">
        {meFailed && !me ? (
          <p className="font-mono text-xs font-bold text-brand">
            {isFa ? ui.err_generic_fa : ui.err_generic_en}
          </p>
        ) : !me ? (
          /* loading skeleton — honest terminal blink */
          <div className="flex items-center gap-4" aria-busy="true">
            <span aria-hidden className="h-16 w-16 animate-blink rounded-base border-2 border-border bg-surface-dim" />
            <div className="flex-1 space-y-2">
              <span aria-hidden className="block h-4 w-32 animate-blink bg-surface-dim" />
              <span aria-hidden className="block h-3 w-44 animate-blink bg-surface-dim" />
            </div>
            <span className="sr-only">{isFa ? ui.loading_fa : ui.loading_en}</span>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-4">
              {/* avatar square */}
              <span
                aria-hidden
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-base border-2 border-border bg-mustard shadow-hard-sm"
              >
                <span dir="ltr" className="font-mono text-lg font-bold tracking-wider text-ink">
                  {initials}
                </span>
              </span>
              <div className="min-w-0 flex-1">
                {editing ? (
                  <div className="space-y-2">
                    <label htmlFor="me-name" className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? ui.name_label_fa : ui.name_label_en}
                    </label>
                    <Input
                      id="me-name"
                      ref={inputRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                          if (!busy) void saveName();
                        }
                        if (e.key === "Escape") setEditing(false);
                      }}
                      maxLength={40}
                      aria-invalid={draft.trim().length < 2}
                      className="h-10 bg-cream font-mono text-sm shadow-hard-sm"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy} onClick={() => void saveName()} className="h-8 min-h-8 px-3 text-[10px]">
                        {busy ? (isFa ? ui.saving_fa : ui.saving_en) : isFa ? ui.save_fa : ui.save_en}
                      </Button>
                      <Button variant="ghost" size="sm" disabled={busy} onClick={() => setEditing(false)} className="h-8 min-h-8 px-3 text-[10px]">
                        {isFa ? ui.cancel_fa : ui.cancel_en}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate font-display text-xl font-bold">{name || t(auth, "account")}</h2>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={startEdit}
                        aria-label={isFa ? ui.edit_name_fa : ui.edit_name_en}
                        className="h-7 w-7 min-h-7 shrink-0 bg-surface-dim hover:bg-mustard hover:text-ink-on-accent"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </div>
                    <p dir="ltr" className="mt-0.5 truncate font-mono text-[11px] text-ink-soft">
                      {email}
                    </p>
                    {editingUsername ? (
                      <div className="mt-2 space-y-2">
                        <label htmlFor="me-username" className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                          {isFa ? "نام کاربری عمومی" : "Public username"}
                        </label>
                        <div className="flex items-center overflow-hidden rounded-base border-2 border-border bg-cream">
                          <span dir="ltr" className="px-2 font-mono text-xs text-ink-soft">@</span>
                          <Input id="me-username" value={usernameDraft} onChange={(e) => setUsernameDraft(e.target.value.toLowerCase())}
                            autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" minLength={3} maxLength={30}
                            className="h-9 rounded-none border-0 bg-transparent font-mono text-xs focus-visible:ring-0" />
                        </div>
                        <p className="font-mono text-[9px] text-ink-soft">{isFa ? "۳ تا ۳۰ کاراکتر؛ حروف انگلیسی کوچک، عدد و زیرخط." : "3–30 lowercase letters, numbers or underscores."}</p>
                        <div className="flex gap-2">
                          <Button type="button" size="sm" disabled={usernameBusy} onClick={() => void saveUsername()} className="h-8 min-h-8 px-3 text-[10px]">
                            {usernameBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : isFa ? "ذخیره" : "Save"}
                          </Button>
                          <Button type="button" variant="ghost" size="sm" disabled={usernameBusy} onClick={() => setEditingUsername(false)} className="h-8 min-h-8 px-3 text-[10px]">
                            {isFa ? ui.cancel_fa : ui.cancel_en}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center gap-2">
                        {username ? (
                          <Link href={memberProfileHref(username)} dir="ltr" className="font-mono text-xs font-bold text-brand-deep underline underline-offset-4">
                            @{username}
                          </Link>
                        ) : (
                          <span className="font-mono text-[10px] text-ink-soft">{isFa ? "نام کاربری انتخاب نشده" : "No username yet"}</span>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => { setUsernameDraft(username ?? ""); setEditingUsername(true); }}
                          className="min-h-8 gap-1 px-2 text-[9px] tracking-wider"
                        >
                          <Pencil className="h-3 w-3" aria-hidden />{username ? (isFa ? "تغییر" : "Edit") : (isFa ? "انتخاب" : "Choose")}
                        </Button>
                      </div>
                    )}
                    {(role === "admin" || role === "editor" || role === "staff") && (
                      <Badge variant="mustard" size="sm" dir={isFa ? "rtl" : "ltr"} className="mt-1.5 font-bold">
                        {role === "admin"
                          ? t(auth, "role_admin")
                          : role === "editor"
                            ? t(auth, "role_editor")
                            : t(auth, "role_staff")}
                      </Badge>
                    )}
                  </div>
                )}
              </div>
            </div>

            <dl className="mt-5 border-t-2 border-line pt-4 font-mono text-[11px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="uppercase tracking-widest text-ink-soft">
                  {isFa ? ui.member_since_fa : ui.member_since_en}
                </dt>
                <dd dir="ltr" className="font-bold">
                  {new Date(me.user.createdAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")}
                </dd>
              </div>
            </dl>

            <p className="mt-4 flex items-center gap-2 border-t-2 border-line pt-3 font-mono text-[10px] leading-relaxed text-ink-soft">
              <span aria-hidden className="h-2 w-2 shrink-0 animate-blink bg-leaf" />
              {isFa ? ui.sync_note_fa : ui.sync_note_en}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
