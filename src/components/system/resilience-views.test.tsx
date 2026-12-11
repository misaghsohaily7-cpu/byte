import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import GlobalError from "@/app/global-error";
import SiteError from "@/app/(site)/error";
import SiteLoading from "@/app/(site)/loading";
import CookError from "@/app/(cook)/error";
import CookLoading from "@/app/(cook)/loading";
import AdminPanelError from "@/app/admin/(panel)/error";
import AdminPanelLoading from "@/app/admin/(panel)/loading";
import PartnerError from "@/app/partner/error";
import PartnerLoading from "@/app/partner/loading";
import CreatorError from "@/app/creator/error";
import CreatorLoading from "@/app/creator/loading";
import EditorError from "@/app/editor/error";
import EditorLoading from "@/app/editor/loading";
import { SegmentErrorView } from "@/components/system/segment-error-view";
import { SegmentLoadingView } from "@/components/system/segment-loading-view";
import {
  extractClientError,
  reportClientError,
  resetClientErrorReporter,
  setClientErrorReporter,
  type ClientErrorPayload,
} from "@/lib/client-error-report";

const noop = () => {};

describe("client-error-report", () => {
  afterEach(() => {
    resetClientErrorReporter();
    vi.restoreAllMocks();
  });

  it("extracts name, message, and digest from Error instances and unknown throws", () => {
    const err = Object.assign(new TypeError("Sensitive DB error"), { digest: "dig_123" });
    expect(extractClientError(err)).toEqual({
      name: "TypeError",
      message: "Sensitive DB error",
      digest: "dig_123",
    });

    expect(extractClientError("boom")).toEqual({ message: "boom" });
    expect(extractClientError({ digest: "srv_99", message: "opaque" })).toEqual({
      message: "opaque",
      digest: "srv_99",
    });
    expect(extractClientError(null)).toEqual({ message: "Unknown error" });
  });

  it("reports structured payload via the configured reporter and never throws", () => {
    const captured: ClientErrorPayload[] = [];
    setClientErrorReporter((payload) => captured.push(payload));

    const err = Object.assign(new Error("Render crash"), { digest: "digest-xyz" });
    const payload = reportClientError(err, { surface: "admin", route: "/admin/recipes" });

    expect(captured).toHaveLength(1);
    expect(payload).toMatchObject({
      level: "error",
      msg: "client_error_boundary",
      surface: "admin",
      route: "/admin/recipes",
      digest: "digest-xyz",
      err: { name: "Error", message: "Render crash" },
    });

    setClientErrorReporter(() => {
      throw new Error("sink exploded");
    });
    expect(() => reportClientError(err, { surface: "site" })).not.toThrow();
  });
});

describe("SegmentErrorView & route error boundaries (SSR contract)", () => {
  it("renders accessible RTL fallback with digest reference and without leaking raw error messages", () => {
    const err = Object.assign(new Error("SUPER_SECRET_INTERNAL_STACK"), { digest: "ABC12345" });
    const html = renderToStaticMarkup(
      <SegmentErrorView
        error={err}
        retry={noop}
        surface="site"
        badgeFa="خطای صفحه"
        badgeEn="PAGE ERROR"
        titleFa="این صفحه درست باز نشد"
        titleEn="This page didn’t load correctly"
        descriptionFa="توضیح خطا"
        descriptionEn="Error description"
        actions={[{ href: "/", labelFa: "خانه", labelEn: "Home" }]}
      />,
    );

    expect(html).toContain('data-slot="segment-error-view"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("REF · ABC12345");
    expect(html).not.toContain("SUPER_SECRET_INTERNAL_STACK");
    expect(html).toContain('href="/"');
    expect(html).toContain("تلاش دوباره");
  });

  it("renders all route error boundaries cleanly without throwing", () => {
    const err = Object.assign(new Error("boom"), { digest: "D-42" });

    const globalHtml = renderToStaticMarkup(<GlobalError error={err} retry={noop} />);
    expect(globalHtml).toContain("<html");
    expect(globalHtml).toContain('role="alert"');
    expect(globalHtml).toContain("REF · D-42");

    const boundaries = [
      { surface: "site", html: renderToStaticMarkup(<SiteError error={err} retry={noop} />) },
      { surface: "cook", html: renderToStaticMarkup(<CookError error={err} retry={noop} />) },
      { surface: "admin", html: renderToStaticMarkup(<AdminPanelError error={err} retry={noop} />) },
      { surface: "partner", html: renderToStaticMarkup(<PartnerError error={err} retry={noop} />) },
      { surface: "creator", html: renderToStaticMarkup(<CreatorError error={err} retry={noop} />) },
      { surface: "editor", html: renderToStaticMarkup(<EditorError error={err} retry={noop} />) },
    ];

    for (const entry of boundaries) {
      expect(entry.html).toContain(`data-surface="${entry.surface}"`);
      expect(entry.html).toContain('role="alert"');
      expect(entry.html).toContain("REF · D-42");
    }
  });
});

describe("SegmentLoadingView & route loading skeletons (SSR contract)", () => {
  it("renders lightweight reduced-motion-safe skeletons for every variant", () => {
    const variants = [
      { name: "site", el: <SegmentLoadingView variant="site" /> },
      { name: "cook", el: <SegmentLoadingView variant="cook" /> },
      { name: "panel", el: <SegmentLoadingView variant="panel" fullScreen /> },
    ] as const;

    for (const v of variants) {
      const html = renderToStaticMarkup(v.el);
      expect(html).toContain('data-slot="segment-loading-view"');
      expect(html).toContain(`data-variant="${v.name}"`);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('data-slot="skeleton"');
      expect(html).toContain("motion-reduce:animate-none");
    }
  });

  it("renders all route loading.tsx files cleanly", () => {
    const loaders = [
      renderToStaticMarkup(<SiteLoading />),
      renderToStaticMarkup(<CookLoading />),
      renderToStaticMarkup(<AdminPanelLoading />),
      renderToStaticMarkup(<PartnerLoading />),
      renderToStaticMarkup(<CreatorLoading />),
      renderToStaticMarkup(<EditorLoading />),
    ];

    for (const html of loaders) {
      expect(html).toContain('data-slot="segment-loading-view"');
      expect(html).toContain('role="status"');
      expect(html).toContain("motion-reduce:animate-none");
    }
  });
});
