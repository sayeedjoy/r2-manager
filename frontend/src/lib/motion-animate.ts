// R1.2: motion's imperative animate() is a large slice of the runtime. Components on the first
// screen import it from here on demand (`import("@/lib/motion-animate")`) so it stays out of the
// entry chunk. See lib/motion-lazy.ts.
export { animate } from "motion/react"
