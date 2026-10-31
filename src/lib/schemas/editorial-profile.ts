import { z } from "zod";

const lineSchema = z.string().trim().min(1).max(180);
const resumeLinkSchema = z.object({
  labelFa: z.string().trim().max(40).default(""),
  labelEn: z.string().trim().max(40).default(""),
  url: z.string().trim().url().max(500).refine((value) => {
    try { return new URL(value).protocol === "https:"; } catch { return false; }
  }, "https_required"),
});

/** Public, editor-managed resume data. Never contains email, role or account credentials. */
export const editorialProfileSchema = z.object({
  headlineFa: z.string().trim().max(140).default(""),
  headlineEn: z.string().trim().max(140).default(""),
  locationFa: z.string().trim().max(80).default(""),
  locationEn: z.string().trim().max(80).default(""),
  expertiseFa: z.array(lineSchema).max(12).default([]),
  expertiseEn: z.array(lineSchema).max(12).default([]),
  experienceFa: z.array(lineSchema).max(12).default([]),
  experienceEn: z.array(lineSchema).max(12).default([]),
  educationFa: z.array(lineSchema).max(10).default([]),
  educationEn: z.array(lineSchema).max(10).default([]),
  languagesFa: z.array(lineSchema).max(10).default([]),
  languagesEn: z.array(lineSchema).max(10).default([]),
  socialLinks: z.array(resumeLinkSchema).max(8).default([]),
});

export type EditorialProfile = z.infer<typeof editorialProfileSchema>;

export const EMPTY_EDITORIAL_PROFILE: EditorialProfile = {
  headlineFa: "",
  headlineEn: "",
  locationFa: "",
  locationEn: "",
  expertiseFa: [],
  expertiseEn: [],
  experienceFa: [],
  experienceEn: [],
  educationFa: [],
  educationEn: [],
  languagesFa: [],
  languagesEn: [],
  socialLinks: [],
};

/** Bad legacy JSON degrades to an empty resume; unsafe links are never rendered. */
export function parseEditorialProfile(value: unknown): EditorialProfile {
  const parsed = editorialProfileSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : EMPTY_EDITORIAL_PROFILE;
}