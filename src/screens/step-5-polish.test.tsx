import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "unauthenticated", data: null }),
  signIn: vi.fn(),
}));
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: true,
    lang: "fa",
    t: (block: Record<string, string>, key: string) => block[`${key}_fa`] ?? block[key] ?? key,
  }),
}));
vi.mock("@/components/layout/page-hero", () => ({
  PageHero: ({ title }: { title: string }) => <div data-page-hero="">{title}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock("@/data/client", () => ({
  useContent: () => ({
    getProductBySlug: () => undefined,
  }),
  UI: {
    auth: {
      kicker_fa: "بایت آی‌دی",
      panel_title_fa: "حساب بایت",
      panel_sub_fa: "همگام‌سازی و ذخیره",
      panel_saved_fa: "دستورهای ذخیره‌شده",
      panel_sync_fa: "همگام‌سازی",
      panel_private_fa: "حریم خصوصی",
      login_title_fa: "ورود",
      register_title_fa: "ساخت حساب",
      login_sub_fa: "وارد حساب خود شو",
      register_sub_fa: "حساب بساز",
      identifier_fa: "ایمیل یا نام کاربری",
      identifier_ph_fa: "name@example.com",
      password_fa: "رمز عبور",
      forgot_link_fa: "فراموشی رمز عبور",
      login_btn_fa: "ورود",
      switch_to_register_fa: "حساب نداری؟ ثبت‌نام کن",
      partner_login_link_fa: "ورود همکاران",
      show_pw_fa: "نمایش رمز",
      hide_pw_fa: "پنهان کردن رمز",
    },
    club: {
      title_fa: "بایت کلاب",
      sub_fa: "عضویت تخصصی",
      cta_explore_fa: "مشاهده پلن‌ها",
      ben_title_fa: "مزایا",
      ben_kicker_fa: "مزایا",
      b1_fa: "ابزارها",
      b2_fa: "محتوا",
      b3_fa: "تخفیف",
      b4_fa: "پشتیبانی",
      ben_honest_fa: "شفافیت کامل",
      plans_kicker_fa: "پلن‌ها",
      plans_title_fa: "انتخاب عضویت",
    },
    contact: {
      title_fa: "تماس با ما",
      sub_fa: "پیام بفرست",
      kicker: "PING",
      channels_kicker: "CHANNELS",
      channels_title_fa: "راه‌های ارتباطی",
      email_aria_fa: "ایمیل بایت",
      email_label_fa: "ایمیل مستقیم",
      email_desc_fa: "پاسخگویی سریع",
      form_kicker: "FORM",
      form_title_fa: "ارسال پیام",
      form_name_fa: "نام",
      form_name_ph_fa: "نام شما",
      form_email_fa: "ایمیل",
      form_email_ph_fa: "you@example.com",
      form_message_fa: "پیام",
      form_message_ph_fa: "متن پیام...",
      form_send_fa: "ارسال پیام",
      form_reset_fa: "پاک کردن",
      note_title_fa: "نکته",
      note_text_fa: "متن نکته",
      order_chip_fa: "سفارش",
      order_clear_fa: "حذف",
    },
  },
}));

import { AuthScreen } from "./auth-screen";
import { ClubScreen } from "./club-screen";
import { ContactScreen } from "./contact-screen";

describe("Step 5 — Final UI/UX polish SSR contract", () => {
  it("AuthScreen uses high-contrast wordmark on dark panel and Estedad labels in Persian", () => {
    const html = renderToString(<AuthScreen mode="login" />).replace(/<!-- -->/g, "");
    expect(html).toContain("text-panel-text");
    expect(html).toContain("font-body text-xs font-semibold");
    expect(html).not.toContain('font-display text-2xl font-bold tracking-tight text-ink');
  });

  it("ClubScreen hides internal sales-hypothesis copy and renders clear public availability copy", () => {
    const html = renderToString(<ClubScreen plans={[]} />).replace(/<!-- -->/g, "");
    expect(html).not.toContain("آزمون فروش");
    expect(html).not.toContain("sales hypothesis");
    expect(html).toContain("به‌زودی هم‌زمان با فعال‌شدن درگاه پرداخت");
  });

  it("ContactScreen renders mailto link alongside standalone Copy Email button", () => {
    const html = renderToString(<ContactScreen />).replace(/<!-- -->/g, "");
    expect(html).toContain("mailto:hello@byte.food");
    expect(html).toContain('aria-label="کپی آدرس ایمیل بایت"');
    expect(html).toContain("کپی ایمیل");
  });
});
