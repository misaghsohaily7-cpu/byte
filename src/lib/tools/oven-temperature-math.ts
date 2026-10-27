export type OvenTemperatureUnit = "c" | "f";

export interface OvenTemperatureResult {
  value: number;
  from: OvenTemperatureUnit;
  convertedValue: number;
  to: OvenTemperatureUnit;
}

/** Exact Celsius/Fahrenheit conversion for non-negative oven settings. */
export function convertOvenTemperature(
  value: number,
  from: OvenTemperatureUnit,
): OvenTemperatureResult | null {
  if (!Number.isFinite(value)) return null;
  if (from === "c" && (value < 0 || value > 1000)) return null;
  if (from === "f" && (value < 32 || value > 1832)) return null;

  const exact = from === "c" ? (value * 9) / 5 + 32 : ((value - 32) * 5) / 9;
  const to = from === "c" ? "f" : "c";
  return {
    value,
    from,
    convertedValue: Math.round(exact * 10) / 10,
    to,
  };
}
