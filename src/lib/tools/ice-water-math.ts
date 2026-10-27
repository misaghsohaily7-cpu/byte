export type IceWaterUnit = "c" | "f";

export interface IceWaterInput {
  totalWaterG: number;
  tapTemperature: number;
  targetTemperature: number;
  unit: IceWaterUnit;
}

export interface IceWaterResult extends IceWaterInput {
  status: "ready" | "below-freezing" | "tap-too-cold";
  iceG: number;
  tapWaterG: number;
}

/**
 * Professional baking ice-water estimate. The standard formula assumes
 * crushed ice at its melting point (0°C / 32°F) and that all ice melts.
 * The published denominator is +80°C or +112°F, respectively.
 */
export function calculateIceWater(input: IceWaterInput): IceWaterResult | null {
  const { totalWaterG, tapTemperature, targetTemperature, unit } = input;
  const values = [totalWaterG, tapTemperature, targetTemperature];
  if (!values.every((value) => Number.isFinite(value))) return null;
  if (totalWaterG <= 0 || totalWaterG > 1_000_000) return null;

  const freezingPoint = unit === "c" ? 0 : 32;
  const maxTemperature = unit === "c" ? 100 : 212;
  if (tapTemperature < freezingPoint || tapTemperature > maxTemperature) return null;

  if (targetTemperature < freezingPoint) {
    return { ...input, status: "below-freezing", iceG: 0, tapWaterG: totalWaterG };
  }
  if (targetTemperature > maxTemperature) return null;
  if (targetTemperature > tapTemperature) {
    return { ...input, status: "tap-too-cold", iceG: 0, tapWaterG: totalWaterG };
  }

  if (targetTemperature === tapTemperature) {
    return { ...input, status: "ready", iceG: 0, tapWaterG: totalWaterG };
  }

  const iceFactor = unit === "c" ? 80 : 112;
  const rawIceG = (totalWaterG * (tapTemperature - targetTemperature)) / (tapTemperature + iceFactor);
  const iceG = Math.round(rawIceG * 10) / 10;
  const tapWaterG = Math.round((totalWaterG - iceG) * 10) / 10;
  if (!Number.isFinite(iceG) || iceG < 0 || tapWaterG < 0) return null;

  return { ...input, status: "ready", iceG, tapWaterG };
}
