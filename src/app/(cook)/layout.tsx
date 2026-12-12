/** Guided pages supply only the selected recipe's ingredient registry. */
export const revalidate = 60;
export default function CookLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="kitchen-cook">{children}</div>;
}
