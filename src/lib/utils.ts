import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-weight": ["font-base", "font-heading"],
      rounded: [{ rounded: ["base"] }],
      shadow: [{ shadow: ["shadow", "hard", "hard-sm", "hard-hover"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
