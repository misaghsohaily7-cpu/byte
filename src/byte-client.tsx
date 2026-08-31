"use client";

import dynamic from "next/dynamic";

/**
 * BYTE runs as a client-side app (react-router HashRouter needs the
 * browser's document, which does not exist during server rendering).
 * So we mount it client-side only; the server renders a cream shell
 * so there is no white flash while the bundle loads.
 */
const ByteApp = dynamic(() => import("@/byte-app"), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-cream" aria-hidden />,
});

export default function ByteClient() {
  return <ByteApp />;
}
