import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// index.css names its own sizes and shadows (text-meta, shadow-raised, ...). Stock tailwind-merge would read
// `text-meta` as a colour and drop it next to `text-ink-3`, and `shadow-raised` as a shadow colour, so they are
// registered here. Every component imports `cn` from this file for that reason.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "tag",
            "micro",
            "meta",
            "body",
            "title",
            "section",
            "page",
            "hero",
            "code",
          ],
        },
      ],
      shadow: [{ shadow: ["hair", "raised", "seg", "pop", "float", "key"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
