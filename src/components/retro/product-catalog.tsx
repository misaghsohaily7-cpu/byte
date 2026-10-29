"use client";

import { useMemo, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { UI, useContent } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { FacetOption } from "@/components/retro/facet-option";
import { ProductCard } from "@/components/retro/product-card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { filterProducts, parseTomanBound } from "@/lib/product-catalog-filters";

const inputClass = "h-11 min-w-0 w-full border-2 border-ink bg-surface px-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const selectClass = "h-12 min-w-0 w-full surface-raised-sm px-3 text-xs font-bold text-ink hover:bg-surface";
const buttonClass = "inline-flex min-h-11 items-center justify-center gap-1.5 border-2 border-ink bg-mustard px-3 text-xs font-bold text-ink-on-accent shadow-hard-sm hover:bg-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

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
  const sort = ["name", "newest", "price-asc", "price-desc"].includes(params.get("sort") ?? "") ? params.get("sort")! : "default";
  const minToman = parseTomanBound(params.get("minPrice"));
  const maxToman = parseTomanBound(params.get("maxPrice"));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [priceError, setPriceError] = useState("");
  const products = getProducts();
  const verticals = getVerticals();
  const tags = getTags();
  const tagNames = useMemo(() => new Map(tags.map((tag) => [tag.slug, `${tag.name_fa} ${tag.name_en}`])), [tags]);
  const filtered = useMemo(() => filterProducts(products, { query, vertical, availability, minToman, maxToman, sort, isFa }, tagNames), [products, query, vertical, availability, minToman, maxToman, sort, isFa, tagNames]);
  const pagination = useCatalogPagination(filtered);
  const hasFilters = Boolean(query || vertical || availability || minToman !== null || maxToman !== null || sort !== "default");
  const activeCount = Number(Boolean(query)) + Number(Boolean(vertical)) + Number(Boolean(availability)) + Number(minToman !== null || maxToman !== null) + Number(sort !== "default");

  function updateParams(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value); else next.delete(key);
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
    const min = parseTomanBound(minRaw), max = parseTomanBound(maxRaw);
    if ((minRaw && min === null) || (maxRaw && max === null) || (min !== null && max !== null && min > max)) {
      setPriceError(isFa ? "قیمت‌ها را به تومان و با عدد معتبر وارد کن؛ حداقل نباید بیشتر از حداکثر باشد." : "Enter valid prices in toman; the minimum cannot exceed the maximum.");
      return;
    }
    setPriceError("");
    updateParams({ minPrice: min === null ? "" : String(min), maxPrice: max === null ? "" : String(max) });
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-5 px-4 py-5 sm:px-6 2xl:max-w-[1280px] lg:grid-cols-[minmax(0,1fr)_19rem]">
      <aside className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-20 lg:row-start-1">
        <button type="button" aria-expanded={mobileOpen} aria-controls="product-filter-panel" onClick={() => setMobileOpen((open) => !open)} className="flex min-h-12 w-full items-center justify-between border-2 border-ink bg-surface px-4 text-start text-xs font-bold text-ink shadow-hard-sm hover:bg-surface-dim focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:hidden">
          <span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4" aria-hidden />{isFa ? "فیلتر محصولات" : "Product filters"}</span>
          <span className="text-xs text-ink-soft">{activeCount ? `${activeCount.toLocaleString(isFa ? "fa-IR" : "en-US")} ${isFa ? "فعال" : "active"}` : (isFa ? "همه" : "All")}</span>
        </button>
        <div id="product-filter-panel" className={`${mobileOpen ? "block" : "hidden"} mt-3 lg:mt-0 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:p-1`}>
          <div className="space-y-4 border-2 border-ink bg-surface-dim p-3 shadow-hard-sm sm:p-4">
            <form key={query} role="search" onSubmit={(event) => { event.preventDefault(); updateParams({ q: String(new FormData(event.currentTarget).get("q") ?? "").trim() }); }} className="flex min-w-0 gap-2">
              <label htmlFor="product-query" className="sr-only">{isFa ? "جست‌وجوی محصولات" : "Search products"}</label>
              <input id="product-query" name="q" type="search" defaultValue={query} placeholder={isFa ? "نام، توضیح یا برچسب" : "Name, description or tag"} className={inputClass} />
              <button type="submit" className={buttonClass}><Search className="size-4 shrink-0" aria-hidden /><span className="sr-only">{isFa ? "جست‌وجو" : "Search"}</span></button>
            </form>

            <label className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 text-xs font-bold text-ink-soft">
              <span>{isFa ? "ترتیب" : "Sort"}</span>
              <Select dir={isFa ? "rtl" : "ltr"} value={sort} onValueChange={(value) => updateParams({ sort: value === "default" ? "" : value })}>
                <SelectTrigger aria-label={isFa ? "ترتیب محصولات" : "Product order"} className={selectClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">{isFa ? "پیش‌فرض" : "Default"}</SelectItem>
                  <SelectItem value="price-asc">{isFa ? "ارزان‌ترین" : "Lowest price"}</SelectItem>
                  <SelectItem value="price-desc">{isFa ? "گران‌ترین" : "Highest price"}</SelectItem>
                  <SelectItem value="newest">{isFa ? "تازه‌به‌روزشده" : "Recently updated"}</SelectItem>
                  <SelectItem value="name">{isFa ? "نام محصول" : "Product name"}</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 text-xs font-bold text-ink-soft">
              <span>{isFa ? "موجودی" : "Availability"}</span>
              <Select dir={isFa ? "rtl" : "ltr"} value={availability || "all"} onValueChange={(value) => updateParams({ stock: value === "all" ? "" : value })}>
                <SelectTrigger aria-label={isFa ? "وضعیت موجودی" : "Stock status"} className={selectClass}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">{isFa ? "همه" : "All"}</SelectItem><SelectItem value="available">{isFa ? "موجود" : "In stock"}</SelectItem><SelectItem value="unavailable">{isFa ? "ناموجود" : "Out of stock"}</SelectItem></SelectContent>
              </Select>
            </label>

            <form key={`${minToman ?? ""}-${maxToman ?? ""}`} onSubmit={submitPrice} className="space-y-2 border-t-2 border-line pt-3">
              <p className="text-xs font-bold text-ink">{isFa ? "بازهٔ قیمت (تومان)" : "Price range (toman)"}</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0 text-xs text-ink-soft">{isFa ? "از" : "From"}<input name="minPrice" inputMode="numeric" defaultValue={params.get("minPrice") ?? ""} placeholder="0" aria-describedby="product-price-hint" className={`${inputClass} mt-1`} /></label>
                <label className="min-w-0 text-xs text-ink-soft">{isFa ? "تا" : "To"}<input name="maxPrice" inputMode="numeric" defaultValue={params.get("maxPrice") ?? ""} placeholder={isFa ? "بدون سقف" : "No limit"} aria-describedby="product-price-hint" className={`${inputClass} mt-1`} /></label>
              </div>
              <p id="product-price-hint" className="text-xs leading-5 text-ink-soft">{isFa ? "محصولات با قیمت نامشخص در بازهٔ قیمت نمایش داده نمی‌شوند." : "Products without a clear price are excluded from price ranges."}</p>
              {priceError && <p role="alert" className="text-xs leading-5 text-brand-deep">{priceError}</p>}
              <button type="submit" className={`${buttonClass} w-full`}>{isFa ? "اعمال قیمت" : "Apply price"}</button>
            </form>

            <fieldset className="space-y-1.5 border-t-2 border-line pt-3">
              <legend className="text-xs font-bold text-ink">{isFa ? "دنیا" : "World"}</legend>
              <FacetOption type="radio" name="product-vertical" checked={!vertical} onChange={() => updateParams({ vertical: "" })} label={isFa ? "همه" : "All"} count={products.length} />
              {verticals.map((item) => <FacetOption key={item.id} type="radio" name="product-vertical" checked={vertical === item.id} onChange={() => updateParams({ vertical: item.id })} label={isFa ? item.name_fa : item.name_en} count={products.filter((product) => product.vertical === item.id).length} />)}
            </fieldset>
            {hasFilters && <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center gap-1.5 border-2 border-ink bg-surface px-3 text-xs font-bold text-ink hover:bg-surface-dim focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><X className="size-4" aria-hidden />{isFa ? "پاک‌کردن فیلترها" : "Clear filters"}</button>}
          </div>
        </div>
      </aside>

      <section id="catalog-results" aria-label={t(ui, "title")} className="order-2 min-w-0 scroll-mt-24 lg:order-1 lg:col-start-1 lg:row-start-1">
        <div className="py-3 md:py-5">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p role="status" aria-live="polite" aria-atomic="true" className="text-sm font-bold text-ink-soft"><span className="text-brand-deep">{filtered.length.toLocaleString(isFa ? "fa-IR" : "en-US")}</span> {isFa ? "محصول پیدا شد" : "products found"}</p>
            {hasFilters && <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center gap-1 border-b-2 border-ink px-1 text-xs font-bold text-brand-deep hover:text-ink"><X className="size-4" aria-hidden />{isFa ? "پاک‌کردن همه" : "Clear all"}</button>}
          </div>
          <CatalogPagination pagination={pagination} />
          {filtered.length ? <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">{pagination.items.map((product) => <ProductCard key={product.slug} product={product} />)}</div> : <div className="flex flex-col items-center border-2 border-dashed border-line bg-surface px-6 py-16 text-center"><PixelCrumb size={110} /><p className="mt-6 max-w-[40ch] font-display text-xl font-bold">{hasFilters ? (isFa ? "محصولی با این فیلترها پیدا نشد." : "No products match these filters.") : (isFa ? ui.empty_fa : ui.empty_en)}</p>{hasFilters && <button type="button" onClick={clearFilters} className={`${buttonClass} mt-5`}>{isFa ? "پاک‌کردن فیلترها" : "Clear filters"}</button>}</div>}
          <CatalogPagination pagination={pagination} showPageSize={false} />
        </div>
      </section>
    </div>
  );
}
