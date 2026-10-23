import {
  BookOpen,
  ChevronDown,
  Crown,
  Heart,
  House,
  Info,
  Languages,
  Mail,
  Menu,
  Newspaper,
  Search,
  ShieldCheck,
  ShoppingBag,
  UserRound,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Shared line-icon family for BYTE navigation and action controls. */
export type ByteIconName =
  | "home"
  | "recipes"
  | "tools"
  | "shop"
  | "me"
  | "articles"
  | "about"
  | "contact"
  | "club"
  | "search"
  | "account"
  | "cart"
  | "favorites"
  | "language"
  | "menu"
  | "close"
  | "down"
  | "admin";

const ICONS: Record<ByteIconName, LucideIcon> = {
  home: House,
  recipes: BookOpen,
  tools: Wrench,
  shop: ShoppingBag,
  me: UserRound,
  articles: Newspaper,
  about: Info,
  contact: Mail,
  club: Crown,
  search: Search,
  account: UserRound,
  cart: ShoppingBag,
  favorites: Heart,
  language: Languages,
  menu: Menu,
  close: X,
  down: ChevronDown,
  admin: ShieldCheck,
};

export function ByteIcon({
  name,
  className,
}: {
  name: ByteIconName;
  className?: string;
}) {
  const Icon = ICONS[name];
  return (
    <Icon
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
      strokeWidth={1.8}
    />
  );
}
