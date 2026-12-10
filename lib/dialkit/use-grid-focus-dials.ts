import { useEffect } from "react"
import { useDialKitController, type DialConfig } from "dialkit"
import { previewGridFocus, setGridFocusTuning, type Bezier } from "@/lib/animation/grid-focus"
import { dialkitDevOptions } from "@/lib/dialkit/dialkit-dev-options"

/**
 * The shipped look of the image expand (grid pushes away, image flies to the centre). These
 * values are applied in every environment, so DialKit's "Save changes" (which rewrites the
 * literals below) is what ships. Slider tuples are [default, min, max, step].
 */
const GRID_FOCUS_CONFIG = {
  preview: { type: "action", label: "Expand first image on screen" },
  timing: {
    openMs: [600, 150, 2000, 10],
    closeMs: [400, 150, 2000, 10],
    chromeFadeMs: [150, 0, 800, 10],
    detailsDelayMs: [240, 0, 1000, 10],
    detailsFadeMs: [450, 0, 800, 10],
    reset: { type: "action", label: "Reset timing" },
  },
  push: {
    pushFactor: [0.15, 0, 1.5, 0.01],
    pushMinPx: [48, 0, 300, 1],
    tileScale: [0.95, 0.6, 1.2, 0.01],
    tileFadeFraction: [0.6, 0.1, 1, 0.01],
    reset: { type: "action", label: "Reset push" },
  },
  /** Curve of the image flight and tile push, opening and closing (durations are openMs/closeMs). */
  movement: { type: "easing", duration: 0.1, ease: [0.2, 0.8, 0, 1] as Bezier },
} satisfies DialConfig

type Group = "timing" | "push"
const GROUPS: Group[] = ["timing", "push"]

/** A group's defaults as written above: slider tuples give their first number. */
function groupDefaults(group: Group) {
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(GRID_FOCUS_CONFIG[group])) {
    if (Array.isArray(value)) out[key] = value[0]
  }
  return out
}

/** A group's values without its reset button. */
function tuning(values: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(values).filter(([key]) => key !== "reset"))
}

export function useGridFocusDials() {
  const dial = useDialKitController("Grid image expand", GRID_FOCUS_CONFIG, {
    ...dialkitDevOptions("grid-image-expand"),
    onAction: (action) => {
      if (action === "preview") previewGridFocus()
      const group = GROUPS.find((g) => action === `${g}.reset`)
      if (group) dial.setValues({ [group]: groupDefaults(group) })
    },
  })
  const p = dial.values

  useEffect(() => {
    setGridFocusTuning({ ...tuning(p.timing), ...tuning(p.push) })
  }, [p.timing, p.push])

  useEffect(() => {
    // Only the curve is used (openMs/closeMs set the times). The control can switch to a
    // spring; that isn't supported here, so the last curve stays.
    if (p.movement.type === "easing") setGridFocusTuning({ moveEase: p.movement.ease })
  }, [p.movement])
}
