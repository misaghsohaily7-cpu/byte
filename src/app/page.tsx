import type { Metadata } from "next";
import { HomeScreen } from "@/screens/home-screen";

/**
 * / — HOME. Server page (R2): the client screen is server-rendered to
 * real HTML (Persian default), then hydrates and flips language if the
 * visitor has saved EN. Data still comes from src/data.
 */
export const revalidate = 60;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return <HomeScreen />;
}
