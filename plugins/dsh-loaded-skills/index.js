/** Host half: registers the full-log Loaded skills projection. */
import { loadedSkillsProjection } from './lib/fold.js'

export const inject = ['sessionProjections']

/**
 * Register the projection on this plugin's own effect lifetime. The registry
 * returns an awaitable disposer; observing settlement keeps a registration
 * failure visible without delaying Client activation.
 */
export function apply(ctx) {
  const registration = ctx.sessionProjections.register(loadedSkillsProjection)
  Promise.resolve(registration).catch((error) => {
    console.error('[loaded-skills] projection registration failed:', error)
  })
}
