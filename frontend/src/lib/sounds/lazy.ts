// A Sound whose recipe (and the Web Audio engine behind it) loads on first play. The app keeps
// sounds off, so beUI components on the first screen use these to keep the engine out of the
// entry chunk (R1.2).
import type { PlayOptions, Sound, SoundTarget } from "./engine"

export function lazySound(name: string, load: () => Promise<Sound>): Sound {
  let loaded: Sound | null = null
  let pending: Promise<Sound> | null = null
  const get = () =>
    (pending ??= load().then((sound) => {
      loaded = sound
      return sound
    }))
  return {
    name,
    duration: 0,
    play(options?: PlayOptions) {
      if (loaded) loaded.play(options)
      else void get().then((sound) => sound.play(options))
    },
    render(target: SoundTarget) {
      if (loaded) loaded.render(target)
      else void get().then((sound) => sound.render(target))
    },
  }
}
