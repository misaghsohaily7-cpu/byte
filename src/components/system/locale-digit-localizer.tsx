"use client";

import { useEffect } from "react";
import { useLanguage } from "@/context/language-context";
import { localizeDigits } from "@/lib/design/numbers";

const SKIP_TEXT = "script,style,noscript,pre,code,kbd,samp,[data-number-locale='latin']";
const LOCALIZED_ATTRIBUTES = ["aria-label", "aria-valuetext", "alt", "placeholder", "title"] as const;

function normalizeTextNode(node: Node, lang: "fa" | "en") {
  if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue || !/[0-9٠-٩۰-۹]/.test(node.nodeValue)) return;
  const parent = node.parentElement;
  if (parent?.closest(SKIP_TEXT)) return;

  const localized = localizeDigits(node.nodeValue, lang);
  if (localized !== node.nodeValue) node.nodeValue = localized;
}

function normalizeAttributes(element: Element, lang: "fa" | "en") {
  if (element.matches(SKIP_TEXT)) return;
  for (const name of LOCALIZED_ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (!value || !/[0-9٠-٩۰-۹]/.test(value)) continue;
    const localized = localizeDigits(value, lang);
    if (localized !== value) element.setAttribute(name, localized);
  }
}

function normalizeSubtree(root: Node, lang: "fa" | "en") {
  if (root instanceof Element) {
    if (root.matches(SKIP_TEXT)) return;
    normalizeAttributes(root, lang);
  }
  normalizeTextNode(root, lang);

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element && node.matches(SKIP_TEXT)) return NodeFilter.FILTER_REJECT;
      if (node.parentElement?.closest(SKIP_TEXT)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Element) normalizeAttributes(node, lang);
    else normalizeTextNode(node, lang);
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
    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;
    let started = false;

    const start = () => {
      if (started) return;
      started = true;
      if (idleHandle !== null) {
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleHandle);
        idleHandle = null;
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }

      // Do not rewrite server-rendered React text while streamed boundaries
      // may still be hydrating. Waiting for load + an idle slot avoids
      // changing the HTML React is currently reconciling.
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
      const idleWindow = window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
      };
      if (idleWindow.requestIdleCallback) {
        idleHandle = idleWindow.requestIdleCallback(start, { timeout: 1800 });
      }
      timeoutHandle = window.setTimeout(start, 1800);
    };

    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });

    return () => {
      window.removeEventListener("load", schedule);
      if (idleHandle !== null) {
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleHandle);
      }
      if (timeoutHandle !== null) window.clearTimeout(timeoutHandle);
      observer?.disconnect();
    };
  }, [lang]);

  return null;
}
