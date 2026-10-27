export type DoughTemperatureUnit = "c" | "f";

export interface DoughTemperatureInput {
  targetDoughTemp: number;
  roomTemp: number;
  flourTemp: number;
  frictionFactor: number;
  prefermentTemp?: number | null;
  unit: DoughTemperatureUnit;
}

export interface DoughTemperatureResult extends DoughTemperatureInput {
  waterTemp: number;
  factorCount: 3 | 4;
  waterStatus: "below-freezing" | "above-boiling" | "usable-range";
}

/**
 * DDT water-temperature formula. The friction factor is a temperature
 * difference and must use the same scale as the absolute temperature inputs.
 * A preferment adds a fourth temperature factor.
 */
export function calculateDoughWaterTemperature(
  input: DoughTemperatureInput,
): DoughTemperatureResult | null {
  const { targetDoughTemp, roomTemp, flourTemp, frictionFactor, prefermentTemp, unit } = input;
  const hasPreferment = typeof prefermentTemp === "number";
  const values = [targetDoughTemp, roomTemp, flourTemp, frictionFactor, ...(hasPreferment ? [prefermentTemp] : [])];
  if (!values.every((value) => typeof value === "number" && Number.isFinite(value))) return null;
  if (targetDoughTemp < 0 || (unit === "c" ? targetDoughTemp > 50 : targetDoughTemp > 122)) return null;
  if (frictionFactor < 0 || (unit === "c" ? frictionFactor > 50 : frictionFactor > 90)) return null;
  if (values.some((value) => value < (unit === "c" ? -50 : -58) || value > (unit === "c" ? 100 : 212))) return null;

  const factorCount: 3 | 4 = hasPreferment ? 4 : 3;
  const waterTemp =
    targetDoughTemp * factorCount - roomTemp - flourTemp - frictionFactor - (hasPreferment ? prefermentTemp! : 0);
  if (!Number.isFinite(waterTemp)) return null;

  const freezingPoint = unit === "c" ? 0 : 32;
  const boilingPoint = unit === "c" ? 100 : 212;
  const waterStatus = waterTemp < freezingPoint
    ? "below-freezing"
    : waterTemp > boilingPoint
      ? "above-boiling"
      : "usable-range";

  return {
    ...input,
    waterTemp: Math.round(waterTemp * 10) / 10,
    factorCount,
    waterStatus,
  };
}
