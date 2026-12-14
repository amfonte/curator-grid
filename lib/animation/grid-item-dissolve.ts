/**
 * Smoky dissolve for deleting grid items (images and live websites).
 *
 * Runs as a View Transition: each deleted tile is snapshotted, the live page underneath is left
 * alone, and only the snapshot animates — it drifts down, blurs, and erodes under a falling grain
 * mask. Live websites (iframes) can't be warped in the page because browsers draw embedded sites
 * separately, so their snapshot carries the warp; images are warped in the page right before the
 * snapshot is taken.
 *
 * Shares the fade hold and touch check with the collection/toast dissolve (./smoky-dissolve).
 */
import {
  prefersTouchSmokyDissolve,
  SMOKY_DISSOLVE_OPACITY_HOLD,
} from "@/lib/animation/smoky-dissolve"
import { gridReflowMs, setGridPreviewHidden } from "@/lib/animation/grid-glide"

/**
 * Every value that shapes the look. The dashboard applies the values from
 * lib/dialkit/use-grid-item-dissolve-dials.ts (the DialKit panel) on mount; these are the fallback
 * and should match that file.
 */
export const GRID_ITEM_DISSOLVE_DEFAULTS = {
  durationMs: 600,
  /** Ease-out power for drift, grow, blur and grain fall. */
  easePower: 3.2,
  /** Fraction of the run before the opacity fade starts (the edges erode first). */
  fadeStart: SMOKY_DISSOLVE_OPACITY_HOLD,
  /** Room around the tile for the smoke to spread into (the snapshot is masked to this box). */
  bleedPx: 56,
  maxGrowPx: 20,
  maxDropPx: 10,
  blurMaxPx: 14,
  grainEnabled: true,
  /** Grain stays one size at every grid density and slides straight down. */
  grainSizePx: 260,
  grainFallPx: 20,
  grainFrequency: 0.9,
  grainOpacity: 0.65,
  warpEnabled: true,
  /** Edge warp: noise frequency at the 6-up tile width, push in px, and a final soften blur. */
  warpFrequency: 0.015,
  warpScale: 30,
  warpSoftenPx: 1,
  /** Batch deletes dissolve one after another in reading order; the whole cascade stays short. */
  staggerStepMs: 120,
  staggerMaxSpanMs: 720,
}
export type GridItemDissolveTuning = typeof GRID_ITEM_DISSOLVE_DEFAULTS
const T: GridItemDissolveTuning = { ...GRID_ITEM_DISSOLVE_DEFAULTS }

export function setGridItemDissolveTuning(values: Partial<GridItemDissolveTuning>): void {
  Object.assign(T, values)
}

const KEYFRAME_STEPS = 30
const easeOut = (t: number) => 1 - Math.pow(1 - t, T.easePower)
function fade(p: number): number {
  if (p < T.fadeStart) return 0
  return easeOut((p - T.fadeStart) / Math.max(0.0001, 1 - T.fadeStart))
}

/**
 * Edge warp. A wide tile gets the 6-up warp magnified, so its edges have a few big irregular
 * lobes instead of many small repeating ripples. Lobes grow slower than the tile, and the push
 * grows slower still, so website text stays close to readable.
 */
const WARP_REF_W = 280
const warpZoom = (w: number) => Math.max(1, Math.round(Math.pow(w / WARP_REF_W, 0.75) * 4) / 4)
const warpPush = (z: number) => Math.round(T.warpScale * Math.sqrt(z))
const warpOctaves = (z: number) => (z > 2 ? 6 : 5)
const zoomKey = (z: number) => String(z).replace(".", "_")
const idKey = (n: number) => String(n).replace(/[^0-9]/g, "_")

const SVG_NS = "http://www.w3.org/2000/svg"
const ITEM_ATTR = "data-grid-item-id"
const ROOT_CLASS = "grid-item-dissolving"
const PREWARP_CLASS = "grid-item-dissolve-prewarp"
const SCROLL_VAR = "--grid-item-dissolve-scroll-y"

let defsEl: SVGDefsElement | null = null
function filterDefs(): SVGDefsElement {
  if (defsEl?.isConnected) return defsEl
  const svg = document.createElementNS(SVG_NS, "svg")
  svg.setAttribute("aria-hidden", "true")
  svg.setAttribute("width", "0")
  svg.setAttribute("height", "0")
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none"
  defsEl = document.createElementNS(SVG_NS, "defs")
  svg.appendChild(defsEl)
  document.body.appendChild(svg)
  return defsEl
}

