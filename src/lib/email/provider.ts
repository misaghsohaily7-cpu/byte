export type TransactionalEmail = {
  to: string;
  subject: string;
  text: string;
  purpose: "verify-email" | "password-reset" | "security-alert";
};

export type EmailTransport = "local-sink" | "http" | "resend";

const DEFAULT_EMAIL_FROM = "BYTE <no-reply@byte.food>";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 10_000;

type SinkEntry = TransactionalEmail & { createdAt: string };
type EmailGlobals = typeof globalThis & { __byteEmailSink?: SinkEntry[] };

function sink(): SinkEntry[] {
  const root = globalThis as EmailGlobals;
  root.__byteEmailSink ??= [];
  return root.__byteEmailSink;
}

export function emailTransport(): EmailTransport | null {
  const configured = process.env.BYTE_EMAIL_TRANSPORT?.trim();
  if (configured === "http") {
    return process.env.BYTE_EMAIL_ENDPOINT?.trim() && process.env.BYTE_EMAIL_API_KEY?.trim() ? "http" : null;
  }
  if (configured === "resend") {
    return process.env.RESEND_API_KEY?.trim() ? "resend" : null;
  }
  return process.env.NODE_ENV === "production" ? null : "local-sink";
}

export function emailBaseUrl(): string {
  const configured = process.env.NEXTAUTH_URL;
  const raw = configured ?? (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");
  if (!raw) throw new Error("NEXTAUTH_URL is required for transactional email links");
  const url = new URL(raw);
  if (url.username || url.password || (process.env.NODE_ENV === "production" && url.protocol !== "https:")) {
    throw new Error("Transactional email base URL must be an HTTPS origin");
  }
  return url.origin;
}

export async function sendTransactionalEmail(message: TransactionalEmail): Promise<EmailTransport> {
  const transport = emailTransport();
  if (!transport) throw new Error("Transactional email provider is not configured");

  if (transport === "local-sink") {
    const messages = sink();
    messages.push({ ...message, createdAt: new Date().toISOString() });
    if (messages.length > 50) messages.splice(0, messages.length - 50);
    return transport;
  }

  if (transport === "resend") {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from = process.env.BYTE_EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RESEND_TIMEOUT_MS);
    try {
      const response = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          tags: [{ name: "purpose", value: message.purpose }],
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Transactional email provider (resend) returned ${response.status}`);
      return transport;
    } finally {
      clearTimeout(timer);
    }
  }

  const endpoint = new URL(process.env.BYTE_EMAIL_ENDPOINT!.trim());
  if (process.env.NODE_ENV === "production" && endpoint.protocol !== "https:") {
    throw new Error("Transactional email endpoint must use HTTPS in production");
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.BYTE_EMAIL_API_KEY!.trim()}`,
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Transactional email provider returned ${response.status}`);
  return transport;
}

/** Test-only inspection hook; no route exposes the sink. */
export function readLocalEmailSink(): ReadonlyArray<SinkEntry> {
  return [...sink()];
}

export function clearLocalEmailSink(): void {
  sink().length = 0;
}

export function authEmailLink(path: "/verify-email" | "/reset-password", token: string): string {
  const link = new URL(path, emailBaseUrl());
  link.searchParams.set("token", token);
  return link.toString();
}
