import { Children, type ReactNode } from "react";
import { SectionActionLink } from "@/components/retro/action-link";

interface HomeCardRailProps {
  children: ReactNode;
  label: string;
  isFa: boolean;
  allHref: string;
  allLabel: string;
}

/** Responsive multi-column card grid used by homepage showcase shelves. */
export function HomeCardRail({ children, label, isFa, allHref, allLabel }: HomeCardRailProps) {
  return (
    <>
      <div
        dir={isFa ? "rtl" : "ltr"}
        role="region"
        aria-label={label}
        className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        {Children.map(children, (child) => (
          <div className="flex min-w-0 items-stretch [&>*]:h-full [&>*]:min-w-0 [&>*]:w-full">
            {child}
          </div>
        ))}
      </div>

      <div className="mt-6 flex justify-end">
        <SectionActionLink href={allHref} label={allLabel} isFa={isFa} />
      </div>
    </>
  );
}
