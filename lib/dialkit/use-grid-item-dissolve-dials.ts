import { useEffect } from "react"
import { useDialKitController, type DialConfig } from "dialkit"
import { previewGridItemDissolve, setGridItemDissolveTuning } from "@/lib/animation/grid-item-dissolve"
import { dialkitDevOptions } from "@/lib/dialkit/dialkit-dev-options"

/**
 * The shipped look of the grid item delete dissolve. These values are applied in every
 * environment, so DialKit's "Save changes" (which rewrites the literals below) is what ships.
 * Slider tuples are [default, min, max, step].
 */
const GRID_ITEM_DISSOLVE_CONFIG = {
  preview: { type: "action", label: "Preview on 1 tile" },
  previewBatch: { type: "action", label: "Preview on 4 tiles" },
  timing: {
    durationMs: [600, 200, 3000, 10],
    easePower: [3.2, 1, 6, 0.1],
    fadeStart: [0.38, 0, 0.95, 0.01],
    staggerStepMs: [120, 0, 400, 5],
    staggerMaxSpanMs: [720, 0, 2000, 10],
    reset: { type: "action", label: "Reset timing" },
  },
  motion: {
    maxDropPx: [10, 0, 60, 1],
    maxGrowPx: [20, 0, 60, 1],
    blurMaxPx: [14, 0, 40, 0.5],
    bleedPx: [56, 0, 160, 2],
    reset: { type: "action", label: "Reset motion" },
  },
  grain: {
    grainEnabled: true,
    grainSizePx: [260, 128, 2048, 1],
    grainFallPx: [20, 0, 300, 1],
    grainFrequency: [0.9, 0.1, 2, 0.005],
    grainOpacity: [0.65, 0.1, 1, 0.01],
    reset: { type: "action", label: "Reset grain" },
  },
  warp: {
    warpEnabled: true,
    warpFrequency: [0.015, 0.002, 0.1, 0.001],
    warpScale: [30, 0, 120, 1],
    warpSoftenPx: [1, 0, 6, 0.1],
    reset: { type: "action", label: "Reset warp" },
  },
} satisfies DialConfig

type Group = "timing" | "motion" | "grain" | "warp"
const GROUPS: Group[] = ["timing", "motion", "grain", "warp"]

/** A group's defaults as written above: slider tuples give their first number, toggles their value. */
function groupDefaults<G extends Group>(group: G) {
  const out: Record<string, number | boolean> = {}
  for (const [key, value] of Object.entries(GRID_ITEM_DISSOLVE_CONFIG[group])) {
    if (Array.isArray(value)) out[key] = value[0]
    else if (typeof value === "boolean") out[key] = value
  }
  return out
}

/** A group's values without its reset button. */
function tuning(values: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(values).filter(([key]) => key !== "reset"))
}

export function useGridItemDissolveDials() {
  const dial = useDialKitController("Grid item dissolve", GRID_ITEM_DISSOLVE_CONFIG, {
    ...dialkitDevOptions("grid-item-dissolve"),
    onAction: (action) => {
      if (action === "preview") void previewGridItemDissolve(1)
      if (action === "previewBatch") void previewGridItemDissolve(4)
      const group = GROUPS.find((g) => action === `${g}.reset`)
      if (group) dial.setValues({ [group]: groupDefaults(group) })
    },
  })
  const p = dial.values

  useEffect(() => {
    setGridItemDissolveTuning({
      ...tuning(p.timing),
      ...tuning(p.motion),
      ...tuning(p.grain),
      ...tuning(p.warp),
    })
  }, [p.timing, p.motion, p.grain, p.warp])
}
