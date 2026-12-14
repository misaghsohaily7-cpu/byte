"use client";

import { useMemo, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Search, SlidersHorizontal } from "lucide-react";
import { UI, useContent } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ClearFiltersButton } from "@/components/retro/catalog-filter-controls";
import { ProductCard } from "@/components/retro/product-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { toPersianDigits } from "@/lib/design/numbers";
import { filterProducts, parseTomanBound } from "@/lib/product-catalog-filters";
import { cn } from "@/lib/utils";

const selectClass =
  "h-11 min-w-0 w-full surface-raised-sm px-3 font-body text-xs font-bold text-ink hover:bg-surface";

function formatCount(value: number, isFa: boolean): string {
  return isFa ? toPersianDigits(value.toLocaleString("en-US")) : value.toLocaleString("en-US");
}

export function ProductCatalog() {
  const { getProducts, getVerticals, getTags } = useContent();
  const { isFa, t } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const vertical = params.get("vertical") ?? "";
  const availability = ["available", "unavailable"].includes(params.get("stock") ?? "") ? params.get("stock")! : "";
  const sort = ["name", "newest", "price-asc", "price-desc"].includes(params.get("sort") ?? "")
    ? params.get("sort")!
    : "default";
  const minToman = parseTomanBound(params.get("minPrice"));
  const maxToman = parseTomanBound(params.get("maxPrice"));
  const [priceOpen, setPriceOpen] = useState(() => minToman !== null || maxToman !== null);
  const [priceError, setPriceError] = useState("");
  const products = getProducts();
  const verticals = getVerticals();
  const tags = getTags();
  const tagNames = useMemo(
    () => new Map(tags.map((tag) => [tag.slug, `${tag.name_fa} ${tag.name_en}`])),
    [tags],
  );
  const verticalCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) {
      if (!product.vertical) continue;
      counts.set(product.vertical, (counts.get(product.vertical) ?? 0) + 1);
    }
    return counts;
  }, [products]);
  const visibleVerticals = useMemo(
    () => verticals.filter((item) => (verticalCounts.get(item.id) ?? 0) > 0 || vertical === item.id),
    [verticals, verticalCounts, vertical],
  );
  const filtered = useMemo(
    () => filterProducts(products, { query, vertical, availability, minToman, maxToman, sort, isFa }, tagNames),
    [products, query, vertical, availability, minToman, maxToman, sort, isFa, tagNames],
  );
  const pagination = useCatalogPagination(filtered);
  const hasPriceFilter = minToman !== null || maxToman !== null;
  const hasFilters = Boolean(query || vertical || availability || hasPriceFilter || sort !== "default");

  function updateParams(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}#catalog-results`);
  }

  function clearFilters() {
    setPriceError("");
    const next = new URLSearchParams();
    const size = params.get("pageSize");
    if (size) next.set("pageSize", size);
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}#catalog-results`);
  }

  function submitPrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const minRaw = String(data.get("minPrice") ?? "").trim();
    const maxRaw = String(data.get("maxPrice") ?? "").trim();
    const min = parseTomanBound(minRaw);
    const max = parseTomanBound(maxRaw);
    if ((minRaw && min === null) || (maxRaw && max === null) || (min !== null && max !== null && min > max)) {
      setPriceError(
        isFa
          ? "قیمت‌ها را به تومان و با عدد معتبر وارد کنید؛ حداقل نباید بیشتر از حداکثر باشد."
          : "Enter valid prices in toman; the minimum cannot exceed the maximum.",
      );
      return;
    }
    setPriceError("");
    updateParams({
      minPrice: min === null ? "" : String(min),
      maxPrice: max === null ? "" : String(max),
    });
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 2xl:max-w-[1280px]">
      <Surface variant="raised-sm" className="space-y-3 bg-surface p-3 sm:p-4">
        {/* Row 1 — active-world pills */}
        <div
          role="radiogroup"
          aria-label={isFa ? "فیلتر بر اساس بخش" : "Filter by world"}
          className="no-scrollbar flex w-full max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-1 pe-4 sm:flex-wrap sm:overflow-visible sm:pb-0 sm:pe-0"
        >
          <button
            type="button"
            role="radio"
            aria-checked={!vertical}
            onClick={() => updateParams({ vertical: "" })}
            className={cn(
              "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-3 py-1.5 font-body text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              !vertical
                ? "border-border bg-mustard text-ink-on-accent shadow-none"
                : "border-border/60 bg-cream text-ink hover:border-border hover:bg-secondary-background",
            )}
          >
            <span>{isFa ? "همه" : "All"}</span>
            <span className="opacity-75">({formatCount(products.length, isFa)})</span>
          </button>
          {visibleVerticals.map((item) => {
            const active = vertical === item.id;
            const count = verticalCounts.get(item.id) ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateParams({ vertical: active ? "" : item.id })}
                className={cn(
                  "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-3 py-1.5 font-body text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                  active
                    ? "border-border bg-mustard text-ink-on-accent shadow-none"
                    : "border-border/60 bg-cream text-ink hover:border-border hover:bg-secondary-background",
                )}
              >
                <span>{isFa ? item.name_fa : item.name_en}</span>
                <span className="opacity-75">({formatCount(count, isFa)})</span>
              </button>
            );
          })}
        </div>

        {/* Row 2 — search, sort, in-stock, price range */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 sm:gap-2.5">
          <form
            key={query}
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              updateParams({ q: String(new FormData(event.currentTarget).get("q") ?? "").trim() });
            }}
            className="flex w-full min-w-0 gap-2 sm:min-w-[14rem] sm:flex-1"
          >
            <label htmlFor="product-query" className="sr-only">
              {isFa ? "جست‌وجوی محصولات" : "Search products"}
            </label>
            <Input
              id="product-query"
              name="q"
              type="search"
              defaultValue={query}
              placeholder={isFa ? "جست‌وجوی نام، توضیح یا برچسب…" : "Search name, description or tag…"}
              className="h-11 min-w-0 flex-1 bg-cream font-body text-sm"
            />
            <Button type="submit" variant="mustard" size="icon" className="h-11 w-11 shrink-0">
              <Search className="size-4 shrink-0" aria-hidden />
              <span className="sr-only">{isFa ? "جست‌وجو" : "Search"}</span>
            </Button>
          </form>

          <div className="min-w-[9rem] flex-1 sm:w-48 sm:flex-none">
            <Select
              dir={isFa ? "rtl" : "ltr"}
              value={sort}
              onValueChange={(value) => updateParams({ sort: value === "default" ? "" : value })}
            >
              <SelectTrigger aria-label={isFa ? "ترتیب محصولات" : "Product order"} className={selectClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="font-body text-xs">
                <SelectItem value="default">{isFa ? "مرتب‌سازی: پیش‌فرض" : "Sort: Default"}</SelectItem>
                <SelectItem value="price-asc">{isFa ? "ارزان‌ترین" : "Lowest price"}</SelectItem>
                <SelectItem value="price-desc">{isFa ? "گران‌ترین" : "Highest price"}</SelectItem>
                <SelectItem value="newest">{isFa ? "تازه‌به‌روزشده" : "Recently updated"}</SelectItem>
                <SelectItem value="name">{isFa ? "نام محصول" : "Product name"}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant={availability === "available" ? "mustard" : "outline"}
            aria-pressed={availability === "available"}
            onClick={() => updateParams({ stock: availability === "available" ? "" : "available" })}
            className="h-11 shrink-0 gap-1.5 px-3 font-body text-xs font-bold normal-case tracking-normal"
          >
            {availability === "available" && <Check className="size-3.5 shrink-0" aria-hidden />}
            <span>{isFa ? "فقط موجودها" : "In stock only"}</span>
          </Button>

          <Button
            type="button"
            variant={priceOpen || hasPriceFilter ? "mustard" : "outline"}
            aria-expanded={priceOpen}
            aria-controls="product-price-filter"
            onClick={() => setPriceOpen((open) => !open)}
            className="h-11 shrink-0 gap-1.5 px-3 font-body text-xs font-bold normal-case tracking-normal"
          >
            <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden />
            <span>{isFa ? "بازهٔ قیمت" : "Price range"}</span>
          </Button>
        </div>

        {/* Collapsible inline price range */}
        {priceOpen && (
          <form
            id="product-price-filter"
            key={`${minToman ?? ""}-${maxToman ?? ""}`}
            onSubmit={submitPrice}
            className="flex flex-wrap items-end gap-2.5 border-t border-dashed border-line pt-3"
          >
            <label className="min-w-[8rem] flex-1 font-body text-xs text-ink-soft sm:flex-initial">
              {isFa ? "حداقل قیمت (تومان)" : "Min price (toman)"}
              <Input
                name="minPrice"
                inputMode="numeric"
                defaultValue={params.get("minPrice") ?? ""}
                placeholder="0"
                aria-describedby="product-price-hint"
                className="mt-1 h-10 bg-cream font-mono text-xs"
              />
            </label>
            <label className="min-w-[8rem] flex-1 font-body text-xs text-ink-soft sm:flex-initial">
              {isFa ? "حداکثر قیمت (تومان)" : "Max price (toman)"}
              <Input
                name="maxPrice"
                inputMode="numeric"
                defaultValue={params.get("maxPrice") ?? ""}
                placeholder={isFa ? "بدون سقف" : "No limit"}
                aria-describedby="product-price-hint"
                className="mt-1 h-10 bg-cream font-mono text-xs"
              />
            </label>
            <Button type="submit" variant="mustard" className="h-10 px-4 font-body text-xs font-bold">
              {isFa ? "اعمال قیمت" : "Apply price"}
            </Button>
            {hasPriceFilter && (
              <Button
                type="button"
                variant="outline"
                onClick={() => updateParams({ minPrice: "", maxPrice: "" })}
                className="h-10 px-3 font-body text-xs font-semibold"
              >
                {isFa ? "حذف قیمت" : "Reset price"}
              </Button>
            )}
            <p id="product-price-hint" className="w-full font-body text-xs text-ink-soft">
              {isFa
                ? "محصولات با قیمت نامشخص در بازهٔ قیمت نمایش داده نمی‌شوند."
                : "Products without a clear price are excluded from price ranges."}
            </p>
            {priceError && (
              <p role="alert" className="w-full font-body text-xs font-semibold text-brand-deep">
                {priceError}
              </p>
            )}
          </form>
        )}
      </Surface>

      <section id="catalog-results" aria-label={t(ui, "title")} className="min-w-0 scroll-mt-24">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p role="status" aria-live="polite" aria-atomic="true" className="font-body text-sm font-bold text-ink-soft">
            <span className="text-brand-deep">{formatCount(filtered.length, isFa)}</span>{" "}
            {isFa ? "محصول پیدا شد" : "products found"}
          </p>
          {hasFilters && (
            <ClearFiltersButton onClick={clearFilters} label={isFa ? "پاک‌کردن فیلترها" : "Clear filters"} />
          )}
        </div>
        <CatalogPagination pagination={pagination} />
        {filtered.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {pagination.items.map((product) => (
              <ProductCard key={product.slug} product={product} />
            ))}
          </div>
        ) : (
          <Surface variant="dashed" className="flex flex-col items-center px-6 py-16 text-center">
            <PixelCrumb size={110} />
            <p className="mt-6 max-w-[40ch] font-display text-xl font-bold">
              {hasFilters
                ? isFa
                  ? "محصولی با این فیلترها پیدا نشد."
                  : "No products match these filters."
                : isFa
                  ? ui.empty_fa
                  : ui.empty_en}
            </p>
            {hasFilters && (
              <ClearFiltersButton
                variant="empty"
                onClick={clearFilters}
                label={isFa ? "پاک‌کردن فیلترها" : "Clear filters"}
                className="mt-5"
              />
            )}
          </Surface>
        )}
        <CatalogPagination pagination={pagination} showPageSize={false} />
      </section>
    </div>
  );
}