function createFilter(id: string): SVGFilterElement {
  const f = document.createElementNS(SVG_NS, "filter")
  for (const [k, v] of Object.entries({
    id,
    x: "-10%",
    y: "-10%",
    width: "120%",
    height: "120%",
    "color-interpolation-filters": "sRGB",
  })) {
    f.setAttribute(k, v)
  }
  return f
}

/**
 * Edge warp filter. The noise is drawn once to a small PNG and fed through feImage, so the
 * browser never regenerates turbulence across a large tile (slow in Safari). Images use it in
 * the page right before the snapshot; websites use it on the snapshot itself.
 */
const warpFilters = new Map<string, Promise<string>>()
function warpFilter(maxDim: number, w: number): Promise<string> {
  const z = warpZoom(w)
  const pad = 160
  const cover = Math.max(1024, Math.ceil((maxDim + 2 * pad + 2 * T.bleedPx) / 256) * 256)
  const freq = T.warpFrequency
  const push = warpPush(z)
  const soften = T.warpSoftenPx
  const id = `grid-dissolve-warp-${cover}-${zoomKey(z)}-${idKey(freq)}-${push}-${idKey(soften)}`
  const cached = warpFilters.get(id)
  if (cached && document.getElementById(id)) return cached

  const pending = (async () => {
    const px = Math.round(cover / 4)
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${px}' height='${px}' viewBox='${-pad} ${-pad} ${cover} ${cover}'><filter id='t' filterUnits='userSpaceOnUse' x='${-pad}' y='${-pad}' width='${cover}' height='${cover}' color-interpolation-filters='sRGB'><feTurbulence type='fractalNoise' baseFrequency='${freq / z}' numOctaves='${warpOctaves(z)}' seed='8'/><feColorMatrix values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1'/></filter><rect x='${-pad}' y='${-pad}' width='${cover}' height='${cover}' filter='url(%23t)'/></svg>`
    const img = new Image()
    img.src = "data:image/svg+xml," + svg.replace(/</g, "%3C").replace(/>/g, "%3E")
    await img.decode()
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = px
    canvas.getContext("2d")?.drawImage(img, 0, 0, px, px)
    const url = canvas.toDataURL("image/png")

    const f = createFilter(id)
    const noise = document.createElementNS(SVG_NS, "feImage")
    for (const [k, v] of Object.entries({
      x: String(-pad),
      y: String(-pad),
      width: String(cover),
      height: String(cover),
      preserveAspectRatio: "none",
      result: "noise",
    })) {
      noise.setAttribute(k, v)
    }
    noise.setAttribute("href", url)
    noise.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url)
    const displace = document.createElementNS(SVG_NS, "feDisplacementMap")
    for (const [k, v] of Object.entries({
      in: "SourceGraphic",
      in2: "noise",
      scale: String(push),
      xChannelSelector: "R",
      yChannelSelector: "G",
      result: "displaced",
    })) {
      displace.setAttribute(k, v)
    }
    const softenBlur = document.createElementNS(SVG_NS, "feGaussianBlur")
    softenBlur.setAttribute("in", "displaced")
    softenBlur.setAttribute("stdDeviation", String(soften))
    f.append(noise, displace, softenBlur)
    filterDefs().appendChild(f)
    return id
  })()
  warpFilters.set(id, pending)
  pending.catch(() => warpFilters.delete(id))
  return pending
}

/** Fine grain, drawn once into a bitmap so every browser renders the same texture. */
const grainMasks = new Map<string, Promise<string>>()
function grainMask(): Promise<string> {
  const freq = T.grainFrequency
  const alpha = T.grainOpacity
  const key = `${freq}-${alpha}`
  const cached = grainMasks.get(key)
  if (cached) return cached
  const pending = (async () => {
    const size = 1024
    const img = new Image()
    img.src = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='5' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='${alpha}'/%3E%3C/svg%3E`
    await img.decode()
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = size
    canvas.getContext("2d")?.drawImage(img, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
    if (!blob) throw new Error("Grain mask could not be drawn")
    return URL.createObjectURL(blob)
  })()
  grainMasks.set(key, pending)
  pending.catch(() => grainMasks.delete(key))
  return pending
}

/**
 * `easeIn` above 1 softens the start: the ease-out curve otherwise begins at full speed, which suits
 * a small tile but reads as a lurch on the larger collection folder and toast.
 */
function keyframes(w: number, h: number, withGrain: boolean, easeIn = 1): Keyframe[] {
  const grow = Math.min(0.15, T.maxGrowPx / Math.max(1, w))
  const drop = Math.min(0.07 * h, T.maxDropPx)
  const frames: Keyframe[] = []
  for (let i = 0; i <= KEYFRAME_STEPS; i++) {
    const p = i / KEYFRAME_STEPS
    const s = easeOut(Math.pow(p, easeIn))
    const frame: Keyframe = {
      offset: p,
      opacity: 1 - fade(p),
      transform: `translate3d(0, ${(s * drop).toFixed(2)}px, 0) scale(${(1 + s * grow).toFixed(4)})`,
      filter: `blur(${(s * s * T.blurMaxPx).toFixed(2)}px)`,
    }
    if (withGrain) {
      const pos = `center ${(s * T.grainFallPx).toFixed(2)}px`
      frame.maskPosition = pos
      frame.webkitMaskPosition = pos
    }
    frames.push(frame)
  }
  return frames
}

function findTile(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${ITEM_ATTR}="${CSS.escape(id)}"]`)
}

function hide(el: HTMLElement) {
  el.style.visibility = "hidden"
}

type Target = {
  id: string
  el: HTMLElement
  /** Room added around the element for the smoke; 0 when the element already has its own. */
  bleed: number
  name: string
  w: number
  h: number
  prewarp: string | null
  snapWarp: string | null
}

let nameCounter = 0

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

type Source = { id: string; el: HTMLElement; bleed: number; measure: HTMLElement }

async function runDissolve(ids: string[], afterAnother: boolean): Promise<void> {
  if (typeof document === "undefined") return
  // Let the previous delete's removal land first, so this snapshot is taken of the tile where it
  // actually is.
  if (afterAnother) {
    await nextFrame()
    await nextFrame()
  }
  const tiles: Source[] = []
  for (const id of ids) {
    const el = findTile(id)
    if (el) tiles.push({ id, el, bleed: T.bleedPx, measure: (el.firstElementChild as HTMLElement | null) ?? el })
  }
  await runDissolveTargets(tiles)
}

/** How a single element (not a grid tile) dissolves. */
export type ElementDissolveOptions = {
  /** Soften the start of the motion; 1 is the tile curve. */
  easeIn?: number
  /** Warp the edges once before the snapshot (default). In Safari this delays the start, often by several hundred ms. */
  warp?: boolean
  /**
   * Hold the snapshot on its first frame until Safari has painted it, then play. Otherwise the
   * clock runs through that first slow paint and the dissolve visibly jumps ahead.
   */
  holdStart?: boolean
}

async function runDissolveTargets(tiles: Source[], opts: ElementDissolveOptions = {}): Promise<void> {
  if (tiles.length === 0) return

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (reduceMotion || typeof document.startViewTransition !== "function" || document.hidden) {
    tiles.forEach((t) => hide(t.el))
    return
  }

  // Only tiles on screen dissolve; the rest just disappear.
  const onScreen = tiles.filter(({ el }) => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight
  })
  tiles.filter((t) => !onScreen.includes(t)).forEach((t) => hide(t.el))
  if (onScreen.length === 0) return

  // Touch devices: motion, blur and fade only. Filters and grain can't paint at interactive rates there.
  const lite = prefersTouchSmokyDissolve()
  const grain = lite || !T.grainEnabled ? null : await grainMask().catch(() => null)

  const targets: Target[] = []
  for (const { id, el, bleed, measure } of onScreen) {
    const { width: w, height: h } = measure.getBoundingClientRect()
    const isSite = !!el.querySelector("iframe")
    let prewarp: string | null = null
    let snapWarp: string | null = null
    if (!lite && T.warpEnabled && opts.warp !== false) {
      const warp = await warpFilter(Math.max(w, h), w).catch(() => null)
      if (isSite) snapWarp = warp
      else prewarp = warp
    }
    targets.push({ id, el, bleed, name: `grid-item-del-${++nameCounter}`, w, h, prewarp, snapWarp })
  }

  // Preparing the warp can take a moment; pick up any tile React remounted meanwhile.
  const live = targets
    .map((t) => ({ ...t, el: t.el.isConnected ? t.el : t.id ? findTile(t.id) : null }))
    .filter((t): t is Target => !!t.el)
  if (live.length === 0) return

  // Reading order: row by row, left to right.
  const pos = new Map(live.map((t) => [t, t.el.getBoundingClientRect()]))
  live.sort((a, b) => {
    const ra = pos.get(a)!
    const rb = pos.get(b)!
    return Math.abs(ra.top - rb.top) > 24 ? ra.top - rb.top : ra.left - rb.left
  })
  const step = live.length > 1 ? Math.min(T.staggerStepMs, T.staggerMaxSpanMs / (live.length - 1)) : 0
  const delayOf = new Map(live.map((t, i) => [t, Math.round(i * step)]))
  // Warping a tile in the page shows for a frame while the snapshot is taken. That's hidden for a
  // tile that starts dissolving right away, but a tile waiting its turn would flash warped and snap
  // back, so its snapshot carries the warp instead.
  for (const t of live) {
    if (t.prewarp && delayOf.get(t)! > 0) {
      t.snapWarp = t.prewarp
      t.prewarp = null
    }
  }

  const style = document.createElement("style")
  style.textContent = live
    .map((t) => {
      const pair = [
        // A tile waiting its turn stays live in the page; its snapshot shows only once it starts.
        ...(delayOf.get(t)! > 0 ? ["opacity: 0"] : []),
        "transform-origin: 50% 0%",
        `translate: 0 var(${SCROLL_VAR}, 0px)`,
        ...(grain
          ? [
              `-webkit-mask-image: url("${grain}")`,
              `mask-image: url("${grain}")`,
              "-webkit-mask-repeat: repeat",
              "mask-repeat: repeat",
              `-webkit-mask-size: ${T.grainSizePx}px ${T.grainSizePx}px`,
              `mask-size: ${T.grainSizePx}px ${T.grainSizePx}px`,
              "-webkit-mask-position: center 0px",
              "mask-position: center 0px",
            ]
          : []),
      ]
      const old = t.snapWarp ? `::view-transition-old(${t.name}) { filter: url(#${t.snapWarp}); }` : ""
      return `::view-transition-image-pair(${t.name}) { ${pair.join("; ")}; }\n${old}`
    })
    .join("\n")
  document.head.appendChild(style)

  // Bleed: padding gives the snapshot room for the smoke without moving anything. The top is pulled
  // back with a relative offset rather than a negative top margin, because two deleted tiles stacked
  // in one column would have their negative margins collapse together and shift the lower tile.
  for (const t of live) {
    const bleed = t.bleed
    if (bleed > 0) {
      t.el.style.position = "relative"
      t.el.style.top = `-${bleed}px`
      t.el.style.margin = `0 -${bleed}px -${bleed * 2}px`
      t.el.style.padding = `${bleed}px`
    }
    t.el.style.setProperty("view-transition-name", t.name)
    if (t.prewarp) {
      t.el.style.setProperty("--grid-item-dissolve-prewarp", `url(#${t.prewarp})`)
      t.el.classList.add(PREWARP_CLASS)
    }
  }

  const release = (t: Target) => {
    if (t.bleed > 0) {
      t.el.style.removeProperty("position")
      t.el.style.removeProperty("top")
      t.el.style.removeProperty("margin")
      t.el.style.removeProperty("padding")
    }
    t.el.style.removeProperty("view-transition-name")
    t.el.style.removeProperty("--grid-item-dissolve-prewarp")
    t.el.classList.remove(PREWARP_CLASS)
  }
  const handoffs: Animation[] = []

  // Keep the dissolving snapshot pinned to its spot in the page if the user scrolls mid-animation.
  const root = document.documentElement
  const startY = window.scrollY
  const onScroll = () => root.style.setProperty(SCROLL_VAR, `${startY - window.scrollY}px`)
  root.classList.add(ROOT_CLASS)
  window.addEventListener("scroll", onScroll, { passive: true })

  try {
    const vt = document.startViewTransition(() => {
      for (const t of live) {
        release(t)
        if (delayOf.get(t) === 0) hide(t.el)
      }
    })
    try {
      await vt.ready
      const started: Animation[] = []
      for (const t of live) {
        const delay = delayOf.get(t)!
        const anim = root.animate(keyframes(t.w, t.h, !!grain, opts.easeIn), {
          duration: T.durationMs,
          delay,
          easing: "linear",
          fill: "forwards",
          pseudoElement: `::view-transition-image-pair(${t.name})`,
        })
        started.push(anim)
        // Swap the live tile for its snapshot on the same frame the snapshot starts dissolving.
        if (delay > 0) {
          handoffs.push(
            t.el.animate([{ visibility: "hidden" }, { visibility: "hidden" }], { delay, duration: 1, fill: "forwards" }),
          )
        }
      }
      if (opts.holdStart) {
        started.forEach((a) => a.pause())
        await nextFrame()
        await nextFrame()
        started.forEach((a) => a.play())
      }
    } catch {
      // Transition skipped (e.g. tab hidden): the tiles are simply gone.
    }
    await vt.finished.catch(() => {})
  } finally {
    for (const t of live) {
      release(t)
      hide(t.el)
    }
    handoffs.forEach((a) => a.cancel())
    window.removeEventListener("scroll", onScroll)
    root.classList.remove(ROOT_CLASS)
    root.style.removeProperty(SCROLL_VAR)
    style.remove()
  }
}

