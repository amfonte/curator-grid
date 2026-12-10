"use client"

import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import type { Item } from "@/lib/types"
import { cn } from "@/lib/utils"
import {
  collapseGridItem,
  expandGridItem,
  flyImageIn,
  flyImageOut,
  gridFocusTuning,
  releaseGridFocus,
} from "@/lib/animation/grid-focus"

/** Room around the image: the title above, the bottom, and the sides. */
const STAGE_TOP_PX = 104
const STAGE_BOTTOM_PX = 104
const STAGE_SIDE_PX = 48
/**
 * Safari draws the page under its translucent toolbar (the app's viewport-fit is "cover") and
 * reports the toolbar's height here; other browsers give 0. Added to everything measured from
 * the top, so the title sits the same distance below the toolbar in every browser.
 */
const TOP_INSET = "env(safe-area-inset-top, 0px)"
const TITLE_TOP_PX = 40
/** The widest an expanded image gets, as a share of the window's width. */
const MAX_WIDTH = "85vw"

interface ImageExpandProps {
  item: Item
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The tile's image: the expanded image flies out of it and back. */
  sourceRef: RefObject<HTMLImageElement | null>
  /** Native size, when known. The expanded image never grows past it; taller than the window scrolls. */
  width: number | null
  height: number | null
}

/**
 * Full-screen view of an image tile. The page stays visible behind it: the grid pushes away and
 * fades (lib/animation/grid-focus), and the image flies from its tile to the centre.
 */
export function ImageExpand({ item, open, onOpenChange, sourceRef, width, height }: ImageExpandProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => next && onOpenChange(true)}>
      <DialogPrimitive.Portal>
        {/* Transparent (the page shows behind), but it carries Radix's scroll lock: without it
            the page behind scrolls and brings in tiles that weren't faded. */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-50" />
        {open && (
          <ExpandStage
            item={item}
            sourceRef={sourceRef}
            width={width}
            height={height}
            onClosed={() => onOpenChange(false)}
          />
        )}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/**
 * Room under the image. A tall image that runs past the window gets the full margin to scroll
 * to; one that fits below the title gets at most what's left, so the view doesn't scroll.
 * Not left to CSS: the margin depends on the image's height in this window.
 */
function fitBottom(view: HTMLElement, stage: HTMLElement, img: HTMLElement): void {
  const top = parseFloat(getComputedStyle(stage).paddingTop) || 0
  const free = view.clientHeight - top - img.offsetHeight
  stage.style.paddingBottom = `${free < 0 ? STAGE_BOTTOM_PX : Math.min(STAGE_BOTTOM_PX, free)}px`
}

function ExpandStage({
  item,
  sourceRef,
  width,
  height,
  onClosed,
}: Omit<ImageExpandProps, "open" | "onOpenChange"> & { onClosed: () => void }) {
  const imgRef = useRef<HTMLImageElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const detailsRef = useRef<HTMLDivElement>(null)
  const closingRef = useRef(false)
  const [closing, setClosing] = useState(false)

  useLayoutEffect(() => {
    const img = imgRef.current
    const source = sourceRef.current
    const t = gridFocusTuning()
    const fit = () => {
      if (viewRef.current && stageRef.current && imgRef.current) fitBottom(viewRef.current, stageRef.current, imgRef.current)
    }
    fit() // before the flight measures where the image lands
    window.addEventListener("resize", fit)
    if (img && source) {
      expandGridItem(source)
      flyImageIn(img, source)
    }
    detailsRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: t.detailsFadeMs,
      delay: t.detailsDelayMs,
      easing: "ease-out",
      fill: "backwards",
    })
    return () => {
      window.removeEventListener("resize", fit)
      // Unmounted without closing (leaving the page): put the grid back at once.
      releaseGridFocus()
    }
  }, [sourceRef])

  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
    detailsRef.current?.animate([{ opacity: 0 }], { duration: 120, easing: "ease-out", fill: "forwards" })
    const img = imgRef.current
    const source = sourceRef.current
    void Promise.all([collapseGridItem(), img && source ? flyImageOut(img, source) : undefined]).then(onClosed)
  }, [onClosed, sourceRef])

  const hasSize = width != null && height != null && width > 0 && height > 0
  // Up to MAX_WIDTH of the window, never past native size; one that runs past the window scrolls.
  // Sized in CSS so it doesn't wait for the image to load.
  const imageStyle = hasSize
    ? { aspectRatio: `${width} / ${height}`, width: `min(${width}px, 100%, ${MAX_WIDTH})` }
    : { maxWidth: `min(100%, ${MAX_WIDTH})` }

  return (
    <DialogPrimitive.Content
      ref={viewRef}
      aria-describedby={undefined}
      // The view itself scrolls (a tall image), so the image flies within the window, unclipped.
      className={cn(
        "fixed inset-0 z-50 overflow-x-hidden overflow-y-auto overscroll-contain outline-none",
        closing && "pointer-events-none",
      )}
      onEscapeKeyDown={(event) => {
        event.preventDefault()
        close()
      }}
      onPointerDownOutside={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.target !== imgRef.current) close()
      }}
    >
      <div
        ref={stageRef}
        // paddingBottom is set by fitBottom.
        className="relative flex min-h-full items-center justify-center"
        style={{ paddingTop: `calc(${STAGE_TOP_PX}px + ${TOP_INSET})`, paddingInline: STAGE_SIDE_PX }}
      >
        <div
          ref={detailsRef}
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-0.5 px-12 text-center"
          style={{ paddingTop: `calc(${TITLE_TOP_PX}px + ${TOP_INSET})` }}
        >
          <DialogPrimitive.Title className="max-w-full truncate text-sm font-medium text-foreground">
            {item.title || "Untitled"}
          </DialogPrimitive.Title>
          <p className="text-xs text-muted-foreground">
            {hasSize ? `Image · ${width} × ${height}` : "Image"}
          </p>
        </div>

        <img
          ref={imgRef}
          src={item.file_url || ""}
          alt={item.title || "Uploaded image"}
          className="block h-auto shrink-0"
          style={imageStyle}
          decoding="async"
          onLoad={() => {
            // Without a known size the image has no height until it loads.
            if (!hasSize && viewRef.current && stageRef.current && imgRef.current)
              fitBottom(viewRef.current, stageRef.current, imgRef.current)
          }}
        />
      </div>
    </DialogPrimitive.Content>
  )
}
