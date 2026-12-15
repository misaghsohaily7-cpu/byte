"use client";

import { useMemo, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Search } from "lucide-react";
import { UI, useContent } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import {
  CatalogSidebarLayout,
  FilterSidebarGroup,
  FilterSidebarOption,
} from "@/components/layout/catalog-sidebar-layout";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ClearFiltersButton } from "@/components/retro/catalog-filter-controls";
import { ProductCard } from "@/components/retro/product-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { getVerticalColor } from "@/lib/vertical-colors";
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
  const activeFilterCount =
    Number(Boolean(query)) +
    Number(Boolean(vertical)) +
    Number(Boolean(availability)) +
    Number(hasPriceFilter) +
    Number(sort !== "default");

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
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6 2xl:max-w-[1280px]">
      <CatalogSidebarLayout
        sidebarTitle={isFa ? "فیلتر محصولات" : "Filter shop"}
        sidebarLabel={isFa ? "فیلترهای فروشگاه" : "Shop filters"}
        activeFilterCount={activeFilterCount}
        onClearAll={clearFilters}
        clearLabel={isFa ? "پاک‌کردن فیلترها" : "Clear filters"}
        isFa={isFa}
        resultsSummary={
          <p role="status" aria-live="polite" aria-atomic="true" className="font-body text-xs font-bold text-ink-soft">
            <span className="text-brand-deep">{formatCount(filtered.length, isFa)}</span>{" "}
            {isFa ? "محصول" : "products"}
          </p>
        }
        sidebar={
          <>
            <FilterSidebarGroup title={isFa ? "جست‌وجو" : "Search"}>
              <form
                key={query}
                role="search"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateParams({ q: String(new FormData(event.currentTarget).get("q") ?? "").trim() });
                }}
                className="flex gap-1.5"
              >
                <label htmlFor="product-query" className="sr-only">
                  {isFa ? "جست‌وجوی محصولات" : "Search products"}
                </label>
                <Input
                  id="product-query"
                  name="q"
                  type="search"
                  defaultValue={query}
                  placeholder={isFa ? "نام، توضیح یا برچسب…" : "Name, description or tag…"}
                  className="h-10 min-w-0 flex-1 bg-cream font-body text-xs"
                />
                <Button type="submit" variant="mustard" size="icon" className="h-10 w-10 shrink-0">
                  <Search className="size-4 shrink-0" aria-hidden />
                  <span className="sr-only">{isFa ? "جست‌وجو" : "Search"}</span>
                </Button>
              </form>
            </FilterSidebarGroup>

            <FilterSidebarGroup title={isFa ? "مرتب‌سازی" : "Sort order"}>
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
            </FilterSidebarGroup>

            <FilterSidebarGroup title={isFa ? "دسته‌بندی بخش‌ها" : "Worlds"}>
              <div role="radiogroup" aria-label={isFa ? "فیلتر بر اساس بخش" : "Filter by world"} className="space-y-1.5">
                <FilterSidebarOption
                  role="radio"
                  active={!vertical}
                  ariaChecked={!vertical}
                  onClick={() => updateParams({ vertical: "" })}
                  label={isFa ? "همه" : "All"}
                  count={formatCount(products.length, isFa)}
                />
                {visibleVerticals.map((item) => {
                  const active = vertical === item.id;
                  const vc = getVerticalColor(item.color);
                  const count = verticalCounts.get(item.id) ?? 0;
                  return (
                    <FilterSidebarOption
                      key={item.id}
                      role="radio"
                      active={active}
                      ariaChecked={active}
                      dataAttrs={vc.data}
                      onClick={() => updateParams({ vertical: active ? "" : item.id })}
                      activeClassName="border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)]"
                      leading={
                        <span
                          aria-hidden
                          className={cn(
                            "size-2.5 shrink-0 rounded-full border border-border",
                            active ? "bg-surface" : "bg-[var(--vertical-primary)]",
                          )}
                        />
                      }
                      label={isFa ? item.name_fa : item.name_en}
                      count={formatCount(count, isFa)}
                    />
                  );
                })}
              </div>
            </FilterSidebarGroup>

            <FilterSidebarGroup title={isFa ? "موجودی انبار" : "Availability"}>
              <Button
                type="button"
                variant={availability === "available" ? "mustard" : "neutral"}
                aria-pressed={availability === "available"}
                onClick={() => updateParams({ stock: availability === "available" ? "" : "available" })}
                className="h-10 w-full justify-between gap-2 px-3 font-body text-xs font-bold normal-case tracking-normal"
              >
                <span>{isFa ? "فقط موجودها" : "In stock only"}</span>
                {availability === "available" && <Check className="size-3.5 shrink-0" aria-hidden />}
              </Button>
            </FilterSidebarGroup>

            <FilterSidebarGroup title={isFa ? "بازهٔ قیمت (تومان)" : "Price range (Toman)"}>
              <form
                id="product-price-filter"
                key={`${minToman ?? ""}-${maxToman ?? ""}`}
                onSubmit={submitPrice}
                className="space-y-2.5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <label className="font-body text-[11px] font-bold text-ink-soft">
                    {isFa ? "حداقل" : "Min"}
                    <Input
                      name="minPrice"
                      inputMode="numeric"
                      defaultValue={params.get("minPrice") ?? ""}
                      placeholder="0"
                      aria-describedby="product-price-hint"
                      className="mt-1 h-9 bg-cream font-mono text-xs"
                    />
                  </label>
                  <label className="font-body text-[11px] font-bold text-ink-soft">
                    {isFa ? "حداکثر" : "Max"}
                    <Input
                      name="maxPrice"
                      inputMode="numeric"
                      defaultValue={params.get("maxPrice") ?? ""}
                      placeholder={isFa ? "بدون سقف" : "No limit"}
                      aria-describedby="product-price-hint"
                      className="mt-1 h-9 bg-cream font-mono text-xs"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button type="submit" variant="mustard" size="sm" className="h-9 flex-1 font-body text-xs font-bold normal-case tracking-normal">
                    {isFa ? "اعمال قیمت" : "Apply price"}
                  </Button>
                  {hasPriceFilter && (
                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      onClick={() => updateParams({ minPrice: "", maxPrice: "" })}
                      className="h-9 px-2.5 font-body text-xs font-bold normal-case tracking-normal"
                    >
                      {isFa ? "حذف" : "Reset"}
                    </Button>
                  )}
                </div>
                <p id="product-price-hint" className="font-body text-[11px] leading-5 text-ink-soft">
                  {isFa
                    ? "محصولات با قیمت نامشخص در بازهٔ قیمت نمایش داده نمی‌شوند."
                    : "Products without a clear price are excluded."}
                </p>
                {priceError && (
                  <p role="alert" className="font-body text-xs font-semibold text-brand-deep">
                    {priceError}
                  </p>
                )}
              </form>
            </FilterSidebarGroup>
          </>
        }
      >
        <section id="catalog-results" aria-label={t(ui, "title")} className="min-w-0 scroll-mt-24">
          <div className="mb-4 hidden flex-wrap items-center justify-between gap-3 lg:flex">
            <p role="status" aria-live="polite" aria-atomic="true" className="font-body text-sm font-bold text-ink-soft">
              <span className="text-brand-deep">{formatCount(filtered.length, isFa)}</span>{" "}
              {isFa ? "محصول پیدا شد" : "products found"}
            </p>
            {hasFilters && (
              <ClearFiltersButton onClick={clearFilters} label={isFa ? "پاک‌کردن فیلترها" : "Clear filters"} />
            )}
          </div>
          <CatalogPagination pagination={pagination} sticky={false} />
          {filtered.length ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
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
          <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
        </section>
      </CatalogSidebarLayout>
    </div>
  );
}