let queue: Promise<void> = Promise.resolve()
let pending = 0

/**
 * Dissolve the grid tiles for these item ids. Resolves once the animation has finished; the tiles
 * stay hidden (still holding their space) until the caller removes them, so the grid closes the
 * gap after the smoke clears. Calls are queued, since only one View Transition can run at a time.
 */
export function dissolveGridItems(ids: string[]): Promise<void> {
  const afterAnother = pending > 0
  pending++
  const run = queue.then(() => runDissolve(ids, afterAnother)).finally(() => {
    pending--
  })
  queue = run.catch(() => {})
  return run.catch((error) => {
    console.error("Grid item dissolve failed:", error)
    ids.map(findTile).forEach((el) => el && hide(el))
  })
}

/**
 * Dev tuning: play the dissolve on the first `count` tiles on screen without deleting anything.
 * The grid then closes the gap as it would after a delete, holds, and puts the tiles back.
 */
export async function previewGridItemDissolve(count: number): Promise<void> {
  if (typeof document === "undefined") return
  const ids = Array.from(document.querySelectorAll<HTMLElement>(`[${ITEM_ATTR}]`))
    .filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && el.style.visibility !== "hidden"
    })
    .map((el) => el.getAttribute(ITEM_ATTR)!)
    .slice(0, Math.max(1, count))
  if (ids.length === 0) return
  await dissolveGridItems(ids)
  setGridPreviewHidden(ids, true)
  await new Promise((resolve) => setTimeout(resolve, gridReflowMs() + 900))
  setGridPreviewHidden(ids, false)
}

