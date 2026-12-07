/** Height transitions — ease only, no spring overshoot. */
export const PANEL_LAYOUT_TRANSITION = {
  duration: 0.25,
  ease: [0.4, 0, 0.2, 1] as const,
}

/**
 * Tab switch and empty ↔ stack.
 *
 *    Fade out + slide  120ms  at 0ms
 *    Fade in + slide   200ms  at 60ms
 */
export const PANEL_CROSSFADE_MS = {
  fadeOut: 120,
  fadeIn: 200,
  enterDelay: 60,
} as const

/** Tab content offset — enter from one side, exit to the other. */
export const PANEL_ENTER_SLIDE_PX = 16

export const PANEL_FADE_EASE = [0.4, 0, 0.2, 1] as const

const SNAP = { duration: 0 } as const

const ms = (value: number) => value / 1000

/** Incoming: fade in and slide, if offset. */
export const PANEL_ENTER_FADE_TRANSITION = {
  opacity: {
    duration: ms(PANEL_CROSSFADE_MS.fadeIn),
    delay: ms(PANEL_CROSSFADE_MS.enterDelay),
    ease: PANEL_FADE_EASE,
  },
  x: {
    duration: ms(PANEL_CROSSFADE_MS.fadeIn),
    delay: ms(PANEL_CROSSFADE_MS.enterDelay),
    ease: PANEL_FADE_EASE,
  },
  position: SNAP,
  zIndex: SNAP,
}

/** Outgoing: fade and slide. */
export const PANEL_EXIT_FADE_TRANSITION = {
  opacity: {
    duration: ms(PANEL_CROSSFADE_MS.fadeOut),
    ease: PANEL_FADE_EASE,
  },
  x: {
    duration: ms(PANEL_CROSSFADE_MS.fadeOut),
    ease: PANEL_FADE_EASE,
  },
  position: SNAP,
  top: SNAP,
  left: SNAP,
  right: SNAP,
  zIndex: SNAP,
}
