import { AppShell } from "@astryxdesign/core/AppShell"
import { Banner } from "@astryxdesign/core/Banner"
import { Button } from "@astryxdesign/core/Button"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { Icon } from "@astryxdesign/core/Icon"
import { MobileNav } from "@astryxdesign/core/MobileNav"
import { Spinner } from "@astryxdesign/core/Spinner"
import { useResizable } from "@astryxdesign/core/Resizable"
import { useLingui } from "@lingui/react"
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react"

import type { ViewportMode } from "../../../shared/responsive/useViewportMode"
import type { AiSettingsController } from "../../ai/model/useAiSettingsController"
import type { PreferencesTab } from "../../preferences/components/PreferencesDialog"
import { toAstryxDensity } from "../../preferences/model/preferenceTypes"
import type { PreferencesController } from "../../preferences/model/usePreferencesController"
import type { ProfileController } from "../../profile/model/useProfileController"
import type { TranslationSettingsController } from "../../translation/model/useTranslationSettingsController"
import type { BackupController } from "../../backups/model/useBackupController"
import { ArticleReader } from "../components/ArticleReader"
import { EntryQueue } from "../components/EntryQueue"
import { MarkReadDialog } from "../components/MarkReadDialog"
import { MutationFeedback } from "../components/MutationFeedback"
import { SourceTree } from "../components/SourceTree"
import { SubscriptionEditDialog } from "../components/SubscriptionEditDialog"
import { SubscriptionManagementDialog } from "../components/SubscriptionManagementDialog"
import { useReaderHotkeys } from "../keyboard/useReaderHotkeys"
import { useReadingFontScale } from "../keyboard/useReadingFontScale"
import {
  isAuthoritativeSubscription,
  sourceKey,
  type ReaderSource,
} from "../model/types"
import { selectedSourceLabel } from "../model/sourcePresentation"
import { refreshPresentation } from "../refresh/refreshPresentation"
import type { ReaderController } from "../model/useReaderController"
import { pathForEntry, type ReaderRouteMatch } from "../routes/readerRoute"
import { ReaderWorkspacePanels } from "./ReaderWorkspacePanels"

const PreferencesDialog = lazy(() => import("../../preferences/components/PreferencesDialog")
  .catch(() => ({ PreferencesDialog: PreferencesUnavailable }))
  .then((module) => ({ default: module.PreferencesDialog })))

interface PreferencesLoadStateProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  hasError?: boolean
}

function PreferencesUnavailable(props: PreferencesLoadStateProps) {
  return <PreferencesLoadState {...props} hasError />
}

function PreferencesLoadState(props: PreferencesLoadStateProps) {
  const { i18n } = useLingui()
  return (
    <Dialog isOpen={props.isOpen} onOpenChange={props.onOpenChange} aria-label={i18n._("preferences.title")}>
      <div className="reader-settings-unavailable">
        <DialogHeader title={i18n._(props.hasError ? "preferences.loadError" : "preferences.title")} onOpenChange={props.onOpenChange} />
        {props.hasError ? <>
          <p>{i18n._("preferences.moduleUnavailable")}</p>
          <Button label={i18n._("common.reloadPage")} variant="secondary" onClick={() => window.location.reload()} />
        </> : <Spinner label={i18n._("app.loading")} />}
      </div>
    </Dialog>
  )
}

type MarkReadTarget =
  | { kind: "current"; label: string }
  | { kind: "feed"; feedId: string; label: string }

interface ReaderShellProps {
  controller: ReaderController
  preferencesController: PreferencesController
  profileController?: ProfileController
  aiSettingsController?: AiSettingsController
  translationController?: TranslationSettingsController
  backupController?: BackupController
  route: ReaderRouteMatch
  isSourceReady: boolean
  databaseCsrfToken?: string
  username: string
  email?: string | null
  viewportMode: ViewportMode
  onLogout: () => Promise<void>
  onUnauthenticated?: () => void
  sessionError?: string | null
  onSelectSource: (source: ReaderSource) => void
  onSelectEntry: (entryId: string) => void
  onOpenEntryFromHotkey: (entryId: string) => void
  onNextUnreadSource: () => Promise<void>
  onPreviousUnreadSource: () => Promise<void>
  cursorEntryId: string | null
  cursorFocusNonce: number
  onCursorChange: (entryId: string) => void
  onBack: () => void
}