/**
 * The same dissolve for one element outside the grid (the collection-cancel folder and the
 * extension toast in Safari). `el` must already have room around its content for the smoke, as the
 * smoky dissolve shells do; `measure` is the content box that sizes the drift, grow and warp. The
 * element is left hidden; the caller unmounts it or calls the returned restore.
 */
export function dissolveElement(
  el: HTMLElement,
  measure: HTMLElement = el,
  opts: ElementDissolveOptions = {},
): Promise<void> {
  const run = queue.then(() => runDissolveTargets([{ id: "", el, bleed: 0, measure }], opts))
  queue = run.catch(() => {})
  return run.catch((error) => {
    console.error("Element dissolve failed:", error)
    hide(el)
  })
}

/** Whether this browser can run the snapshot dissolve at all. */
export function canDissolveElement(): boolean {
  return typeof document !== "undefined" && typeof document.startViewTransition === "function"
}

/** Attribute that marks a grid tile so its delete can find it. */
export const GRID_ITEM_DISSOLVE_ATTR = ITEM_ATTR

/**
 * Prepare the grain and warp for tiles like `samples` ahead of time, so the first delete
 * starts without a pause. Desktop only.
 */
export function prewarmGridItemDissolve(samples: HTMLElement[]): void {
  if (typeof document === "undefined" || prefersTouchSmokyDissolve()) return
  void grainMask().catch(() => {})
  for (const tile of samples) {
    const content = (tile.firstElementChild as HTMLElement | null) ?? tile
    const { width: w, height: h } = content.getBoundingClientRect()
    if (w > 0) void warpFilter(Math.max(w, h), w).catch(() => {})
  }
}
