"use client"

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"

/* ─────────────────────────────────────────────────────────
 * GRID GLIDE
 *
 * Every tile sits in one container, absolutely positioned: its column (left, width) comes from
 * CSS (--col of --cols), its top from the measured heights above it. A tile never changes parent,
 * so React never remounts it when the layout changes and live website previews don't reload.
 *
 *   Delete / add / filter   tiles glide from their old spot to the new one
 *   Size slider             tiles snap to the new layout (instant)
 *   Window resize, images   tiles snap (no motion)
 *
 * Glides animate the `translate` property (FLIP), leaving `transform` free for other effects.
 * ───────────────────────────────────────────────────────── */

/** Delete glide: how long tiles take to close the gap, and the curve they move on. */
const GLIDE_MS = 400
const GLIDE_EASING = "cubic-bezier(0.2, 0.2, 0, 1)"

/** Marks a tile's slot in the grid container; the value is the item id. */
export const GRID_SLOT_ATTR = "data-masonry-slot"
const PLACED_ATTR = "data-placed"

type Mode = "snap" | "reflow" | "resize"
type Spot = { x: number; y: number }
type Glide = { anim: Animation; delay: number; duration: number }

function parseTranslate(value: string): Spot {
  if (!value || value === "none") return { x: 0, y: 0 }
  const [x = "0", y = "0"] = value.split(" ")
  return { x: parseFloat(x) || 0, y: parseFloat(y) || 0 }
}

type PlacementState = {
  columns: number
  placed: Map<string, Spot>
  glides: Map<string, Glide>
}

function slotsOf(container: HTMLElement): HTMLElement[] {
  return Array.from(container.children).filter((el): el is HTMLElement => el.hasAttribute(GRID_SLOT_ATTR))
}

/** The tile's glide, if it is still waiting or moving. */
function activeGlide(state: PlacementState, id: string): Glide | undefined {
  const glide = state.glides.get(id)
  if (!glide) return undefined
  const playState = glide.anim.playState
  return playState === "running" || playState === "paused" ? glide : undefined
}

function place(container: HTMLElement, state: PlacementState, mode: Mode): void {
  const cols = Math.max(1, state.columns)
  const slots = slotsOf(container)
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

  // Reads first: where each gliding tile is on screen right now, then sizes.
  const visual = new Map<string, Spot>()
  for (const slot of slots) {
    const id = slot.getAttribute(GRID_SLOT_ATTR)!
    const target = state.placed.get(id)
    if (!activeGlide(state, id) || !target) continue
    const offset = parseTranslate(getComputedStyle(slot).translate)
    visual.set(id, { x: target.x + offset.x, y: target.y + offset.y })
  }
  container.setAttribute(PLACED_ATTR, "")
  const colWidth = container.clientWidth / cols
  const heights = slots.map((slot) => slot.offsetHeight)
  const viewTop = -container.getBoundingClientRect().top
  const viewBottom = viewTop + window.innerHeight
  const onScreen = (spot: Spot, h: number) => spot.y < viewBottom && spot.y + h > viewTop

  // Round-robin columns, strict chronological order: left to right, top to bottom.
  const colY = new Array<number>(cols).fill(0)
  const next = slots.map((slot, i) => {
    const col = i % cols
    const spot = { x: col * colWidth, y: colY[col] }
    colY[col] += heights[i]
    return { slot, id: slot.getAttribute(GRID_SLOT_ATTR)!, col, spot, h: heights[i] }
  })

  container.style.height = `${Math.max(0, ...colY)}px`
  for (const { slot, col, spot } of next) {
    slot.style.setProperty("--col", String(col))
    slot.style.top = `${spot.y}px`
  }

  const glide = (slot: HTMLElement, id: string, from: Spot, to: Spot, delay: number, duration: number) => {
    state.glides.get(id)?.anim.cancel()
    const dx = from.x - to.x
    const dy = from.y - to.y
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
      state.glides.delete(id)
      return
    }
    const anim = slot.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], {
      duration,
      delay,
      easing: GLIDE_EASING,
      fill: "backwards",
    })
    state.glides.set(id, { anim, delay, duration })
    anim.onfinish = () => {
      if (state.glides.get(id)?.anim === anim) state.glides.delete(id)
    }
  }
  const stop = (id: string) => {
    state.glides.get(id)?.anim.cancel()
    state.glides.delete(id)
  }

  // Size slider: everything snaps to the new layout, instantly.
  if (mode === "resize") {
    for (const id of Array.from(state.glides.keys())) stop(id)
    state.placed = new Map(next.map(({ id, spot }) => [id, spot]))
    return
  }

  const moving = !reduceMotion && mode === "reflow"
  const nextPlaced = new Map<string, Spot>()
  for (const { slot, id, spot, h } of next) {
    nextPlaced.set(id, spot)
    const prev = state.placed.get(id)
    const running = activeGlide(state, id)
    const from = visual.get(id) ?? prev
    if (!from) continue // new tile: it simply appears in its spot

    if (moving) {
      // Tiles in or entering the view glide; the rest just move.
      if (onScreen(from, h) || onScreen(spot, h)) glide(slot, id, from, spot, 0, GLIDE_MS)
      else stop(id)
      continue
    }

    // Snap, but don't yank a tile that is mid-glide: send it to its new spot in the time it had left.
    if (running && !reduceMotion && (prev?.x !== spot.x || prev?.y !== spot.y)) {
      const elapsed = Number(running.anim.currentTime ?? 0)
      const delay = Math.max(0, running.delay - elapsed)
      const duration = Math.max(120, running.duration - Math.max(0, elapsed - running.delay))
      glide(slot, id, from, spot, delay, duration)
    } else if (running && reduceMotion) {
      stop(id)
    }
  }
  for (const id of state.glides.keys()) if (!nextPlaced.has(id)) state.glides.delete(id)
  state.placed = nextPlaced
}

