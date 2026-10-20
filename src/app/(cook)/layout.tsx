import { ContentProvider } from "@/data/client";
import { buildSiteSnapshot } from "@/lib/site-content";

/** Cook Mode shares the public content snapshot without mounting public chrome. */
export const revalidate = 60;

export default async function CookLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const content = await buildSiteSnapshot();
  return <ContentProvider content={content}>{children}</ContentProvider>;
}
