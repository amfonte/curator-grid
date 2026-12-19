/* ─────────────────────────────────────────────────────────
 * GRID FOCUS (image expand)
 *
 * Opening an image tile:
 *   the image        flies from its tile to the centre of the screen (FLIP on `transform`)
 *   other tiles      push away from it, shrink a little and fade out
 *   the clicked tile fades quickly (the flying image covers it)
 *   page controls    (nav, collection header, floating controls) fade out
 *
 * Closing plays it back from wherever things are, so closing mid-open is smooth.
 *
 * Tiles move on `transform`; the delete glide (./grid-glide) owns `translate`, so the two never
 * fight. Only tiles on screen move: the page can't scroll while the image is open.
 * ───────────────────────────────────────────────────────── */

import { GRID_SLOT_ATTR } from "@/lib/animation/grid-glide"

/**
 * Every value that shapes the motion. The dashboard applies the values from
 * lib/dialkit/use-grid-focus-dials.ts (the DialKit panel) on mount; these are the fallback and
 * should match that file.
 */
export type Bezier = [number, number, number, number]

export const GRID_FOCUS_DEFAULTS = {
  /** Image flight and tile push, opening and closing. */
  openMs: 600,
  closeMs: 400,
  /** One curve for that movement, opening and closing. */
  moveEase: [0.2, 0.8, 0, 1] as Bezier,
  /** Tiles move away by this fraction of their distance from the image, plus pushMinPx. */
  pushFactor: 0.15,
  pushMinPx: 48,
  /** Size tiles shrink to as they leave (1 = no change). */
  tileScale: 0.95,
  /** Tiles are fully faded by this fraction of the open. */
  tileFadeFraction: 0.6,
  /** Nav, collection header and floating controls. */
  chromeFadeMs: 150,
  /** The title appears this long after the open starts. */
  detailsDelayMs: 240,
  detailsFadeMs: 450,
}
export type GridFocusTuning = typeof GRID_FOCUS_DEFAULTS
const T: GridFocusTuning = { ...GRID_FOCUS_DEFAULTS }

export function setGridFocusTuning(values: Partial<GridFocusTuning>): void {
  Object.assign(T, values)
}

export function gridFocusTuning(): Readonly<GridFocusTuning> {
  return T
}

const bezier = ([x1, y1, x2, y2]: Bezier) => `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`
const FADE_OUT_EASING = "cubic-bezier(0.33, 1, 0.68, 1)"
/** Tiles fade back in evenly, so they don't sit solid under the image while it is still large. */
const FADE_IN_EASING = "cubic-bezier(0.45, 0, 0.55, 1)"
/** How fast the clicked tile's title and actions fade under the flying image. */
const SOURCE_FADE_MS = 140

/** Put on the page root: everything inside it that isn't the grid fades while an image is open. */
export const GRID_FOCUS_ROOT_ATTR = "data-grid-focus-root"
/** Put on an image tile's clickable image (the DialKit preview clicks it). */
export const GRID_EXPAND_TRIGGER_ATTR = "data-grid-expand-trigger"

type Part = { el: HTMLElement; kind: "tile" | "source" | "chrome"; anims: Animation[] }
let active: Part[] | null = null

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

function onScreen(r: DOMRect): boolean {
  return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth
}

/** Everything between the grid and the page root that isn't on the way up to the grid. */
function chromeAround(grid: HTMLElement): HTMLElement[] {
  const root = grid.closest(`[${GRID_FOCUS_ROOT_ATTR}]`)
  if (!root) return []
  const out: HTMLElement[] = []
  let node: HTMLElement = grid
  while (node !== root && node.parentElement) {
    const parent: HTMLElement = node.parentElement
    for (const sibling of Array.from(parent.children)) {
      if (sibling !== node && sibling instanceof HTMLElement) out.push(sibling)
    }
    node = parent
  }
  return out
}

/** Put everything back at once (an interrupted open, or the view unmounting). */
export function releaseGridFocus(): void {
  active?.forEach((part) => part.anims.forEach((a) => a.cancel()))
  active = null
}