/**
 * Positions the slots inside `containerRef` in round-robin columns (item 1 in column 1, item 2 in
 * column 2…), and glides them when `ids` or `columns` change. Before the first placement (server
 * render) the container shows a plain CSS grid in the same order.
 */
export function useMasonryPlacement(
  containerRef: RefObject<HTMLDivElement | null>,
  columns: number,
  ids: string[],
): void {
  const stateRef = useRef<PlacementState | null>(null)
  const observerRef = useRef<{ ro: ResizeObserver; observed: Set<Element> } | null>(null)
  const lastRef = useRef<{ columns: number; idsKey: string } | null>(null)

  // Declared before the placement effect so its cleanup runs first when effects re-run (Strict
  // Mode, Fast Refresh): the placement effect then builds a fresh observer and watches every tile.
  useLayoutEffect(
    () => () => {
      observerRef.current?.ro.disconnect()
      observerRef.current = null
    },
    [],
  )

  const idsKey = ids.join(",")
  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    const state = (stateRef.current ??= { columns, placed: new Map(), glides: new Map() })
    state.columns = columns
    const before = lastRef.current
    const mode: Mode = !before ? "snap" : before.columns !== columns ? "resize" : before.idsKey !== idsKey ? "reflow" : "snap"
    lastRef.current = { columns, idsKey }
    place(container, state, mode)

    // Heights change after placement (images and previews load, the window resizes): re-place,
    // no motion. Created here, not in a later effect, so the very first tiles are watched too.
    const watch = (observerRef.current ??= {
      ro: new ResizeObserver(() => {
        const el = containerRef.current
        if (el && stateRef.current) place(el, stateRef.current, "snap")
      }),
      observed: new Set<Element>(),
    })
    const slots = new Set<Element>(slotsOf(container))
    for (const el of watch.observed) {
      if (!slots.has(el)) {
        watch.ro.unobserve(el)
        watch.observed.delete(el)
      }
    }
    for (const el of slots) {
      if (!watch.observed.has(el)) {
        watch.ro.observe(el)
        watch.observed.add(el)
      }
    }
  }, [columns, idsKey, containerRef])
}

/* Dev preview: take tiles out of the grid (and put them back) without deleting anything. */

const PREVIEW_EVENT = "curator:grid-preview-hide"

export function setGridPreviewHidden(ids: string[], hidden: boolean): void {
  window.dispatchEvent(new CustomEvent(PREVIEW_EVENT, { detail: { ids, hidden } }))
}

/** How long a reflow glide takes, so a preview can wait for it. */
export function gridReflowMs(): number {
  return GLIDE_MS
}

export function useGridPreviewHidden(): Set<string> {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    const onPreview = (event: Event) => {
      const { ids, hidden: hide } = (event as CustomEvent<{ ids: string[]; hidden: boolean }>).detail
      setHidden((prev) => {
        const next = new Set(prev)
        ids.forEach((id) => (hide ? next.add(id) : next.delete(id)))
        return next
      })
    }
    window.addEventListener(PREVIEW_EVENT, onPreview)
    return () => window.removeEventListener(PREVIEW_EVENT, onPreview)
  }, [])
  return hidden
}
