import { AnimatePresence } from "motion/react"
import { useLayoutEffect, useRef, type ReactNode } from "react"
import type { PanelTab } from "../lib/messaging"
import { BlurFadePane } from "./BlurFadePane"
import { PANEL_ENTER_SLIDE_PX } from "./panel-transitions"

type PanelTabCrossfadeProps = {
  activeTab: PanelTab
  isSuccess?: boolean
  urlContent: ReactNode
  imageContent: ReactNode
}

export function PanelTabCrossfade({
  activeTab,
  isSuccess = false,
  urlContent,
  imageContent,
}: PanelTabCrossfadeProps) {
  const paneKey = `${activeTab}-${isSuccess ? "success" : "form"}`
  const prevTabRef = useRef(activeTab)
  const paneKeyRef = useRef(paneKey)
  const slideRef = useRef({ enterX: 0, exitX: 0 })

  if (paneKeyRef.current !== paneKey) {
    paneKeyRef.current = paneKey
    if (prevTabRef.current === activeTab) {
      slideRef.current = { enterX: 0, exitX: 0 }
    } else if (activeTab === "image") {
      // URL → Image: enter from the right, exit to the left.
      slideRef.current = { enterX: PANEL_ENTER_SLIDE_PX, exitX: -PANEL_ENTER_SLIDE_PX }
    } else {
      // Image → URL: enter from the left, exit to the right.
      slideRef.current = { enterX: -PANEL_ENTER_SLIDE_PX, exitX: PANEL_ENTER_SLIDE_PX }
    }
  }

  useLayoutEffect(() => {
    prevTabRef.current = activeTab
  }, [activeTab])

  const { enterX, exitX } = slideRef.current

  return (
    <div className="relative w-full">
      <AnimatePresence initial={false} custom={{ enterX, exitX }}>
        <BlurFadePane key={paneKey} enterX={enterX} exitX={exitX} slideRef={slideRef}>
          {activeTab === "url" ? urlContent : imageContent}
        </BlurFadePane>
      </AnimatePresence>
    </div>
  )
}