/** Push the grid away from `source` (the tile's image) and fade the page controls. */
export function expandGridItem(source: HTMLElement): void {
  releaseGridFocus()
  const slot = source.closest<HTMLElement>(`[${GRID_SLOT_ATTR}]`)
  const grid = slot?.parentElement
  if (!slot || !grid) return

  const reduce = reduceMotion()
  const s = source.getBoundingClientRect()
  const cx = s.left + s.width / 2
  const cy = s.top + s.height / 2

  // Reads first, then start every animation.
  const tiles = Array.from(grid.children)
    .filter((el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute(GRID_SLOT_ATTR))
    .map((el) => ({ el, rect: el.getBoundingClientRect() }))
    .filter(({ el, rect }) => el === slot || onScreen(rect))

  const parts: Part[] = []
  for (const { el, rect } of tiles) {
    if (el === slot) {
      const anim = el.animate([{ opacity: 0 }], { duration: SOURCE_FADE_MS, easing: "ease-out", fill: "forwards" })
      parts.push({ el, kind: "source", anims: [anim] })
      continue
    }
    const anims = [
      el.animate([{ opacity: 0 }], {
        duration: T.openMs * T.tileFadeFraction,
        easing: FADE_OUT_EASING,
        fill: "forwards",
      }),
    ]
    if (!reduce) {
      const dx = rect.left + rect.width / 2 - cx
      const dy = rect.top + rect.height / 2 - cy
      const dist = Math.hypot(dx, dy) || 1
      const push = dist * T.pushFactor + T.pushMinPx
      anims.push(
        el.animate([{ transform: `translate(${(dx / dist) * push}px, ${(dy / dist) * push}px) scale(${T.tileScale})` }], {
          duration: T.openMs,
          easing: bezier(T.moveEase),
          fill: "forwards",
        }),
      )
    }
    parts.push({ el, kind: "tile", anims })
  }
  for (const el of chromeAround(grid)) {
    const anim = el.animate([{ opacity: 0 }], { duration: T.chromeFadeMs, easing: "ease-out", fill: "forwards" })
    parts.push({ el, kind: "chrome", anims: [anim] })
  }
  active = parts
}

/** Bring the grid and page controls back from wherever they are now. */
export function collapseGridItem(): Promise<void> {
  const parts = active
  active = null
  if (!parts) return Promise.resolve()

  // Read where everything is mid-motion, then hand over to the return animations.
  const now = parts.map((part) => {
    const cs = getComputedStyle(part.el)
    return { part, opacity: cs.opacity, transform: cs.transform }
  })
  const returning: Animation[] = []
  for (const { part, opacity, transform } of now) {
    part.anims.forEach((a) => a.cancel())
    const { el, kind } = part
    // One keyframe at offset 0: animate from here back to the element's own style.
    if (kind === "chrome") {
      returning.push(
        el.animate([{ opacity, offset: 0 }], {
          duration: T.chromeFadeMs,
          delay: Math.max(0, T.closeMs - T.chromeFadeMs),
          easing: "ease-out",
          fill: "backwards",
        }),
      )
      continue
    }
    // The clicked tile comes back only once the image has landed on it.
    returning.push(
      el.animate([{ opacity, offset: 0 }], {
        duration: kind === "source" ? SOURCE_FADE_MS : T.closeMs,
        delay: kind === "source" ? Math.max(0, T.closeMs - SOURCE_FADE_MS) : 0,
        easing: FADE_IN_EASING,
        fill: "backwards",
      }),
    )
    if (transform && transform !== "none") {
      returning.push(el.animate([{ transform, offset: 0 }], { duration: T.closeMs, easing: bezier(T.moveEase) }))
    }
  }
  return Promise.all(returning.map((a) => a.finished.catch(() => undefined))).then(() => undefined)
}

/* The expanded image: it lays out in its final spot, and these move it from / to the tile. */

function fromTo(from: DOMRect, to: DOMRect): string {
  const sx = to.width > 0 ? from.width / to.width : 1
  const sy = to.height > 0 ? from.height / to.height : 1
  return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx}, ${sy})`
}

const flights = new WeakMap<HTMLElement, Animation>()

/** Fly `img` (laid out in its expanded spot) out of the tile image `source`. */
export function flyImageIn(img: HTMLElement, source: HTMLElement): void {
  flights.get(img)?.cancel()
  img.style.transformOrigin = "0 0"
  const anim = reduceMotion()
    ? img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" })
    : img.animate([{ transform: fromTo(source.getBoundingClientRect(), img.getBoundingClientRect()) }, { transform: "none" }], {
        duration: T.openMs,
        easing: bezier(T.moveEase),
      })
  flights.set(img, anim)
}

/** Fly `img` back onto the tile image `source`, from wherever it is now. Resolves when it lands. */
export function flyImageOut(img: HTMLElement, source: HTMLElement): Promise<void> {
  const current = getComputedStyle(img)
  const transform = current.transform
  const opacity = current.opacity
  flights.get(img)?.cancel()
  img.style.transformOrigin = "0 0"
  const anim = reduceMotion()
    ? img.animate([{ opacity }, { opacity: 0 }], { duration: 160, easing: "ease-in", fill: "forwards" })
    : img.animate(
        [
          { transform: transform && transform !== "none" ? transform : "none" },
          { transform: fromTo(source.getBoundingClientRect(), img.getBoundingClientRect()) },
        ],
        { duration: T.closeMs, easing: bezier(T.moveEase), fill: "forwards" },
      )
  flights.set(img, anim)
  return anim.finished.then(
    () => undefined,
    () => undefined,
  )
}

/** Dev preview: expand the first image tile on screen. */
export function previewGridFocus(): void {
  const triggers = Array.from(document.querySelectorAll<HTMLElement>(`[${GRID_EXPAND_TRIGGER_ATTR}]`))
  const visible = triggers.find((el) => onScreen(el.getBoundingClientRect()))
  ;(visible ?? triggers[0])?.click()
}
