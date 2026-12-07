import { useReducedMotion } from "motion/react"
import { useEffect, useRef } from "react"

/* beUI's field feedback (components/motion/input): shake once when a field
   turns invalid. Reduced motion keeps the red border only. Native WAAPI, so it
   adds nothing to the first-load bundle (R1.2). */
export function useErrorShake<T extends HTMLElement>(invalid: boolean) {
  const ref = useRef<T>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    const node = ref.current
    if (!node || reduce || !invalid || !node.animate) return
    const animation = node.animate(
      [0, -6, 6, -4, 4, -2, 0].map((x) => ({ translate: `${x}px 0` })),
      { duration: 450, easing: "ease-out" }
    )
    return () => animation.cancel()
  }, [invalid, reduce])
  return ref
}

export { mergeRefs } from "@/lib/merge-refs"
