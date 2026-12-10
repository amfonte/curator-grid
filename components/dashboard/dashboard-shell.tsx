"use client"

import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import type { Item, Board } from "@/lib/types"
import { motion } from "motion/react"
import { useEmptyCanvasDocsDials } from "@/lib/dialkit/use-empty-canvas-docs-dials"
import { useGridItemDissolveDials } from "@/lib/dialkit/use-grid-item-dissolve-dials"
import { useGridFocusDials } from "@/lib/dialkit/use-grid-focus-dials"
import { TopNav } from "@/components/dashboard/top-nav"
import { MasonryGrid } from "@/components/dashboard/masonry-grid"
import { AddItemDialog } from "@/components/dashboard/add-item-dialog"
import { EditItemDialog } from "@/components/dashboard/edit-item-dialog"
import { EmptyCanvasBorder } from "@/components/dashboard/empty-canvas-border"
import { CustomizeCollectionDialog } from "@/components/dashboard/customize-collection-dialog"
import { CustomizeCollectionIcon } from "@/components/icons/customize-collection-icon"
import { BulkBar } from "@/components/dashboard/bulk-bar"
import { ExtensionPromoToast } from "@/components/dashboard/extension-promo-toast"
import { SizeSlider } from "@/components/dashboard/size-slider"
import {
  DASHBOARD_FLOATING_CONTROLS_BOTTOM_TRANSITION,
  dashboardFloatingControlsBottomPx,
} from "@/lib/dashboard/floating-controls"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import Link from "next/link"
import { ArrowLeftFromLine, Plus, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { dissolveGridItems } from "@/lib/animation/grid-item-dissolve"
import { GRID_FOCUS_ROOT_ATTR } from "@/lib/animation/grid-focus"
import {
  DEFAULT_FOLDER_APPEARANCE,
  parseFolderAppearance,
  sanitizeDrawing,
  type FolderAppearance,
} from "@/lib/folder-customization"

type DropzoneErrorType = "incorrect-file-type" | "too-much-inspiration"

const DEFAULT_COLLECTION_GRID_COLUMNS = 6
const MIN_COLLECTION_GRID_COLUMNS = 1
const MAX_COLLECTION_GRID_COLUMNS = 6

function clampCollectionGridColumns(n: number) {
  return Math.min(
    MAX_COLLECTION_GRID_COLUMNS,
    Math.max(MIN_COLLECTION_GRID_COLUMNS, Math.round(n)),
  )
}

function collectionGridColumnsStorageKey(boardId: string) {
  return `curator.collection.gridColumns:${boardId}`
}

function readStoredGridColumns(boardId: string): number | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(collectionGridColumnsStorageKey(boardId))
    if (raw == null) return null
    const parsed = parseInt(raw, 10)
    if (!Number.isFinite(parsed)) return null
    return clampCollectionGridColumns(parsed)
  } catch {
    return null
  }
}

interface DashboardShellProps {
  user: User
  initialBoards: Board[]
  initialItems: (Item & { item_boards: { board_id: string }[] })[]
  /** When set, shell is in collection view: show grid for this board, Add button, Back to dashboard */
  boardId: string | null
  /** Initial name for the active collection (board), used for the editable header title. */
  boardName?: string | null
  /** Persisted grid column count from the server when the column exists; omit if the API has no `grid_columns` yet. */
  initialGridColumns?: number
}

