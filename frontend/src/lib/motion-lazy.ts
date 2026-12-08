// R1.2 (first-load budget): every `motion/react` import in the app resolves here (vite.config.ts alias).
// Components use the slim `m` proxy instead of the full `motion` one, and main.tsx loads the animation
// features with <LazyMotion> after the first render, so beUI's motion components can sit on the first
// screen without shipping the whole animation runtime in the entry chunk. Until the features arrive
// (a few ms after load) components render in their final state without animating.
export * from "motion-real"
export { m as motion } from "motion-real"