export function ReaderShell(props: ReaderShellProps) {
  const { i18n } = useLingui()
  const [isNavOpen, setIsNavOpen] = useState(false)
  const [isImmersive, setIsImmersive] = useState(false)
  const [openImmersivePanel, setOpenImmersivePanel] = useState<"sources" | "queue" | null>(null)
  const [suppressedImmersivePanel, setSuppressedImmersivePanel] =
    useState<"sources" | "queue" | null>(null)
  const [keyboardTransition, setKeyboardTransition] = useState(false)
  const [isManagementOpen, setIsManagementOpen] = useState(false)
  const [isSubscriptionEditOpen, setIsSubscriptionEditOpen] = useState(false)
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false)
  const [preferencesInitialTab, setPreferencesInitialTab] =
    useState<PreferencesTab>("personal")
  const [markReadTarget, setMarkReadTarget] = useState<MarkReadTarget | null>(null)
  const mobileNavRef = useRef<HTMLDialogElement>(null)
  const changeNavOpen = (open: boolean) => {
    if (!open && document.documentElement.dataset.raindropInput === "keyboard") {
      mobileNavRef.current?.close()
    }
    setIsNavOpen(open)
  }
  const openImmersivePanelRef = useRef<"sources" | "queue" | null>(null)
  const lastPointerPosition = useRef<{ x: number; y: number } | null>(null)
  const suppressedAtPointerPosition = useRef<{ x: number; y: number } | null>(null)
  const managementButtonRef = useRef<HTMLButtonElement>(null)
  const subscriptionMenuRef = useRef<HTMLButtonElement>(null)
  const preferencesButtonRef = useRef<HTMLButtonElement>(null)
  const articlePanelRef = useRef<HTMLDivElement>(null)
  const preferencesOpenedFromArticle = useRef(false)
  const reopenSourcesAfterManagement = useRef(false)
  const reopenSourcesAfterPreferences = useRef(false)
  const reopenSourcesAfterMarkRead = useRef(false)
  const sources = useResizable({ defaultSize: 240, minSizePx: 200, maxSizePx: 340, autoSaveId: "reader-sources" })
  const queue = useResizable({ defaultSize: 380, minSizePx: 300, maxSizePx: 560, autoSaveId: "reader-queue" })
  const accountLabel = props.profileController?.profile.displayName || props.username
  const unreadCount = useMemo(
    () => props.controller.state.subscriptionOrder.reduce(
      (total, subscriptionId) =>
        total + (props.controller.state.subscriptionsById[subscriptionId]?.unreadCount ?? 0),
      0,
    ),
    [
      props.controller.state.subscriptionOrder,
      props.controller.state.subscriptionsById,
    ],
  )
  useEffect(() => {
    document.title = unreadCount > 0 ? `(${unreadCount}) Raindrop` : "Raindrop"
    return () => { document.title = "Raindrop" }
  }, [unreadCount])
  const queueEntryIds = props.isSourceReady
    ? props.controller.state.queueBySourceKey[sourceKey(props.controller.state.selectedSource)] ?? []
    : []
  const selectedSource = props.controller.state.selectedSource
  const { entriesById, detailsById } = props.controller.state
  const entryId = props.route.entryId
  const openEntry = entryId ? detailsById[entryId] ?? entriesById[entryId] : null
  const nextArticle = useMemo(() => {
    if (!openEntry) return
    const index = queueEntryIds.indexOf(openEntry.entryId)
    for (let position = index + 1; position < queueEntryIds.length; position++) {
      const row = entriesById[queueEntryIds[position]]
      if (!row) continue
      if (selectedSource.kind === "smart" && (
        (selectedSource.state === "UNREAD" && row.isRead) ||
        (selectedSource.state === "STARRED" && !row.isStarred)
      )) continue
      // Use the server cursor order if the open row has left a filtered queue.
      if (index >= 0 || row.sortAtUs < openEntry.sortAtUs ||
        (row.sortAtUs === openEntry.sortAtUs && row.entryId < openEntry.entryId)) return row
    }
  }, [entriesById, openEntry, queueEntryIds, selectedSource])
  const hasMore = Boolean(props.controller.state.nextCursorBySourceKey[sourceKey(selectedSource)])
  const continuedEntry = useRef<string | null>(null)
  const detailReady = props.controller.state.selectedEntryId === entryId && props.controller.state.paneStatus.detail === "ready"
  useEffect(() => {
    if (detailReady && continuedEntry.current === entryId) continuedEntry.current = null
  }, [detailReady, entryId])
  const openNextArticle = () => {
    if (!nextArticle) return
    continuedEntry.current = nextArticle.entryId
    props.onSelectEntry(nextArticle.entryId)
  }
  const selectedSubscription = useMemo(
    () => selectedSource.kind === "feed"
      ? props.controller.state.subscriptionOrder
          .map((id) => props.controller.state.subscriptionsById[id])
          .find(
            (subscription) => subscription.feedId === selectedSource.feedId,
          )
      : undefined,
    [
      props.controller.state.subscriptionOrder,
      props.controller.state.subscriptionsById,
      selectedSource,
    ],
  )
  const editableSubscription =
    props.controller.state.subscriptionsAuthoritative &&
    selectedSubscription &&
    isAuthoritativeSubscription(selectedSubscription)
      ? selectedSubscription
      : undefined
  const entryRoute = props.route.entryId ? pathForEntry(props.route.sourcePath, props.route.entryId) : null
  const aiConfig = props.aiSettingsController?.configEnvelope?.config
  const summaryEnabled = Boolean(aiConfig?.isEnabled && aiConfig.summary.enabled)
  const translationConfig = props.translationController?.config ?? null
  const sourceLabel = selectedSourceLabel(
    props.controller.state,
    (id) => i18n._(id),
  )
  const canToggleImmersive = props.viewportMode !== "compact" && Boolean(props.route.entryId)
  const shouldReopenMobileSources = props.viewportMode !== "wide" && !isImmersive
  const updateOpenImmersivePanel = (panel: "sources" | "queue" | null) => {
    openImmersivePanelRef.current = panel
    setOpenImmersivePanel(panel)
  }
  useEffect(() => {
    if (canToggleImmersive) return
    setIsImmersive(false)
    updateOpenImmersivePanel(null)
    setSuppressedImmersivePanel(null)
  }, [canToggleImmersive])
  const runKeyboardTransition = (action: () => void) => {
    setKeyboardTransition(true)
    action()
    requestAnimationFrame(() => requestAnimationFrame(() => setKeyboardTransition(false)))
  }
  const focusArticle = () => {
    requestAnimationFrame(() => {
      const heading = document.querySelector<HTMLElement>(".reader-article h1")
      const target = heading ?? articlePanelRef.current
      target?.focus({ preventScroll: true })
    })
  }
  const onPreferencesOpenChange = (open: boolean) => {
    setIsPreferencesOpen(open)
    if (open) return
    if (preferencesOpenedFromArticle.current) {
      preferencesOpenedFromArticle.current = false
      focusArticle()
      return
    }
    if (reopenSourcesAfterPreferences.current) {
      reopenSourcesAfterPreferences.current = false
      setIsNavOpen(true)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => preferencesButtonRef.current?.focus()),
      )
      return
    }
    requestAnimationFrame(() => preferencesButtonRef.current?.focus())
  }
  const toggleImmersive = (fromKeyboard = false) => {
    if (!canToggleImmersive) return
    const update = () => {
      updateOpenImmersivePanel(null)
      setSuppressedImmersivePanel(null)
      setIsImmersive((current) => !current)
    }
    if (fromKeyboard) runKeyboardTransition(update)
    else update()
    if (fromKeyboard) focusArticle()
  }
  const focusPanel = (panel: "sources" | "queue") => {
    setSuppressedImmersivePanel(null)
    if (panel === "queue" && props.viewportMode === "compact" && props.route.entryId) {
      props.onBack()
      return
    }
    if (panel === "sources" && props.viewportMode !== "wide" && !isImmersive) {
      updateOpenImmersivePanel(null)
      setIsNavOpen(true)
      return
    }
    if (isImmersive) updateOpenImmersivePanel(panel)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const root = document.querySelector<HTMLElement>(
        panel === "sources"
          ? ".reader-immersive-source-panel"
          : props.viewportMode === "compact"
            ? ".reader-queue"
            : ".reader-immersive-queue-panel",
      )
      const selectors = panel === "sources"
        ? ["input", "[role='treeitem']", "button", "a[href]"]
        : [".reader-entry-item[data-cursor='true'] button", ".reader-entry-item button", "button", "a[href]"]
      for (const selector of selectors) {
        const target = root?.querySelector<HTMLElement>(selector)
        if (!target) continue
        target.focus({ preventScroll: true })
        break
      }
    }))
  }
  const exitImmersive = () => {
    runKeyboardTransition(() => {
      const renderedPanel = document.querySelector<HTMLElement>(
        ".reader-immersive-panel[data-keyboard-open='true']",
      )
      const panel = openImmersivePanelRef.current ??
        (renderedPanel?.classList.contains("reader-immersive-source-panel")
          ? "sources"
          : renderedPanel
            ? "queue"
            : null)
      if (panel) {
        suppressedAtPointerPosition.current = lastPointerPosition.current
        setSuppressedImmersivePanel(panel)
        updateOpenImmersivePanel(null)
      } else {
        setSuppressedImmersivePanel(null)
        setIsImmersive(false)
      }
    })
    focusArticle()
  }
  const scrollArticle = (direction: 1 | -1, repeat: boolean) => {
    const article = document.querySelector<HTMLElement>(".reader-article")
    if (!article || !props.route.entryId || !article.clientHeight) return
    const remaining = article.scrollHeight - article.clientHeight - article.scrollTop
    if (direction === 1 && remaining <= 2) {
      if (!repeat && props.isSourceReady && detailReady) {
        if (nextArticle) openNextArticle()
        else if (hasMore) void props.controller.loadMoreEntries()
      }
      return
    }
    const distance = Math.max(1, Math.floor(article.clientHeight * 0.82))
    article.scrollTop += distance * direction
  }
  const readingFontScale = useReadingFontScale(props.preferencesController)
  useReaderHotkeys({
    queueEntryIds,
    cursorEntryId: props.cursorEntryId,
    openEntryId: props.route.entryId,
    isDisabled:
      isNavOpen ||
      isManagementOpen ||
      isSubscriptionEditOpen ||
      isPreferencesOpen ||
      markReadTarget !== null,
    isQueueDisabled: !props.isSourceReady,
    isUnread: (entryId) => {
      const entry = props.controller.state.entriesById[entryId] ?? props.controller.state.detailsById[entryId]
      return entry ? !entry.isRead : false
    },
    onCursorChange: props.onCursorChange,
    onOpenEntry: props.onOpenEntryFromHotkey,
    onToggleRead: props.controller.toggleRead,
    onToggleStar: props.controller.toggleStar,
    onNextUnreadSource: props.onNextUnreadSource,
    onPreviousUnreadSource: props.onPreviousUnreadSource,
    canToggleImmersive,
    isImmersive,
    onToggleImmersive: () => toggleImmersive(true),
    onExitImmersive: exitImmersive,
    onFocusSources: () => runKeyboardTransition(() => focusPanel("sources")),
    onFocusQueue: () => runKeyboardTransition(() => focusPanel("queue")),
    canScrollArticle: Boolean(props.route.entryId),
    onScrollArticle: scrollArticle,
    onChangeReadingSize: readingFontScale.change,
  })
  const sourceTree = (
    <SourceTree
      state={props.controller.state}
      onSelect={(source) => {
        changeNavOpen(false)
        props.onSelectSource(source)
      }}
      onRequestMarkRead={(feedId, label) => {
        reopenSourcesAfterMarkRead.current = shouldReopenMobileSources
        if (reopenSourcesAfterMarkRead.current) {
          mobileNavRef.current?.close()
          setIsNavOpen(false)
        }
        setMarkReadTarget({ kind: "feed", feedId, label })
      }}
      onMoveSubscription={(subscriptionId, categoryId) =>
        props.controller.updateSubscription(subscriptionId, { categoryId })
      }
      isMarkingRead={props.controller.isMarkingRead}
      onManage={() => {
        reopenSourcesAfterManagement.current = shouldReopenMobileSources
        if (reopenSourcesAfterManagement.current) {
          mobileNavRef.current?.close()
          setIsNavOpen(false)
        }
        setIsManagementOpen(true)
      }}
      onPreferences={() => {
        setPreferencesInitialTab("personal")
        reopenSourcesAfterPreferences.current = shouldReopenMobileSources
        if (reopenSourcesAfterPreferences.current) {
          mobileNavRef.current?.close()
          setIsNavOpen(false)
        }
        setIsPreferencesOpen(true)
      }}
      onRetrySubscriptions={props.controller.reloadSubscriptions}
      onLogout={async () => {
        mobileNavRef.current?.close()
        setIsNavOpen(false)
        await props.onLogout()
      }}
      manageButtonRef={managementButtonRef}
      preferencesButtonRef={preferencesButtonRef}
      density={toAstryxDensity(
        props.preferencesController.preferences.layoutDensity,
      )}
    />
  )
  const queuePane = (
    <EntryQueue
      subscriptionMenuRef={subscriptionMenuRef}
      onEditSubscription={editableSubscription ? () => setIsSubscriptionEditOpen(true) : undefined}
      subscriptionRefresh={selectedSubscription ? {
        label: i18n._("reader.refreshFeed", { title: selectedSubscription.title }),
        onRefresh: () => props.controller.refreshSubscription(selectedSubscription.subscriptionId),
        isDisabled: refreshPresentation(selectedSubscription.refresh).isPending,
      } : undefined}
      state={props.controller.state}
      sourceLabel={sourceLabel}
      showMenu={props.viewportMode !== "wide"}
      isCompact={props.viewportMode === "compact"}
      onOpenSources={() => setIsNavOpen(true)}
      onSelect={props.onSelectEntry}
      onToggleStar={props.controller.toggleStar}
      onViewAll={() => props.onSelectSource({ kind: "smart", state: "ALL" })}
      onAddSubscription={() => setIsManagementOpen(true)}
      isRouteReady={props.isSourceReady}
      openEntryId={entryId}
      cursorEntryId={props.cursorEntryId}
      cursorFocusNonce={props.cursorFocusNonce}
      shouldFocusCursor={!isImmersive || openImmersivePanel === "queue"}
      sourceRoute={props.route.sourcePath}
      savedScrollOffset={props.controller.state.scrollAnchorByRoute[props.route.sourcePath] ?? 0}
      onRecordScroll={props.controller.recordScrollAnchor}
      onReload={props.controller.reloadEntries}
      onRetry={props.controller.retryEntries}
      onLoadMore={props.controller.loadMoreEntries}
      onSearchFeed={props.controller.searchFeed}
      onNextUnreadSource={props.onNextUnreadSource}
      onPreviousUnreadSource={props.onPreviousUnreadSource}
      onRequestMarkRead={() => setMarkReadTarget({ kind: "current", label: sourceLabel })}
      isMarkingRead={props.controller.isMarkingRead}
      onMergePending={props.controller.mergePendingEntries}
      onFocusRow={props.onCursorChange}
      density={toAstryxDensity(
        props.preferencesController.preferences.layoutDensity,
      )}
    />
  )
  const articlePane = (
    <ArticleReader
      state={props.controller.state}
      entryRoute={entryRoute}
      routeEntryId={props.route.entryId}
      savedScrollOffset={entryRoute ? props.controller.state.scrollAnchorByRoute[entryRoute] ?? 0 : 0}
      shouldFocusArticle={props.viewportMode === "compact" || isImmersive || Boolean(entryId && continuedEntry.current === entryId)}
      continuation={props.isSourceReady && entryId && props.controller.state.selectedEntryId === entryId ? (
        <footer className="reader-continuation">
          {nextArticle ? (
            <button type="button" className="reader-next-article" onClick={openNextArticle}>
              <span>
                <span className="reader-next-label">{i18n._("reader.nextArticle")}</span>
                <strong>{nextArticle.title || i18n._("reader.untitled")}</strong>
              </span>
              <Icon icon="chevronRight" />
            </button>
          ) : hasMore ? (
            <Button label={i18n._(props.controller.state.errors.page ? "common.retry" : "reader.loadMoreEntries")}
              isLoading={props.controller.state.requestActivity.page} variant="ghost"
              onClick={() => { void props.controller.loadMoreEntries() }} />
          ) : (
            <Button label={i18n._("reader.returnToList")} variant="ghost" onClick={props.onBack} />
          )}
        </footer>
      ) : undefined}
      onRecordScroll={props.controller.recordScrollAnchor}
      onToggleRead={props.controller.toggleRead}
      onToggleStar={props.controller.toggleStar}
      csrfToken={props.aiSettingsController?.csrfToken}
      userId={props.profileController?.profile.userId}
      summaryEnabled={summaryEnabled}
      translationConfig={translationConfig}
      translationSettingsController={props.translationController}
      linkOpenMode={props.preferencesController.preferences.linkOpenMode}
      readingFontScale={readingFontScale.scale}
      readingFontFamily={props.preferencesController.preferences.readingFontFamily}
      readingCustomFontId={props.preferencesController.preferences.readingCustomFontId}
      readingColorScheme={props.preferencesController.preferences.readingColorScheme}
      fonts={props.preferencesController.fonts}
      isReadingPreferenceSaving={props.preferencesController.isSaving || readingFontScale.isPending}
      onReadingFontScaleChange={(readingFontScale) =>
        props.preferencesController.save({
          ...props.preferencesController.preferences,
          readingFontScale,
        })
      }
      onReadingFontChange={(readingFontFamily, readingCustomFontId) =>
        props.preferencesController.save({
          ...props.preferencesController.preferences,
          readingFontFamily,
          readingCustomFontId,
        })
      }
      onReadingColorSchemeChange={(readingColorScheme) =>
        props.preferencesController.save({
          ...props.preferencesController.preferences,
          readingColorScheme,
        })
      }
      onUnauthenticated={props.onUnauthenticated}
      onOpenAiSettings={() => {
        preferencesOpenedFromArticle.current = true
        reopenSourcesAfterPreferences.current = false
        setPreferencesInitialTab("plugins")
        setIsPreferencesOpen(true)
      }}
      isImmersive={isImmersive}
      canToggleImmersive={canToggleImmersive}
      onToggleImmersive={() => toggleImmersive(false)}
    />
  )

  return (
    <AppShell
      contentPadding={0}
      height="fill"
      variant="section"
      banner={props.sessionError ? (
        <Banner container="section" status="error" title={props.sessionError} />
      ) : undefined}
      mobileNav={
        props.viewportMode === "wide" ? false : (
          <MobileNav
            ref={mobileNavRef}
            isOpen={isNavOpen}
            onOpenChange={changeNavOpen}
            label={i18n._("reader.sources")}
            header={`Raindrop · ${accountLabel}`}
            className="reader-mobile-nav"
          >
            {isImmersive ? null : sourceTree}
          </MobileNav>
        )
      }
    >
      <ReaderWorkspacePanels
        viewportMode={props.viewportMode}
        hasEntry={Boolean(props.route.entryId)}
        queueStatus={props.controller.state.paneStatus.queue}
        detailStatus={props.controller.state.paneStatus.detail}
        sourceTree={sourceTree}
        queuePane={queuePane}
        articlePane={articlePane}
        sourcesResizable={sources.props}
        queueResizable={queue.props}
        onOpenSources={() => {
          setIsNavOpen(true)
        }}
        onBack={props.onBack}
        isImmersive={isImmersive}
        keyboardTransition={keyboardTransition}
        openImmersivePanel={openImmersivePanel}
        suppressedImmersivePanel={suppressedImmersivePanel}
        onOpenImmersivePanel={(panel) => {
          suppressedAtPointerPosition.current = null
          setSuppressedImmersivePanel(null)
          updateOpenImmersivePanel(panel)
        }}
        onWorkspacePointerMove={(point) => {
          const suppressedAt = suppressedAtPointerPosition.current
          lastPointerPosition.current = point
          if (!suppressedAt || (point.x === suppressedAt.x && point.y === suppressedAt.y)) return
          suppressedAtPointerPosition.current = null
          setSuppressedImmersivePanel(null)
        }}
        articlePanelRef={articlePanelRef}
      />
      <SubscriptionManagementDialog
        isOpen={isManagementOpen}
        subscriptions={props.controller.state.subscriptionOrder.map(
          (id) => props.controller.state.subscriptionsById[id],
        )}
        categories={props.controller.state.categoryOrder.map(
          (id) => props.controller.state.categoriesById[id],
        )}
        mutationError={props.controller.state.errors.mutation}
        csrfToken={props.preferencesController.csrfToken}
        onClearError={props.controller.clearMutationError}
        onAdd={props.controller.addSubscription}
        onUpdate={props.controller.updateSubscription}
        onDelete={async (subscriptionId) => {
          const deleted = await props.controller.deleteSubscription(subscriptionId)
          if (deleted) props.onSelectSource({ kind: "smart", state: "UNREAD" })
          return deleted
        }}
        onCreateCategory={props.controller.createCategory}
        onUpdateCategory={(categoryId, title) =>
          props.controller.updateCategory(categoryId, { title })
        }
        onDeleteCategory={async (categoryId) => {
          const wasActive =
            props.controller.state.selectedSource.kind === "category" &&
            props.controller.state.selectedSource.categoryId === categoryId
          const deleted = await props.controller.deleteCategory(categoryId)
          if (deleted && wasActive) {
            props.onSelectSource({ kind: "smart", state: "UNREAD" })
          }
          return deleted
        }}
        onSubscriptionsChanged={props.controller.load}
        onOpenChange={(open) => {
          setIsManagementOpen(open)
          if (open) return
          if (reopenSourcesAfterManagement.current) {
            reopenSourcesAfterManagement.current = false
            setIsNavOpen(true)
            requestAnimationFrame(() =>
              requestAnimationFrame(() => managementButtonRef.current?.focus()),
            )
            return
          }
          requestAnimationFrame(() => managementButtonRef.current?.focus())
        }}
      />
      <SubscriptionEditDialog
        isOpen={isSubscriptionEditOpen}
        subscription={editableSubscription}
        categories={props.controller.state.categoryOrder.map(
          (id) => props.controller.state.categoriesById[id],
        )}
        mutationError={props.controller.state.errors.mutation}
        linkOpenMode={props.preferencesController.preferences.linkOpenMode}
        onClearError={props.controller.clearMutationError}
        onUpdate={props.controller.updateSubscription}
        onDelete={async (subscriptionId) => {
          const deleted = await props.controller.deleteSubscription(subscriptionId)
          if (deleted) props.onSelectSource({ kind: "smart", state: "UNREAD" })
          return deleted
        }}
        onRequestMarkRead={() => setMarkReadTarget({ kind: "current", label: sourceLabel })}
        isMarkingRead={props.controller.isMarkingRead}
        onOpenChange={(open) => {
          setIsSubscriptionEditOpen(open)
          if (open) return
          requestAnimationFrame(() => subscriptionMenuRef.current?.focus())
        }}
      />
      {isPreferencesOpen ? <Suspense fallback={
        <PreferencesLoadState isOpen onOpenChange={onPreferencesOpenChange} />
      }><PreferencesDialog
        isOpen={isPreferencesOpen}
        initialTab={preferencesInitialTab}
        profile={props.profileController?.profile ?? {
          userId: "00000000-0000-4000-8000-000000000000",
          username: props.username,
          displayName: null,
          email: props.email ?? null,
        }}
        preferences={{ ...props.preferencesController.preferences, readingFontScale: readingFontScale.scale }}
        fonts={props.preferencesController.fonts}
        fontLimits={props.preferencesController.fontLimits}
        isSaving={props.preferencesController.isSaving || readingFontScale.isPending}
        isProfileSaving={props.profileController?.isSaving ?? false}
        isFontMutating={props.preferencesController.isFontMutating}
        error={props.preferencesController.error}
        profileError={props.profileController?.error ?? null}
        profileFieldErrors={props.profileController?.fieldErrors ?? {}}
        aiController={props.aiSettingsController}
        translationController={props.translationController}
        backupController={props.backupController}
        databaseCsrfToken={props.databaseCsrfToken}
        onUnauthenticated={props.onUnauthenticated}
        onClearError={props.preferencesController.clearError}
        onSave={props.preferencesController.save}
        onSaveProfile={props.profileController?.save ?? (async () => true)}
        onUploadFont={props.preferencesController.uploadFont}
        onDeleteFont={props.preferencesController.deleteFont}
        onClearProfileError={props.profileController?.clearError ?? (() => undefined)}
        onOpenChange={onPreferencesOpenChange}
      /></Suspense> : null}
      <MarkReadDialog
        isOpen={markReadTarget !== null}
        sourceLabel={markReadTarget?.label ?? sourceLabel}
        isLoading={props.controller.isMarkingRead}
        onOpenChange={(open) => {
          if (open) return
          setMarkReadTarget(null)
          if (reopenSourcesAfterMarkRead.current) {
            reopenSourcesAfterMarkRead.current = false
            setIsNavOpen(true)
          }
        }}
        onConfirm={() =>
          markReadTarget?.kind === "feed"
            ? props.controller.markFeedRead(markReadTarget.feedId)
            : props.controller.markCurrentSourceRead()
        }
      />
      <MutationFeedback
        error={props.controller.state.errors.mutation}
        isDialogOpen={
          isManagementOpen ||
          isSubscriptionEditOpen ||
          isPreferencesOpen ||
          markReadTarget !== null
        }
        onClear={props.controller.clearMutationError}
      />
    </AppShell>
  )
}
