import {
  BookOpen,
  FlaskConical,
  GraduationCap,
  Megaphone,
  Mic,
  Newspaper,
  Play,
  Star,
} from "lucide-react";
import type { ArticleTypeIconKey, ArticleTypeMeta } from "@/lib/article-types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function ArticleTypeIcon({
  icon,
  className,
}: {
  icon: ArticleTypeIconKey;
  className?: string;
}) {
  switch (icon) {
    case "newspaper":
      return <Newspaper className={className} aria-hidden />;
    case "graduation":
      return <GraduationCap className={className} aria-hidden />;
    case "megaphone":
      return <Megaphone className={className} aria-hidden />;
    case "flask":
      return <FlaskConical className={className} aria-hidden />;
    case "star":
      return <Star className={className} aria-hidden />;
    case "book":
      return <BookOpen className={className} aria-hidden />;
    case "mic":
      return <Mic className={className} aria-hidden />;
    case "play":
      return <Play className={cn(className, "fill-current")} aria-hidden />;
  }
}

/**
 * Shared editorial category badge (اخبار / آموزشی / تبلیغاتی / علم غذا / بررسی / ویدیو / ...).
 */
export function ArticleTypeBadge({
  meta,
  isFa,
  size = "sm",
  useFullLabel = false,
  className,
}: {
  meta: ArticleTypeMeta;
  isFa: boolean;
  size?: "xs" | "sm" | "default";
  useFullLabel?: boolean;
  className?: string;
}) {
  const label = useFullLabel
    ? isFa
      ? meta.nameFa
      : meta.nameEn
    : isFa
      ? meta.shortFa
      : meta.shortEn;

  const badgeVariant = meta.badgeVariant === "ink" ? "neutral" : meta.badgeVariant;

  return (
    <Badge
      variant={badgeVariant}
      size={size}
      dir={isFa ? "rtl" : "ltr"}
      className={cn(
        "gap-1 font-bold",
        meta.badgeVariant === "ink" && "bg-ink text-surface",
        meta.badgeVariant === "outline" && "bg-surface/95 text-ink",
        className,
      )}
    >
      <ArticleTypeIcon icon={meta.icon} className="size-3 shrink-0" />
      <span>{label}</span>
    </Badge>
  );
}
