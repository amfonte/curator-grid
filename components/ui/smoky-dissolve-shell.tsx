"use client"

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import {
  prefersSafariSmokyDissolve,
  prefersTouchSmokyDissolve,
  SMOKY_DISSOLVE_MASK_IMAGE,
  SMOKY_DISSOLVE_MS,
  smokyDissolveEaseOut,
  smokyDissolveFade,
} from "@/lib/animation/smoky-dissolve"
import {
  canDissolveElement,
  dissolveElement,
  prewarmGridItemDissolve,
} from "@/lib/animation/grid-item-dissolve"

export type SmokyDissolveVariant = "default" | "toast" | "collection"

export interface SmokyDissolveShellProps {
  dissolving: boolean
  children: ReactNode
  className?: string
  style?: CSSProperties
  variant?: SmokyDissolveVariant
}

/**
 * Desktop: full smoky dissolve (SVG filter + noise mask) via rAF.
 * Touch: one compositor CSS animation — smooth poof without per-frame filter repaints.
 * Desktop Safari: the grid item delete dissolve (a View Transition snapshot), which Safari can play.
 */
export function SmokyDissolveShell({
  dissolving,
  children,
  className,
  style,
  variant = "default",
}: SmokyDissolveShellProps) {
  const ref = useRef<HTMLDivElement>(null)
  const touchRef = useRef(prefersTouchSmokyDissolve())
  const safariRef = useRef(prefersSafariSmokyDissolve() && !prefersTouchSmokyDissolve() && canDissolveElement())

  // Safari: prepare the grain and the warp for this size while idle, so the dissolve starts at once.
  useEffect(() => {
    if (!safariRef.current || !ref.current) return
    const el = ref.current
    const id = window.setTimeout(() => prewarmGridItemDissolve([el]), 300)
    return () => window.clearTimeout(id)
  }, [])

  useLayoutEffect(() => {
    if (!dissolving || !ref.current) return

    const el = ref.current
    const active = document.activeElement
    if (active instanceof HTMLElement && el.contains(active)) {
      active.blur()
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.opacity = "0"
      return () => {
        el.style.removeProperty("opacity")
      }
    }

    if (touchRef.current) {
      el.classList.add("smoky-dissolve-shell-active", "smoky-dissolve-shell-active--touch")
      return () => {
        el.classList.remove("smoky-dissolve-shell-active", "smoky-dissolve-shell-active--touch")
        el.style.removeProperty("opacity")
      }
    }

    if (safariRef.current) {
      const content = el.querySelector<HTMLElement>(":scope > .smoky-dissolve-content") ?? el
      // Hold the first frame until Safari has drawn it (the warp makes that first paint slow), and
      // ease into the motion, so the larger folder and toast don't lurch.
      void dissolveElement(el, content, { easeIn: 1.5, holdStart: true })
      return () => {
        el.style.removeProperty("visibility")
        el.style.removeProperty("opacity")
      }
    }

    const start = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const linear = Math.min(1, (now - start) / SMOKY_DISSOLVE_MS)
      const spread = smokyDissolveEaseOut(linear)
      const fade = smokyDissolveFade(linear)

      el.style.setProperty("--smoky-spread", spread.toFixed(4))
      el.style.setProperty("--smoky-fade", fade.toFixed(4))

      if (linear < 1) {
        raf = requestAnimationFrame(tick)
      }
    }

    el.classList.add("smoky-dissolve-shell-active")
    el.style.setProperty("--smoky-spread", "0")
    el.style.setProperty("--smoky-fade", "0")
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      el.classList.remove("smoky-dissolve-shell-active")
      el.style.removeProperty("--smoky-spread")
      el.style.removeProperty("--smoky-fade")
      el.style.removeProperty("opacity")
    }
  }, [dissolving])

  return (
    <div
      ref={ref}
      className={cn(
        "smoky-dissolve-shell overflow-visible",
        variant === "toast" && "smoky-dissolve-shell--toast",
        variant === "collection" && "smoky-dissolve-shell--collection",
        className,
      )}
      style={
        {
          ...style,
          "--smoky-dissolve-mask": SMOKY_DISSOLVE_MASK_IMAGE,
          "--smoky-dissolve-ms": `${SMOKY_DISSOLVE_MS}ms`,
        } as CSSProperties
      }
    >
      {variant === "collection" || variant === "toast" ? (
        <div className="smoky-dissolve-content">{children}</div>
      ) : (
        children
      )}
    </div>
  )
}
