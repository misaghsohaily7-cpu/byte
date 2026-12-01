"use client";

import { useEffect } from "react";
import { useLanguage } from "@/context/language-context";
import { localizeDigits } from "@/lib/design/numbers";

const SKIP_TEXT = "script,style,noscript,pre,code,kbd,samp,[data-number-locale='latin']";
const LOCALIZED_ATTRIBUTES = ["aria-label", "aria-valuetext", "alt", "placeholder", "title"] as const;
const TECHNICAL_TOKEN_RX = /((?:https?:\/\/|www\.|mailto:|@)\S+|[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)+(?:\/\S*)?|[a-z]+[0-9][a-z0-9_-]*|[0-9]+[a-z][a-z0-9_-]*)/gi;
const NEEDS_FA_DIGIT_RX = /[0-9\u0660-\u0669]/;
const NEEDS_EN_DIGIT_RX = /[\u0660-\u0669\u06F0-\u06F9]/;
let hasNormalizedOnce = false;

function needsLocalization(value: string, lang: "fa" | "en"): boolean {
  return lang === "fa" ? NEEDS_FA_DIGIT_RX.test(value) : NEEDS_EN_DIGIT_RX.test(value);
}

export function localizeOutsideUrls(value: string, lang: "fa" | "en"): string {
  if (!needsLocalization(value, lang)) return value;
  if (lang === "en") return localizeDigits(value, "en");
  let result = "";
  let lastIndex = 0;
  for (const match of value.matchAll(TECHNICAL_TOKEN_RX)) {
    const start = match.index ?? 0;
    if (start > lastIndex) result += localizeDigits(value.slice(lastIndex, start), lang);
    result += match[0];
    lastIndex = start + match[0].length;
  }
  if (lastIndex < value.length) result += localizeDigits(value.slice(lastIndex), lang);
  return result;
}

function normalizeTextNode(node: Node, lang: "fa" | "en", checkAncestors = true) {
  if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue || !needsLocalization(node.nodeValue, lang)) return;
  if (checkAncestors && node.parentElement?.closest(SKIP_TEXT)) return;

  const localized = localizeOutsideUrls(node.nodeValue, lang);
  if (localized !== node.nodeValue) node.nodeValue = localized;
}

function normalizeAttributes(element: Element, lang: "fa" | "en", checkSelf = true) {
  if (checkSelf && element.matches(SKIP_TEXT)) return;
  for (const name of LOCALIZED_ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (!value || !needsLocalization(value, lang)) continue;
    const localized = localizeOutsideUrls(value, lang);
    if (localized !== value) element.setAttribute(name, localized);
  }
}

function normalizeSubtree(root: Node, lang: "fa" | "en") {
  if (root instanceof Element) {
    if (root.matches(SKIP_TEXT) || root.parentElement?.closest(SKIP_TEXT)) return;
    normalizeAttributes(root, lang, false);
  } else {
    normalizeTextNode(root, lang, true);
    return;
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      // Rejecting a skipped Element automatically prunes its entire subtree.
      if (node instanceof Element && node.matches(SKIP_TEXT)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Element) normalizeAttributes(node, lang, false);
    else normalizeTextNode(node, lang, false);
  }
}

/**
 * Applies Persian/Latin numerals consistently to text rendered throughout the
 * app, including server-rendered content and UI that is added after hydration.
 * Inputs remain editable; code, script and deliberately Latin-numbered blocks
 * can opt out with `data-number-locale="latin"`.
 */
export function LocaleDigitLocalizer() {
  const { lang } = useLanguage();

  useEffect(() => {
    const root = document.body;
    if (!root) return;
    let observer: MutationObserver | null = null;
    let rafHandle: number | null = null;
    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;
    let started = false;

    const start = () => {
      if (started) return;
      started = true;
      hasNormalizedOnce = true;
      if (rafHandle !== null) {
        window.cancelAnimationFrame(rafHandle);
        rafHandle = null;
      }
      if (idleHandle !== null) {
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleHandle);
        idleHandle = null;
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }

      // Normalize text/attributes once hydration settles, then keep dynamic
      // mutations synchronized immediately on locale changes.
      normalizeSubtree(root, lang);
      observer = new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === "characterData") {
            normalizeTextNode(record.target, lang);
          } else if (record.type === "attributes" && record.target instanceof Element) {
            normalizeAttributes(record.target, lang);
          } else {
            for (const node of record.addedNodes) normalizeSubtree(node, lang);
          }
        }
      });

      observer.observe(root, {
        attributes: true,
        attributeFilter: [...LOCALIZED_ATTRIBUTES],
        characterData: true,
        childList: true,
        subtree: true,
      });
    };

    const schedule = () => {
      if (document.readyState === "complete") {
        if (hasNormalizedOnce) {
          start();
          return;
        }
        rafHandle = window.requestAnimationFrame(start);
        timeoutHandle = window.setTimeout(start, 100);
        return;
      }
      const idleWindow = window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
      };
      if (idleWindow.requestIdleCallback) {
        idleHandle = idleWindow.requestIdleCallback(start, { timeout: 600 });
      }
      timeoutHandle = window.setTimeout(start, 600);
    };

    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });

    return () => {
      window.removeEventListener("load", schedule);
      if (rafHandle !== null) window.cancelAnimationFrame(rafHandle);
      if (idleHandle !== null) {
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleHandle);
      }
      if (timeoutHandle !== null) window.clearTimeout(timeoutHandle);
      observer?.disconnect();
    };
  }, [lang]);

  return null;
}
