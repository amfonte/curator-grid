/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 * Exit
 *    0ms   snap to absolute; opacity 1 → 0; x → exit offset
 *
 * Enter
 *   60ms   opacity 0 → 1; x offset → 0 (tab switch)
 * ───────────────────────────────────────────────────────── */

import { motion } from "motion/react"
import type { CSSProperties, ReactNode, RefObject } from "react"
import { cn } from "../lib/utils"
import { PANEL_ENTER_FADE_TRANSITION, PANEL_EXIT_FADE_TRANSITION } from "./panel-transitions"

type StackLayer = "exit-on-top" | "front" | "back"

export type PaneSlide = {
  enterX: number
  exitX: number
}

type PaneCustom = {
  stack?: StackLayer
  enterX?: number
  exitX?: number
  slideRef?: RefObject<PaneSlide>
}

const STACK_Z: Record<StackLayer, { rest: number; exit: number }> = {
  /** Tab switches: outgoing pane covers incoming. */
  "exit-on-top": { rest: 0, exit: 1 },
  /** Populated image stack: always above the empty placeholder. */
  front: { rest: 1, exit: 1 },
  /** Empty placeholder: always behind the image stack. */
  back: { rest: 0, exit: 0 },
}

const VARIANTS = {
  initial: ({ stack = "exit-on-top", enterX = 0 }: PaneCustom) => ({
    opacity: 0,
    x: enterX,
    position: "relative" as const,
    zIndex: STACK_Z[stack].rest,
  }),
  animate: ({ stack = "exit-on-top" }: PaneCustom) => ({
    opacity: 1,
    x: 0,
    position: "relative" as const,
    zIndex: STACK_Z[stack].rest,
    transition: PANEL_ENTER_FADE_TRANSITION,
  }),
  exit: ({ stack = "exit-on-top", exitX = 0, slideRef }: PaneCustom) => ({
    opacity: 0,
    x: slideRef?.current.exitX ?? exitX,
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    zIndex: STACK_Z[stack].exit,
    transition: PANEL_EXIT_FADE_TRANSITION,
  }),
}

type BlurFadePaneProps = {
  children: ReactNode
  className?: string
  innerClassName?: string
  innerStyle?: CSSProperties
  /** Skip enter when a parent already fades this tree (e.g. tab switch). */
  skipEnter?: boolean
  stack?: StackLayer
  /** Incoming x offset in px. Negative = from the left. Default 0 (no slide). */
  enterX?: number
  /** Outgoing x offset in px. Negative = to the left. Default 0 (no slide). */
  exitX?: number
  /** Shared with AnimatePresence so the exiting pane can read the new exit offset. */
  slideRef?: RefObject<PaneSlide>
}

export function BlurFadePane({
  children,
  className,
  innerClassName,
  innerStyle,
  skipEnter = false,
  stack = "exit-on-top",
  enterX = 0,
  exitX = 0,
  slideRef,
}: BlurFadePaneProps) {
  return (
    <motion.div
      inherit={false}
      className={cn("w-full", className, innerClassName)}
      style={innerStyle}
      custom={{ stack, enterX, exitX, slideRef }}
      variants={VARIANTS}
      initial={skipEnter ? false : "initial"}
      animate="animate"
      exit="exit"
    >
      {children}
    </motion.div>
  )
}
