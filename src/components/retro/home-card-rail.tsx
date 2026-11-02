"use client";

import { Children, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { RetroButton } from "@/components/retro/retro-button";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";

interface HomeCardRailProps {
  children: ReactNode;
  label: string;
  isFa: boolean;
  allHref: string;
  allLabel: string;
}

type RailMetrics = { overflow: boolean; progress: number; thumbSize: number; atStart: boolean; atEnd: boolean };

/** Responsive, keyboard-accessible card rail used by the homepage shelves. */
export function HomeCardRail({ children, label, isFa, allHref, allLabel }: HomeCardRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const meterRef = useRef<HTMLDivElement>(null);
  const meterPointerRef = useRef<{ pointerId: number; grabOffset: number } | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; lastX: number; active: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const frameRef = useRef<number | null>(null);
  const [metrics, setMetrics] = useState<RailMetrics>({
    overflow: false,
    progress: 0,
    thumbSize: 100,
    atStart: true,
    atEnd: true,
  });
  const items = Children.toArray(children);

  const measure = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const firstItem = rail.firstElementChild as HTMLElement | null;
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const railRect = rail.getBoundingClientRect();
    const firstRect = firstItem?.getBoundingClientRect();
    const style = getComputedStyle(rail);
    const startPadding = Number.parseFloat(isFa ? style.paddingRight : style.paddingLeft) || 0;
    const offset = firstRect
      ? isFa ? firstRect.right - railRect.right : railRect.left - firstRect.left
      : -startPadding;
    const logicalOffset = Math.max(0, offset + startPadding);
    const edgeTolerance = 8;
    const atStart = logicalOffset <= edgeTolerance;
    const atEnd = logicalOffset >= maxScroll - edgeTolerance;
    const next: RailMetrics = {
      overflow: maxScroll > 2,
      progress: maxScroll > 2
        ? atStart ? 0 : atEnd ? 1 : Math.max(0, Math.min(1, logicalOffset / maxScroll))
        : 0,
      thumbSize: rail.scrollWidth > 0
        ? Math.max(16, Math.min(100, (rail.clientWidth / rail.scrollWidth) * 100))
        : 100,
      atStart,
      atEnd,
    };
    setMetrics((current) =>
      current.overflow === next.overflow &&
      current.atStart === next.atStart &&
      current.atEnd === next.atEnd &&
      Math.abs(current.progress - next.progress) < 0.005 &&
      Math.abs(current.thumbSize - next.thumbSize) < 0.5
        ? current
        : next,
    );
  }, [isFa]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => {
      observer.disconnect();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [items.length, measure]);

  function scheduleMeasure() {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      measure();
    });
  }

  function moveRail(direction: "previous" | "next") {
    const rail = railRef.current;
    if (!rail) return;
    const cards = Array.from(rail.children) as HTMLElement[];
    const railRect = rail.getBoundingClientRect();
    const visibleIndexes = cards.flatMap((card, index) => {
      const rect = card.getBoundingClientRect();
      return rect.right > railRect.left + 1 && rect.left < railRect.right - 1 ? [index] : [];
    });
    const firstVisible = visibleIndexes.length > 0 ? Math.min(...visibleIndexes) : 0;
    const firstCard = cards[firstVisible];
    const cardWidth = firstCard?.getBoundingClientRect().width || rail.clientWidth;
    const gap = Number.parseFloat(getComputedStyle(rail).columnGap) || 0;
    const cardsPerPage = Math.max(1, Math.floor((rail.clientWidth + gap) / (cardWidth + gap)));
    const nextIndex = direction === "next"
      ? Math.min(cards.length - 1, firstVisible + cardsPerPage)
      : Math.max(0, firstVisible - cardsPerPage);
    const target = cards[nextIndex];
    if (!target || target === firstCard) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const targetRect = target.getBoundingClientRect();
    const style = getComputedStyle(rail);
    const delta = isFa
      ? targetRect.right - (railRect.right - (Number.parseFloat(style.paddingRight) || 0))
      : targetRect.left - (railRect.left + (Number.parseFloat(style.paddingLeft) || 0));
    rail.scrollBy({ left: delta, behavior: reducedMotion ? "auto" : "smooth" });
  }

  const progressStyle = {
    "--rail-progress": String(metrics.progress),
    "--rail-thumb-size": `${metrics.thumbSize}%`,
  } as CSSProperties;
  const PreviousIcon = isFa ? ArrowRight : ArrowLeft;
  const NextIcon = isFa ? ArrowLeft : ArrowRight;
  const previousDisabled = !metrics.overflow || metrics.atStart;
  const nextDisabled = !metrics.overflow || metrics.atEnd;

  function scrollToProgress(progress: number) {
    const rail = railRef.current;
    if (!rail) return;
    const firstItem = rail.firstElementChild as HTMLElement | null;
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const railRect = rail.getBoundingClientRect();
    const firstRect = firstItem?.getBoundingClientRect();
    const style = getComputedStyle(rail);
    const startPadding = Number.parseFloat(isFa ? style.paddingRight : style.paddingLeft) || 0;
    const currentOffset = firstRect
      ? isFa ? firstRect.right - railRect.right : railRect.left - firstRect.left
      : 0;
    const targetOffset = -startPadding + Math.max(0, Math.min(1, progress)) * maxScroll;
    const delta = targetOffset - currentOffset;
    rail.scrollLeft += isFa ? -delta : delta;
  }

  function progressFromPointer(clientX: number, grabOffset = 0) {
    const meter = meterRef.current;
    if (!meter) return;
    const rect = meter.getBoundingClientRect();
    const thumbWidth = rect.width * metrics.thumbSize / 100;
    const travel = Math.max(1, rect.width - thumbWidth);
    const visualProgress = Math.max(0, Math.min(1, (clientX - grabOffset - rect.left - thumbWidth / 2) / travel));
    scrollToProgress(isFa ? 1 - visualProgress : visualProgress);
  }

  function handleMeterPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const thumb = event.currentTarget.querySelector<HTMLElement>(".home-card-rail-thumb");
    const thumbRect = thumb?.getBoundingClientRect();
    const grabbedThumb = thumbRect && event.clientX >= thumbRect.left && event.clientX <= thumbRect.right;
    const grabOffset = grabbedThumb ? event.clientX - (thumbRect.left + thumbRect.width / 2) : 0;
    meterPointerRef.current = { pointerId: event.pointerId, grabOffset };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    progressFromPointer(event.clientX, grabOffset);
  }

  function handleMeterPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const pointer = meterPointerRef.current;
    if (pointer?.pointerId !== event.pointerId) return;
    event.preventDefault();
    progressFromPointer(event.clientX, pointer.grabOffset);
  }

  function handleMeterPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (meterPointerRef.current?.pointerId !== event.pointerId) return;
    meterPointerRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleRailPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, input, select, textarea, [role=checkbox], [role=button]")) return;
    suppressClickRef.current = false;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, lastX: event.clientX, active: false };
  }

  function handleRailPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.active && Math.abs(event.clientX - drag.startX) < 6) return;
    if (!drag.active) {
      drag.active = true;
      suppressClickRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "true";
    }
    const deltaX = event.clientX - drag.lastX;
    event.currentTarget.scrollLeft += isFa ? deltaX : -deltaX;
    drag.lastX = event.clientX;
    event.preventDefault();
  }

  function handleRailPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    delete event.currentTarget.dataset.dragging;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleMeterKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const nextKey = isFa ? "ArrowLeft" : "ArrowRight";
    const previousKey = isFa ? "ArrowRight" : "ArrowLeft";
    const step = 0.1;
    if (event.key === "Home") scrollToProgress(0);
    else if (event.key === "End") scrollToProgress(1);
    else if (event.key === nextKey) scrollToProgress(metrics.progress + step);
    else if (event.key === previousKey) scrollToProgress(metrics.progress - step);
    else return;
    event.preventDefault();
  }

  return (
    <>
      <div
        ref={railRef}
        dir={isFa ? "rtl" : "ltr"}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="home-card-rail flex items-stretch gap-4 overflow-x-auto overscroll-x-contain px-1.5 pb-3 pt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        onScroll={scheduleMeasure}
        onPointerDown={handleRailPointerDown}
        onPointerMove={handleRailPointerMove}
        onPointerUp={handleRailPointerEnd}
        onPointerCancel={handleRailPointerEnd}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if (!suppressClickRef.current) return;
          suppressClickRef.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {Children.map(children, (child) => (
          <div className="home-card-rail-item flex min-w-0 items-stretch [&>*]:h-full [&>*]:min-w-0 [&>*]:w-full">
            {child}
          </div>
        ))}
      </div>

      {metrics.overflow && (
        <div dir={isFa ? "rtl" : "ltr"} className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={() => moveRail("previous")}
            disabled={previousDisabled}
            aria-label={isFa ? "رفتن به کارت‌های قبلی" : "Scroll to previous cards"}
            className="pressable-sm flex size-10 shrink-0 items-center justify-center border-2 border-ink bg-surface text-ink shadow-hard-xs transition-colors hover:bg-mustard disabled:cursor-not-allowed disabled:opacity-40"
          >
            <PreviousIcon className="size-4" aria-hidden />
          </button>
          <div
            ref={meterRef}
            role="slider"
            aria-label={isFa ? `پیشرفت در ${label}` : `${label} scroll position`}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(metrics.progress * 100)}
            aria-valuetext={`${Math.round(metrics.progress * 100)}%`}
            tabIndex={0}
            onKeyDown={handleMeterKeyDown}
            onPointerDown={handleMeterPointerDown}
            onPointerMove={handleMeterPointerMove}
            onPointerUp={handleMeterPointerUp}
            onPointerCancel={handleMeterPointerUp}
            className="relative h-10 min-w-0 flex-1 cursor-grab touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand active:cursor-grabbing"
          >
            <span className="home-card-rail-meter pointer-events-none absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 border border-ink">
              <span className="home-card-rail-thumb absolute inset-y-0 flex items-center justify-center" style={progressStyle}>
                <span className="home-card-rail-runner" aria-hidden="true"><PixelCrumb size={26} decorative /></span>
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => moveRail("next")}
            disabled={nextDisabled}
            aria-label={isFa ? "رفتن به کارت‌های بعدی" : "Scroll to next cards"}
            className="pressable-sm flex size-10 shrink-0 items-center justify-center border-2 border-ink bg-surface text-ink shadow-hard-xs transition-colors hover:bg-mustard disabled:cursor-not-allowed disabled:opacity-40"
          >
            <NextIcon className="size-4" aria-hidden />
          </button>
        </div>
      )}

      <div className="mt-5 flex justify-end">
        <RetroButton asChild tone="mustard" className="min-h-11 gap-2 px-4 font-mono text-xs font-bold uppercase tracking-wider">
          <Link href={allHref}>
            {allLabel}
            {isFa ? <ArrowLeft className="size-4" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
          </Link>
        </RetroButton>
      </div>
    </>
  );
}
