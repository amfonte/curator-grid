import { AnimatePresence } from "motion/react"
import { useEffect, useRef } from "react"
import { CtaTextButton } from "../components/CtaTextButton"
import { cn } from "../lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select"
import type { ExtensionBoard } from "../lib/messaging"
import { IMAGE_BORDER_RADIUS_PX } from "../lib/pick-border"
import type { SelectedImage } from "../lib/pick-mode"
import { BlurFadePane } from "./BlurFadePane"
import { EmptyCanvasBorder } from "./EmptyCanvasBorder"
import { FormField } from "./FormField"
import { SelectedImageStack } from "./SelectedImageStack"
import { TAB_CONTENT_HEIGHT_PX } from "./tab-layout"

type ImageTabShellProps = {
  selectedImages: SelectedImage[]
  boards: ExtensionBoard[]
  selectedBoard: string
  saving: boolean
  saveProgress: { current: number; total: number } | null
  saveError: string | null
  onBoardChange: (value: string) => void
  onRemoveImage: (url: string) => void
  onSave: () => void
}

export function ImageTabShell({
  selectedImages,
  boards,
  selectedBoard,
  saving,
  saveProgress,
  saveError,
  onBoardChange,
  onRemoveImage,
  onSave,
}: ImageTabShellProps) {
  const count = selectedImages.length
  const hasSelection = count > 0
  const selectableBoards = boards.filter((board) => board.name.toLowerCase() !== "unsorted")
  const canSave = hasSelection && Boolean(selectedBoard) && !saving

  const skipEnterRef = useRef(true)
  useEffect(() => {
    skipEnterRef.current = false
  }, [])
  const skipEnter = skipEnterRef.current

  const saveLabel =
    count === 1 ? "Add item" : `Add items • ${count} selected`

  const savingLabel =
    saveProgress && saveProgress.total > 1
      ? `Saving ${saveProgress.current} of ${saveProgress.total}`
      : "Saving…"

  return (
    <div className="relative w-full">
      <AnimatePresence initial={false}>
        {!hasSelection ? (
          <BlurFadePane
            key="empty-canvas"
            stack="back"
            skipEnter={skipEnter}
            innerClassName="relative flex flex-col items-center justify-center gap-4 rounded-lg bg-card px-8 text-center"
            innerStyle={{ height: TAB_CONTENT_HEIGHT_PX }}
          >
            <EmptyCanvasBorder borderRadius={IMAGE_BORDER_RADIUS_PX} />
            <div className="relative z-[1] flex flex-col items-center">
              <p className="balanced-text text-base font-normal leading-6 text-foreground">
                Select images and they will populate here.
              </p>
            </div>
          </BlurFadePane>
        ) : (
          <BlurFadePane key="image-populated" stack="front" skipEnter={skipEnter}>
            <SelectedImageStack images={selectedImages} onRemoveImage={onRemoveImage} />

            <div className="mt-5 flex w-full flex-col gap-5">
              <FormField label="Collection" className="gap-[8px]">
                <Select value={selectedBoard} onValueChange={onBoardChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableBoards.map((board) => (
                      <SelectItem key={board.id} value={board.id}>
                        {board.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              {saveError ? (
                <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{saveError}</div>
              ) : null}

              <CtaTextButton
                className={cn("w-full", saving && "cta-disabled-loading")}
                disabled={!canSave}
                onClick={onSave}
              >
                {saving ? savingLabel : saveLabel}
              </CtaTextButton>
            </div>
          </BlurFadePane>
        )}
      </AnimatePresence>
    </div>
  )
}