export function DashboardShell({
  user,
  initialBoards,
  initialItems,
  boardId,
  boardName,
  initialGridColumns,
}: DashboardShellProps) {
  const router = useRouter()
  const supabase = createClient()

  const [boards, setBoards] = useState<Board[]>(initialBoards)
  const [items, setItems] = useState(initialItems)
  const [columns, setColumns] = useState(() => {
    if (typeof initialGridColumns === "number") {
      return clampCollectionGridColumns(initialGridColumns)
    }
    if (!boardId) return DEFAULT_COLLECTION_GRID_COLUMNS
    return clampCollectionGridColumns(
      readStoredGridColumns(boardId) ?? DEFAULT_COLLECTION_GRID_COLUMNS,
    )
  })
  const [search, setSearch] = useState("")
  const [filterType, setFilterType] = useState<string | null>(null)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<typeof items[0] | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkBarExiting, setBulkBarExiting] = useState(false)
  const [exitingSelectedCount, setExitingSelectedCount] = useState(0)
  const prevSelectedCountRef = useRef(0)
  const [mounted, setMounted] = useState(false)
  const [collectionName, setCollectionName] = useState(boardName ?? "")
  const [emptyCanvasDragActive, setEmptyCanvasDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [initialFiles, setInitialFiles] = useState<File[] | null>(null)
  const [dropzoneError, setDropzoneError] = useState<DropzoneErrorType | null>(null)
  const [dropzoneErrorJiggleNonce, setDropzoneErrorJiggleNonce] = useState(0)
  const [docIconHovered, setDocIconHovered] = useState(false)
  const [isSmOnlyViewport, setIsSmOnlyViewport] = useState(false)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [collectionAppearance, setCollectionAppearance] = useState<FolderAppearance>(
    DEFAULT_FOLDER_APPEARANCE,
  )

  const emptyDropzoneRegionRef = useRef<HTMLDivElement | null>(null)
  const emptyDropzoneRef = useRef<HTMLDivElement | null>(null)
  const [clampEmptyDropzoneTop, setClampEmptyDropzoneTop] = useState(false)
  /** When the column slider changes layout, preserve window scroll (avoids focus/scroll-into-view jumps from fixed controls). */
  const columnsInteractionScrollYRef = useRef<number | null>(null)

  const filterBoard = boardId

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!boardId) return
    if (typeof initialGridColumns === "number") {
      setColumns(clampCollectionGridColumns(initialGridColumns))
      return
    }
    setColumns(
      clampCollectionGridColumns(
        readStoredGridColumns(boardId) ?? DEFAULT_COLLECTION_GRID_COLUMNS,
      ),
    )
  }, [boardId, initialGridColumns])

  const handleColumnsChange = useCallback(
    (value: number) => {
      const next = clampCollectionGridColumns(value)
      columnsInteractionScrollYRef.current = window.scrollY
      setColumns(next)
      if (!boardId) return
      void (async () => {
        const { error } = await supabase
          .from("boards")
          .update({ grid_columns: next })
          .eq("id", boardId)
        if (error) {
          const parts = [error.message, error.code, error.details, error.hint].filter(Boolean)
          console.error("Failed to save grid size:", parts.length ? parts.join(" | ") : error)
          try {
            localStorage.setItem(collectionGridColumnsStorageKey(boardId), String(next))
          } catch {
            /* ignore */
          }
          return
        }
        try {
          localStorage.removeItem(collectionGridColumnsStorageKey(boardId))
        } catch {
          /* ignore */
        }
        setBoards((prev) =>
          prev.map((board) => (board.id === boardId ? { ...board, grid_columns: next } : board)),
        )
      })()
    },
    [boardId, supabase],
  )

  useLayoutEffect(() => {
    const y = columnsInteractionScrollYRef.current
    if (y === null) return
    columnsInteractionScrollYRef.current = null
    window.scrollTo({ top: y, left: 0, behavior: "instant" })
  }, [columns])

  useEffect(() => {
    if (!bulkBarExiting) return
    const t = setTimeout(() => {
      setBulkBarExiting(false)
      setExitingSelectedCount(0)
    }, 350)
    return () => clearTimeout(t)
  }, [bulkBarExiting])

  /* When selection goes from having items to empty (uncheck all or Cancel), run slide-down exit */
  useEffect(() => {
    if (selectedIds.size > 0) {
      prevSelectedCountRef.current = selectedIds.size
      return
    }
    if (prevSelectedCountRef.current > 0) {
      setExitingSelectedCount(prevSelectedCountRef.current)
      setBulkBarExiting(true)
      prevSelectedCountRef.current = 0
    }
  }, [selectedIds.size])

  useEffect(() => {
    setCollectionName(boardName ?? "")
  }, [boardName])

  useEffect(() => {
    if (!boardId) return
    const board = boards.find((candidate) => candidate.id === boardId)
    if (!board) return
    setCollectionAppearance(
      parseFolderAppearance({
        folder_theme: board.folder_theme,
        folder_custom_color: board.folder_custom_color,
        folder_drawing: board.folder_drawing,
      }),
    )
  }, [boardId, boards])

  useEffect(() => {
    const update = () => {
      const width = window.innerWidth
      // Apply compact behavior to any viewport <= 767px.
      setIsSmOnlyViewport(width <= 767)
    }
    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  const filteredItems = items.filter((item) => {
    if (search) {
      const q = search.toLowerCase()
      const matchesTitle = item.title?.toLowerCase().includes(q)
      const matchesNotes = item.notes?.toLowerCase().includes(q)
      const matchesDomain = item.domain?.toLowerCase().includes(q)
      const matchesUrl = item.original_url?.toLowerCase().includes(q)
      if (!matchesTitle && !matchesNotes && !matchesDomain && !matchesUrl) return false
    }
    if (filterBoard) {
      if (!item.item_boards?.some((ib) => ib.board_id === filterBoard)) return false
    }
    if (filterType && item.type !== filterType) return false
    return true
  })

  useEffect(() => {
    // If the collection is no longer empty, clear any stale error state.
    if (filteredItems.length > 0) setDropzoneError(null)
  }, [filteredItems.length])

  const setDropzoneErrorWithJiggle = useCallback((err: DropzoneErrorType) => {
    setDropzoneError(err)
    setDropzoneErrorJiggleNonce((n) => n + 1)
  }, [])
  const docsDial = useEmptyCanvasDocsDials()
  useGridItemDissolveDials()
  useGridFocusDials()

  const docsAreSpread = emptyCanvasDragActive || docIconHovered
  const docsTransition = docsDial.usePhysics
    ? {
        type: "spring" as const,
        stiffness: (docsDial.physics as { stiffness?: number }).stiffness ?? 820,
        damping: (docsDial.physics as { damping?: number }).damping ?? 23,
        mass: (docsDial.physics as { mass?: number }).mass ?? 0.8,
      }
    : {
        type: "tween" as const,
        duration:
          docsAreSpread && docsDial.enter.type === "easing"
            ? docsDial.enter.duration
            : !docsAreSpread && docsDial.leave.type === "easing"
              ? docsDial.leave.duration
              : 0.2,
        ease:
          docsAreSpread && docsDial.enter.type === "easing"
            ? docsDial.enter.ease
            : !docsAreSpread && docsDial.leave.type === "easing"
              ? docsDial.leave.ease
              : [0.2, 0.8, 0.4, 1],
      }

  const hasItemsInCurrentBoard =
    !!filterBoard && items.some((item) => item.item_boards?.some((ib) => ib.board_id === filterBoard))

  const collectionItemCount = useMemo(() => {
    if (!boardId) return 0
    return items.filter((item) => item.item_boards?.some((ib) => ib.board_id === boardId)).length
  }, [boardId, items])
  const effectiveColumns = isSmOnlyViewport ? 1 : columns
  // Avoid potential TDZ issues during hot reload/compilation by ensuring
  // the variable exists with a safe initial value.
  let isEmptyBoard = false
  isEmptyBoard = !!filterBoard && !hasItemsInCurrentBoard

  useLayoutEffect(() => {
    // Only relevant for the collection-view empty dropzone layout.
    if (!boardId || !isEmptyBoard) return
    const regionEl = emptyDropzoneRegionRef.current
    const dzEl = emptyDropzoneRef.current
    if (!regionEl || !dzEl) return

    const update = () => {
      const dzH = dzEl.offsetHeight
      // Band height is 90% of the *flex slot* (parent), not the region box — when
      // clamped, region is content-sized and would make innerBandH tiny and trap us
      // in clamp forever. Compare band vs panel: if the band would be ≤ the panel,
      // skip the inset band + inner scroll and let the document scroll instead.
      const slotEl = regionEl.parentElement
      const slotH = slotEl?.clientHeight ?? regionEl.clientHeight
      const innerBandH = slotH * 0.9
      const bandH = Math.round(innerBandH)
      const panelH = Math.round(dzH)
      setClampEmptyDropzoneTop(bandH <= panelH)
    }

    update()
    window.addEventListener("resize", update)
    const parent = regionEl.parentElement
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            update()
          })
        : null
    ro?.observe(regionEl)
    if (parent) ro?.observe(parent)
    return () => {
      window.removeEventListener("resize", update)
      ro?.disconnect()
    }
  }, [boardId, isEmptyBoard, dropzoneErrorJiggleNonce])

  const refreshItems = useCallback(async () => {
    const { data } = await supabase
      .from("items")
      .select("*, item_boards(board_id)")
      .order("created_at", { ascending: false })
    if (data) setItems(data)
  }, [supabase])

  const refreshBoards = useCallback(async () => {
    const { data } = await supabase
      .from("boards")
      .select("*, item_boards(count)")
      .order("created_at", { ascending: true })
    if (data) {
      setBoards(
        data.map((b) => ({
          ...b,
          item_count: b.item_boards?.[0]?.count ?? 0,
        })),
      )
    }
  }, [supabase])

  // Items whose delete is already under way (a second click during the dissolve is ignored).
  const deletingIdsRef = useRef<Set<string>>(new Set())

  const deleteItems = useCallback(
    async (requestedIds: string[]) => {
      const itemIds = requestedIds.filter((id) => !deletingIdsRef.current.has(id))
      if (itemIds.length === 0) return
      itemIds.forEach((id) => deletingIdsRef.current.add(id))
      const ids = new Set(itemIds)
      const targets = items.filter((i) => ids.has(i.id))

      // Delete in the background while the tiles dissolve.
      const persisted = Promise.allSettled(
        targets.map(async (item) => {
          if (item.type === "image" && item.file_url) {
            const path = item.file_url.split("/storage/v1/object/public/images/")[1]
            if (path) {
              await supabase.storage.from("images").remove([path])
            }
          }
          const { error } = await supabase.from("items").delete().eq("id", item.id)
          if (error) throw error
        }),
      )

      // The grid closes the gap once the smoke clears. Selection is cleared only then, so the
      // tiles waiting their turn don't change (actions collapsing) mid-dissolve.
      await dissolveGridItems(itemIds)
      setItems((prev) => prev.filter((i) => !ids.has(i.id)))
      setSelectedIds((prev) => {
        if (!itemIds.some((id) => prev.has(id))) return prev
        const next = new Set(prev)
        itemIds.forEach((id) => next.delete(id))
        return next
      })
      itemIds.forEach((id) => deletingIdsRef.current.delete(id))

      const failures = (await persisted).filter((r) => r.status === "rejected")
      if (failures.length > 0) {
        console.error("Failed to delete items:", failures)
        await refreshItems()
      }
    },
    [items, supabase, refreshItems],
  )

  const handleDeleteItem = useCallback((itemId: string) => deleteItems([itemId]), [deleteItems])

  const handleBulkDelete = useCallback(() => deleteItems(Array.from(selectedIds)), [selectedIds, deleteItems])

  const handleBulkMove = useCallback(
    async (targetBoardId: string) => {
      const ids = Array.from(selectedIds)

      for (const itemId of ids) {
        // Treat this as a true "move": clear existing board links for the item,
        // then assign it only to the target board.
        await supabase.from("item_boards").delete().eq("item_id", itemId)
        await supabase.from("item_boards").insert({ item_id: itemId, board_id: targetBoardId })
      }

      await refreshItems()
      setSelectedIds(new Set())
    },
    [selectedIds, supabase, refreshItems],
  )

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const handleDeleteCollection = useCallback(async () => {
    if (!boardId) return
    if (!confirm("Delete this collection? Items in it will be unassigned from this collection but not deleted.")) return
    const { error } = await supabase.from("boards").delete().eq("id", boardId)
    if (error) {
      console.error("Failed to delete collection:", error)
      return
    }
    router.push("/dashboard")
  }, [boardId, supabase, router])

  const handleRenameCollection = useCallback(
    async (nextName: string) => {
      const trimmed = nextName.trim() || "Untitled collection"
      setCollectionName(trimmed)
      if (!boardId) return

      const { error } = await supabase.from("boards").update({ name: trimmed }).eq("id", boardId)
      if (error) {
        console.error("Failed to rename collection:", error)
        return
      }

      setBoards((prev) =>
        prev.map((board) => (board.id === boardId ? { ...board, name: trimmed } : board)),
      )
    },
    [boardId, supabase],
  )

  const handleSaveCollectionAppearance = useCallback(
    async (next: FolderAppearance) => {
      if (!boardId) return
      const payload = {
        folder_theme: next.theme,
        folder_custom_color: next.theme === "custom" ? next.customColor : null,
        folder_drawing: sanitizeDrawing(next.drawing),
      }
      const { error } = await supabase.from("boards").update(payload).eq("id", boardId)
      if (error) {
        const parts = [error.message, error.code, error.details, error.hint].filter(Boolean)
        const detail = parts.length ? parts.join(" · ") : null
        console.error(
          "Failed to save collection customization:",
          detail ?? "(no message from API — check DB schema and RLS)",
        )
        throw new Error(
          detail ??
            "Could not save customization. Run scripts/004_board_folder_customization.sql on your Supabase project if you have not added the folder columns yet.",
        )
      }
      setCollectionAppearance({
        theme: payload.folder_theme,
        customColor: payload.folder_custom_color,
        drawing: payload.folder_drawing,
      })
      setBoards((prev) =>
        prev.map((board) =>
          board.id === boardId
            ? {
                ...board,
                folder_theme: payload.folder_theme,
                folder_custom_color: payload.folder_custom_color,
                folder_drawing: payload.folder_drawing,
              }
            : board,
        ),
      )
    },
    [boardId, supabase],
  )

  const renderDocumentsIcon = (frontSrc: string, backSrc: string) => (
    <div className="empty-canvas-documents-icon mb-4" aria-hidden="true">
      <motion.img
        src={frontSrc}
        alt=""
        className="empty-canvas-doc empty-canvas-doc-front"
        draggable={false}
        animate={{
          x: docsAreSpread ? docsDial.frontDoc.hoverX : 0,
          y: docsAreSpread ? docsDial.frontDoc.hoverY : 0,
          rotate: docsAreSpread ? docsDial.frontDoc.hoverRotate : 0,
        }}
        transition={docsTransition as never}
      />
      <motion.img
        src={backSrc}
        alt=""
        className="empty-canvas-doc empty-canvas-doc-back"
        draggable={false}
        animate={{
          x: docsAreSpread ? docsDial.backDoc.hoverX : 0,
          y: docsAreSpread ? docsDial.backDoc.hoverY : 0,
          rotate: docsAreSpread ? docsDial.backDoc.hoverRotate : 0,
        }}
        transition={docsTransition as never}
      />
    </div>
  )

  return (
    <div className="flex min-h-dvh flex-col bg-background" {...{ [GRID_FOCUS_ROOT_ATTR]: "" }}>
      {mounted ? (
        <TopNav
          search={search}
          onSearchChange={setSearch}
          columns={columns}
          onColumnsChange={handleColumnsChange}
          onAddClick={() => setAddDialogOpen(true)}
          filterType={filterType}
          onFilterTypeChange={setFilterType}
          user={user}
          isCollectionView={true}
        />
      ) : (
        <header
          className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background px-4"
          aria-hidden
        >
          <h1 className="text-sm font-semibold text-foreground">Curated</h1>
          <div className="relative ml-2 flex-1 max-w-sm h-8 rounded-md border border-input bg-background" />
          <div className="h-8 w-[110px] shrink-0 rounded-md border border-input" />
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-24 h-6 rounded-md bg-muted" />
            <span className="w-4 text-center text-sm text-muted-foreground">6</span>
          </div>
          <div className="h-8 w-8 shrink-0" />
          <div className="h-8 w-8 shrink-0" />
          <div className="h-8 shrink-0 w-[60px] rounded-md bg-muted" />
          <div className="h-8 w-8 shrink-0 rounded-md border border-input" />
        </header>
      )}

      <main className="flex min-h-0 flex-1 flex-col p-4 pt-[128px] [overflow-anchor:none]">
          {boardId && (
            <div className="mb-8">
              <div className="flex items-center justify-between md:hidden">
                <Button variant="secondary" size="icon" className="cta-icon" asChild>
                  <Link href="/dashboard" aria-label="Back to dashboard">
                    <ArrowLeftFromLine className="h-6 w-6" />
                  </Link>
                </Button>
                <Button variant="secondary" size="lg" onClick={handleDeleteCollection}>
                  Delete collection
                </Button>
              </div>

              <div className="mt-4 flex items-center justify-between md:mt-0">
                <div className="flex items-center gap-6">
                  <Button variant="secondary" size="icon" className="cta-icon hidden md:inline-flex" asChild>
                    <Link href="/dashboard" aria-label="Back to dashboard">
                      <ArrowLeftFromLine className="h-6 w-6" />
                    </Link>
                  </Button>
                  <h1
                    className="headline-primary editable-headline"
                    style={{
                      color: "var(--Text-Headlines, #333)",
                      fontFamily: 'var(--font-family-All, "Host Grotesk")',
                      fontSize: "var(--font-size-Large, 32px)",
                      fontStyle: "normal",
                      fontWeight: 800,
                      lineHeight: "var(--font-line-height-Large, 44px)",
                    }}
                    contentEditable
                    suppressContentEditableWarning
                    spellCheck={false}
                    onBlur={(event) => {
                      const next = event.currentTarget.textContent ?? ""
                      handleRenameCollection(next)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault()
                        event.currentTarget.blur()
                      }
                    }}
                  >
                    {collectionName || "Untitled collection"}
                  </h1>
                </div>

                <div className="hidden items-center gap-6 md:flex">
                  <Button
                    variant="secondary"
                    size="icon"
                    className="cta-icon max-[767px]:hidden"
                    onClick={() => setCustomizeOpen(true)}
                    aria-label="Customize collection"
                  >
                    <CustomizeCollectionIcon className="h-6 w-6" />
                  </Button>
                  <Button variant="secondary" size="lg" onClick={handleDeleteCollection}>
                    Delete collection
                  </Button>
                </div>
              </div>
            </div>
          )}
          {filteredItems.length === 0 ? (
            <div
              className={cn(
                search.trim() ? "flex min-h-[200px] items-center justify-center" : "flex min-h-0 flex-1",
                boardId && isEmptyBoard ? "flex-col" : !search.trim() && "items-center justify-center -translate-y-14",
              )}
            >
              {boardId && isEmptyBoard ? (
                <div
                  ref={emptyDropzoneRegionRef}
                  className={cn(
                    "relative flex w-full flex-col",
                    clampEmptyDropzoneTop ? "flex-none" : "min-h-0 flex-1",
                  )}
                >
                  <div
                    className={cn(
                      "flex w-full flex-col items-center justify-start",
                      clampEmptyDropzoneTop
                        ? "relative"
                        : "absolute inset-x-0 top-[5%] bottom-[5%]",
                    )}
                  >
                    <div
                      ref={emptyDropzoneRef}
                      key={dropzoneErrorJiggleNonce}
                      className={cn(
                        // shrink-0: band uses flex-col; without this, a short viewport shrinks
                        // the panel below globals.css fixed heights (400/520px) instead of scrolling.
                        "empty-canvas-dropzone flex w-full shrink-0 items-center justify-center px-8 py-12 transition-colors",
                        dropzoneError && "dnd-dropzone-error-jiggle",
                        emptyCanvasDragActive && "empty-canvas-dropzone-active",
                      )}
                      onDragOver={(e) => {
                        e.preventDefault()
                        setEmptyCanvasDragActive(true)
                      }}
                      onDragEnter={(e) => {
                        e.preventDefault()
                        setEmptyCanvasDragActive(true)
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault()
                        setEmptyCanvasDragActive(false)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        setEmptyCanvasDragActive(false)
                        const files = Array.from(e.dataTransfer.files ?? [])
                        if (!files.length) return
                        const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"])
                        const valid = files.filter((f) => allowedTypes.has(f.type))
                        if (valid.length === 0) {
                          console.warn(
                            "No supported files dropped; only JPG, PNG, and WebP are supported right now.",
                          )
                          setDropzoneErrorWithJiggle("incorrect-file-type")
                          return
                        }

                        setDropzoneError(null)
                        setInitialFiles(valid)
                        setAddDialogOpen(true)
                      }}
                    >
                      <EmptyCanvasBorder
                        viewBoxWidth={400}
                        viewBoxHeight={400}
                        className="block sm:hidden"
                      />

                      <EmptyCanvasBorder
                        viewBoxWidth={690}
                        viewBoxHeight={520}
                        className="hidden sm:block"
                      />

                      <button
                        type="button"
                        className="pointer-events-auto flex max-w-lg flex-1 flex-col items-center gap-3 text-center"
                        onClick={() => fileInputRef.current?.click()}
                        onMouseEnter={() => setDocIconHovered(true)}
                        onMouseLeave={() => setDocIconHovered(false)}
                        onFocus={() => setDocIconHovered(true)}
                        onBlur={() => setDocIconHovered(false)}
                      >
                        {dropzoneError ? (
                          <>
                            {/* Render error docs with the same front/back layers so hover spread works. */}
                            {renderDocumentsIcon("/figma-assets/dnd-doc-error.svg", "/figma-assets/dnd-doc-error.svg")}
                            <p
                              className="text-center"
                              style={{
                                color: "var(--Text-BodyPrimary, #333)",
                                fontFamily: 'var(--font-family-All, "Host Grotesk")',
                                fontSize: "var(--font-size-Medium, 24px)",
                                fontStyle: "normal",
                                fontWeight: 500,
                                lineHeight: "var(--font-line-height-Medium, 28px)",
                              }}
                            >
                              {dropzoneError === "too-much-inspiration"
                                ? "Too much inspiration"
                                : "Incorrect file type"}
                            </p>
                            <p
                              className="text-center"
                              style={{
                                color: "var(--Text-BodySecondary, #6F6F6F)",
                                fontFamily: 'var(--font-family-All, "Host Grotesk")',
                                fontSize: "var(--font-size-Base, 16px)",
                                fontStyle: "normal",
                                fontWeight: 400,
                                lineHeight: "var(--font-line-height-Base, 24px)",
                              }}
                            >
                              {dropzoneError === "too-much-inspiration"
                                ? "There was an error uploading your items. Please try again."
                                : "Only PNG, JPG, or WebP formats are supported at this time."}
                            </p>
                          </>
                        ) : (
                          <>
                            {renderDocumentsIcon("/figma-assets/dnd-doc-1.svg", "/figma-assets/dnd-doc-2.svg")}
                            <p
                              className="text-center"
                              style={{
                                color: "var(--Text-BodyPrimary, #333)",
                                fontFamily: 'var(--font-family-All, "Host Grotesk")',
                                fontSize: "var(--font-size-Medium, 24px)",
                                fontStyle: "normal",
                                fontWeight: 500,
                                lineHeight: "var(--font-line-height-Medium, 28px)",
                              }}
                            >
                              <span className="max-[767px]:hidden">Drag and drop or upload files</span>
                              <span className="hidden max-[767px]:inline">Upload files</span>
                            </p>
                            <p
                              className="text-center"
                              style={{
                                color: "var(--Text-BodySecondary, #6F6F6F)",
                                fontFamily: 'var(--font-family-All, "Host Grotesk")',
                                fontSize: "var(--font-size-Base, 16px)",
                                fontStyle: "normal",
                                fontWeight: 400,
                                lineHeight: "var(--font-line-height-Base, 24px)",
                              }}
                            >
                              PNG, JPG, and WebP formats
                            </p>
                          </>
                        )}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const files = Array.from(e.target.files ?? [])
                          if (!files.length) return
                          const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"])
                          const valid = files.filter((f) => allowedTypes.has(f.type))
                          if (valid.length === 0) {
                            console.warn(
                              "No supported files selected; only JPG, PNG, and WebP are supported right now.",
                            )
                            setDropzoneErrorWithJiggle("incorrect-file-type")
                            return
                          }

                          setDropzoneError(null)
                          setInitialFiles(valid)
                          setAddDialogOpen(true)
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center space-y-4">
                  <p
                    className={cn(
                      search.trim() ? "headline-primary text-center" : "text-sm text-muted-foreground",
                    )}
                  >
                    {items.length === 0
                      ? "No items yet. Add your first inspiration."
                      : search.trim()
                        ? "No items match your search term."
                        : "No items match your filters."}
                  </p>
                  {boardId && !search.trim() && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive border-destructive/50 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/50"
                      onClick={handleDeleteCollection}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Delete collection
                    </Button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <MasonryGrid
              items={filteredItems}
              columns={effectiveColumns}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
            onEditItem={(item) => {
              setEditingItem(item)
              setEditDialogOpen(true)
            }}
              onDeleteItem={handleDeleteItem}
            />
          )}
        </main>

      {(selectedIds.size > 0 || bulkBarExiting) && (
        <div
          className={`fixed inset-x-0 bottom-0 z-30 ${bulkBarExiting ? "animate-bulk-bar-out pointer-events-none" : "animate-bulk-bar-in"}`}
        >
          <BulkBar
            selectedCount={selectedIds.size > 0 ? selectedIds.size : exitingSelectedCount}
            boards={boards}
            onBulkMove={handleBulkMove}
            onBulkDelete={handleBulkDelete}
            onCancel={() => setSelectedIds(new Set())}
            currentBoardId={filterBoard}
          />
        </div>
      )}

      <ExtensionPromoToast
        bottom={dashboardFloatingControlsBottomPx(
          selectedIds.size > 0,
          bulkBarExiting,
        )}
      />

      {boardId && (
        <div
          className="pointer-events-none fixed inset-x-0 z-20 flex justify-center"
          style={{
            bottom:
              selectedIds.size > 0 && !bulkBarExiting
                ? isSmOnlyViewport
                  ? 144
                  : 108
                : 32,
            transition: DASHBOARD_FLOATING_CONTROLS_BOTTOM_TRANSITION,
          }}
        >
          <div
            className="pointer-events-auto flex items-center gap-6"
            data-dashboard-floating-controls
          >
            <SizeSlider
              value={columns}
              onValueChange={handleColumnsChange}
              min={MIN_COLLECTION_GRID_COLUMNS}
              max={MAX_COLLECTION_GRID_COLUMNS}
              aria-label="Columns per row"
              className="max-[767px]:hidden"
            />
            <Button
              size="icon"
              className="cta-icon"
              onClick={() => setAddDialogOpen(true)}
              aria-label="Add item"
            >
              <Plus className="h-6 w-6" />
            </Button>
          </div>
        </div>
      )}

      <AddItemDialog
        open={addDialogOpen}
        onOpenChange={(open) => {
          setAddDialogOpen(open)
          if (!open) {
            setInitialFiles(null)
          }
        }}
        boards={boards}
        defaultBoardId={filterBoard ?? undefined}
        onItemAdded={(newItem) => {
          if (newItem) {
            setItems((prev) => [newItem, ...prev])
          } else {
            // Fallback for flows that do not return the inserted item.
            refreshItems()
          }
          refreshBoards()
        }}
        initialFiles={initialFiles ?? undefined}
      />

      {editingItem && (
        <EditItemDialog
          open={editDialogOpen}
          onOpenChange={(open) => {
            setEditDialogOpen(open)
            if (!open) {
              // Allow close animation to finish before unmounting
              window.setTimeout(() => {
                setEditingItem(null)
              }, 220)
            }
          }}
          item={editingItem}
          boards={boards}
          onItemUpdated={() => {
            refreshItems()
            refreshBoards()
          }}
          onItemDeleted={(id) => {
            setEditDialogOpen(false)
            // Let the dialog finish closing so the tile dissolves in view.
            window.setTimeout(() => {
              setEditingItem(null)
              void handleDeleteItem(id)
            }, 220)
          }}
        />
      )}
      <CustomizeCollectionDialog
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        collectionName={collectionName || "Untitled collection"}
        itemCount={collectionItemCount}
        initialAppearance={collectionAppearance}
        onSave={handleSaveCollectionAppearance}
      />
    </div>
  )
}
