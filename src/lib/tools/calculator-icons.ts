import {
  Calculator,
  Droplets,
  Layers,
  Pizza,
  Scale,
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
};
