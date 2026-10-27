import {
  Apple,
  Calculator,
  Droplets,
  GlassWater,
  Layers,
  Pizza,
  Scale,
  Snowflake,
  Thermometer,
  Timer,
  UtensilsCrossed,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";

/** Shared icon map keeps the tools hub and both navigation menus in sync. */
export const CALCULATOR_ICONS: Record<CalculatorDefinition["icon"], LucideIcon> = {
  calculator: Calculator,
  scale: Scale,
  layers: Layers,
  droplets: Droplets,
  pizza: Pizza,
  wheat: Wheat,
  thermometer: Thermometer,
  snowflake: Snowflake,
  nutrition: Apple,
  servings: UtensilsCrossed,
  timer: Timer,
  syrup: GlassWater,
};
