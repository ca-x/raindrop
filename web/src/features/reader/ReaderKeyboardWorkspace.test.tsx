import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"

import { Providers } from "../../app/Providers"
import { activateLocale } from "../../shared/i18n/i18n"
import { setTestReducedMotion } from "../../test/setup"
import { fakePreferencesController } from "../preferences/model/testFixtures"
import { initialReaderState } from "./model/reducer"
import type { ReaderController } from "./model/useReaderController"
import { ReaderRoutes as ProductionReaderRoutes } from "./routes/ReaderRoutes"
import "./reader.css"

describe("Reader keyboard workspace", () => {
  it("keeps N/P cursor movement separate from the open article", async () => {
    activateLocale("en")
    const controller = keyboardController()
    window.history.replaceState(null, "", "/reader/unread/entry/first")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "First article" })
    vi.clearAllMocks()

    fireEvent.keyDown(window, { key: "n" })

    const second = queueRow("Second article")
    expect(second).toHaveAttribute("data-cursor", "true")
    expect(second).not.toHaveAttribute("aria-selected")
    expect(second).not.toHaveAttribute("aria-current")
    expect(queueRow("First article")).toHaveAttribute("aria-current", "true")
    expect(second.querySelector("button")).toHaveFocus()
    expect(window.location.pathname).toBe("/reader/unread/entry/first")
    expect(controller.selectEntry).not.toHaveBeenCalled()
    expect(controller.toggleRead).not.toHaveBeenCalled()
  })

  it("opens J/K targets immediately and replaces same-source detail history", async () => {
    const controller = keyboardController()
    window.history.replaceState(null, "", "/reader/unread")
    window.history.pushState({ readerQueuePath: "/reader/unread" }, "", "/reader/unread/entry/first")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "First article" })

    fireEvent.keyDown(window, { key: "j" })
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread/entry/second"))
    expect(controller.toggleRead).toHaveBeenCalledWith("second")

    fireEvent.keyDown(window, { key: "j" })
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread/entry/third"))
    expect(controller.toggleRead).toHaveBeenCalledWith("third")

    act(() => window.history.back())
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread"))
  })

  it("toggles the cursor target once and exposes visible ASTRYX hints", async () => {
    const controller = keyboardController()
    window.history.replaceState(null, "", "/reader/unread/entry/first")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "First article" })
    fireEvent.keyDown(window, { key: "n" })

    fireEvent.keyDown(window, { key: "m" })
    fireEvent.keyDown(window, { key: "s" })
    fireEvent.keyDown(window, { key: "m", repeat: true })
    fireEvent.keyDown(window, { key: "s", repeat: true })

    expect(controller.toggleRead).toHaveBeenCalledOnce()
    expect(controller.toggleRead).toHaveBeenCalledWith("second")
    expect(controller.toggleStar).toHaveBeenCalledOnce()
    expect(controller.toggleStar).toHaveBeenCalledWith("second")
    expect(screen.queryByRole("group", { name: "Queue shortcuts" })).not.toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Queue menu" }))
    await user.click(screen.getByRole("menuitem", { name: "Queue shortcuts", hidden: true }))
    for (const key of ["J", "K", "N", "P", "M", "S"]) {
      expect(screen.getByRole("img", { name: key })).toBeVisible()
    }
    for (const label of ["Open", "Cursor", "Read state", "Star state"]) {
      expect(screen.getByText(label)).toBeVisible()
    }
  })

  it("enters immersive reading and reveals both side panels from the keyboard", async () => {
    activateLocale("en")
    const controller = keyboardController()
    window.history.replaceState(null, "", "/reader/unread/entry/first")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "First article" })

    fireEvent.click(screen.getByRole("button", { name: "Enter immersive reading" }))
    const layout = document.querySelector<HTMLElement>(".reader-workspace-layout")!
    expect(layout).toHaveClass("reader-workspace-immersive")
    expect(screen.getByRole("button", { name: "Exit immersive reading" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )

    fireEvent.keyDown(window, { key: "]" })
    const queue = document.querySelector<HTMLElement>(".reader-immersive-queue-panel")!
    await waitFor(() => expect(queue).toHaveAttribute("data-keyboard-open", "true"))
    await waitFor(() => expect(queueRow("First article").querySelector("button")).toHaveFocus())

    fireEvent.keyDown(window, { key: "f" })
    await waitFor(() => expect(screen.getByRole("heading", { name: "First article" })).toHaveFocus())
    await waitFor(() => expect(layout).not.toHaveClass("reader-workspace-immersive"))
    fireEvent.keyDown(window, { key: "f" })
    await waitFor(() => expect(layout).toHaveClass("reader-workspace-immersive"))
    fireEvent.keyDown(window, { key: "]" })
    await waitFor(() => expect(queue).toHaveAttribute("data-keyboard-open", "true"))

    fireEvent.keyDown(window, { key: "Escape" })
    await waitFor(() => expect(queue).not.toHaveAttribute("data-keyboard-open"))
    expect(layout).toHaveClass("reader-workspace-immersive")

    fireEvent.keyDown(window, { key: "[" })
    const sources = document.querySelector<HTMLElement>(".reader-immersive-source-panel")!
    await waitFor(() => expect(sources).toHaveAttribute("data-keyboard-open", "true"))
    await waitFor(() => expect(sources).toContainElement(document.activeElement as HTMLElement))

    fireEvent.keyDown(window, { key: "Escape" })
    await waitFor(() => expect(sources).not.toHaveAttribute("data-keyboard-open"))
    fireEvent.keyDown(window, { key: "Escape" })
    await waitFor(() => expect(layout).not.toHaveClass("reader-workspace-immersive"))
  })

  it("pages article content with Space without animating scroll", async () => {
    const controller = keyboardController()
    window.history.replaceState(null, "", "/reader/unread/entry/first")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "First article" })
    const article = document.querySelector<HTMLElement>(".reader-article")!
    Object.defineProperty(article, "clientHeight", { configurable: true, value: 600 })
    Object.defineProperty(article, "scrollHeight", { configurable: true, value: 1800 })

    fireEvent.keyDown(window, { key: " " })
    expect(article.scrollTop).toBe(491)
    fireEvent.keyDown(window, { key: " ", shiftKey: true })
    expect(article.scrollTop).toBe(0)
  })

  it("continues from a removed row using the entry ID when timestamps tie", async () => {
    activateLocale("en")
    const controller = keyboardController()
    const { state } = controller
    state.selectedEntryId = "second"
    state.queueBySourceKey["smart:UNREAD"] = ["third", "first"]
    state.entriesById.first.isRead = false
    for (const id of ["third", "second", "first"]) {
      state.entriesById[id].sortAtUs = state.detailsById[id].sortAtUs = 100
    }
    window.history.replaceState(null, "", "/reader/unread/entry/second")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "Second article" })
    fireEvent.click(screen.getByRole("button", { name: /^Next article\s*First article$/u }))
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread/entry/first"))
  })

  it("reveals the responsive source overlay from the immersive keyboard shortcut", async () => {
    activateLocale("en")
    const controller = keyboardController()
    window.history.replaceState(null, "", "/reader/unread/entry/first")
    render(workspace(controller, "medium"))
    await screen.findByRole("heading", { name: "First article" })

    fireEvent.click(screen.getByRole("button", { name: "Enter immersive reading" }))
    fireEvent.keyDown(window, { key: "[" })

    const sources = document.querySelector<HTMLElement>(".reader-immersive-source-panel")!
    await waitFor(() => expect(sources).toHaveAttribute("data-keyboard-open", "true"))
    expect(screen.queryByRole("dialog", { name: "Sources" })).not.toBeInTheDocument()
  })

  it("navigates Shift+J/K through canonical source routes", async () => {
    const controller = withUnreadSources(keyboardController())
    window.history.replaceState(null, "", "/reader/unread")
    const view = render(workspace(controller))
    await screen.findByText("Rust Dispatch")

    fireEvent.keyDown(window, { key: "J", shiftKey: true })
    await waitFor(() => expect(window.location.pathname).toBe("/reader/feed/feed-rust"))
    view.unmount()

    const previous = withUnreadSources(keyboardController())
    previous.state.selectedSource = { kind: "feed", feedId: "feed-rust" }
    previous.state.queueBySourceKey["feed:feed-rust"] = []
    window.history.replaceState(null, "", "/reader/feed/feed-rust")
    render(workspace(previous))
    fireEvent.keyDown(window, { key: "K", shiftKey: true })
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread"))
  })

  it("marks a clicked entry read and restores its queue-row focus after compact Back", async () => {
    const controller = keyboardController()
    window.history.replaceState(null, "", "/reader/unread")
    render(workspace(controller, "compact"))

    fireEvent.click(screen.getByText("Second article"))
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread/entry/second"))
    expect(controller.toggleRead).toHaveBeenCalledWith("second")
    fireEvent.click(screen.getByRole("button", { name: "Back to entry queue" }))
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread"))

    await waitFor(() => expect(queueRow("Second article").querySelector("button")).toHaveFocus())
  })

  it("does not use stale queue entries while a new source route is settling", async () => {
    const controller = keyboardController()
    controller.state.subscriptionsById = {
      "subscription-b": {
        subscriptionId: "subscription-b",
        feedId: "feed-b",
        categoryId: null,
        titleOverride: null,
        position: 0,
        title: "Feed B",
        feedUrl: "https://feed-b.example/rss.xml",
        siteUrl: "https://feed-b.example",
        unreadCount: 0,
        refresh: null,
      },
    }
    controller.state.subscriptionOrder = ["subscription-b"]
    window.history.replaceState(null, "", "/reader/unread/entry/first")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "First article" })

    act(() => {
      window.history.pushState(null, "", "/reader/feed/feed-b")
      window.dispatchEvent(new PopStateEvent("popstate"))
    })
    await waitFor(() => expect(controller.selectSource).toHaveBeenCalledWith({ kind: "feed", feedId: "feed-b" }))
    vi.clearAllMocks()

    for (const key of ["j", "k", "m", "s"]) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
      window.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
    }
    const scroller = screen.getByTestId("entry-queue-scroll")
    scroller.scrollTop = 120
    fireEvent.scroll(scroller)

    expect(window.location.pathname).toBe("/reader/feed/feed-b")
    expect(controller.selectEntry).not.toHaveBeenCalled()
    expect(controller.toggleRead).not.toHaveBeenCalled()
    expect(controller.toggleStar).not.toHaveBeenCalled()
    expect(controller.recordScrollAnchor).not.toHaveBeenCalled()
  })

  it.each([
    { reducedMotion: false, detail: 1, behavior: "smooth" as const },
    { reducedMotion: true, detail: 1, behavior: "auto" as const },
    { reducedMotion: false, detail: 0, behavior: "auto" as const },
  ])("merges pending entries without replacing the article (motion=$reducedMotion, click=$detail)", async ({ reducedMotion, detail, behavior }) => {
    setTestReducedMotion(reducedMotion)
    const controller = keyboardController()
    const pending = { ...controller.state.entriesById.second, entryId: "pending", title: "Pending article" }
    controller.state.entriesById.pending = pending
    controller.state.pendingNewEntriesBySource["smart:UNREAD"] = ["pending"]
    controller.state.pendingNewEntryCountBySource["smart:UNREAD"] = 1
    vi.mocked(controller.mergePendingEntries).mockImplementation(() => {
      controller.state.queueBySourceKey["smart:UNREAD"] = ["pending", "first", "second", "third"]
      controller.state.pendingNewEntriesBySource["smart:UNREAD"] = []
      controller.state.pendingNewEntryCountBySource["smart:UNREAD"] = 0
    })
    window.history.replaceState(null, "", "/reader/unread/entry/first")
    render(workspace(controller))
    await screen.findByRole("heading", { name: "First article" })
    const scroller = screen.getByTestId("entry-queue-scroll")
    const scrollTo = vi.spyOn(scroller, "scrollTo")
    scroller.scrollTop = 260
    fireEvent.scroll(scroller)
    vi.clearAllMocks()

    fireEvent.click(screen.getByRole("button", { name: "Show 1 new entries" }), { detail })

    const pendingRow = await screen.findByText("Pending article")
    expect(window.location.pathname).toBe("/reader/unread/entry/first")
    expect(screen.getByRole("heading", { name: "First article" })).toBeVisible()
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior })
    expect(scroller.scrollTop).toBe(0)
    expect(pendingRow.closest("li")).toHaveAttribute("data-cursor", "true")
    expect(pendingRow.closest("li")?.querySelector("button")).toHaveFocus()
    expect(controller.recordScrollAnchor).toHaveBeenCalledWith("/reader/unread", 0)
    expect(controller.selectEntry).not.toHaveBeenCalled()
  })
})

function ReaderRoutes(
  props: Omit<ComponentProps<typeof ProductionReaderRoutes>, "preferencesController">,
) {
  return (
    <ProductionReaderRoutes
      {...props}
      preferencesController={fakePreferencesController()}
    />
  )
}

function workspace(controller: ReaderController, viewportMode: "wide" | "medium" | "compact" = "wide") {
  return (
    <Providers>
      <ReaderRoutes controller={controller} username="reader" onLogout={vi.fn()} viewportMode={viewportMode} />
    </Providers>
  )
}

function queueRow(name: string) {
  return within(screen.getByRole("region", { name: "Entry queue" }))
    .getByText(name)
    .closest("li") as HTMLElement
}

function keyboardController(): ReaderController {
  const entries = Object.fromEntries(["first", "second", "third"].map((entryId, index) => [
    entryId,
    {
      entryId,
      feedId: "feed",
      feedTitle: "Quiet Web",
      siteUrl: null,
      title: `${entryId[0].toUpperCase()}${entryId.slice(1)} article`,
      author: null,
      summary: `Summary ${index + 1}`,
      canonicalUrl: `https://quiet.example/${entryId}`,
      publishedAtUs: 1_700_000_000_000_000 + index,
      sortAtUs: 1_700_000_000_000_000 + index,
      isRead: entryId === "first",
      isStarred: false,
    },
  ]))
  const details = Object.fromEntries(Object.values(entries).map((entry) => [
    entry.entryId,
    { ...entry, contentHtml: `<p>${entry.title}</p>`, inertImages: [], enclosures: [] },
  ]))
  return {
    state: {
      ...structuredClone(initialReaderState),
      selectedEntryId: "first",
      entriesById: entries,
      detailsById: details,
      queueBySourceKey: { "smart:UNREAD": ["first", "second", "third"] },
      paneStatus: { subscriptions: "ready", queue: "ready", detail: "ready" },
    },
    load: vi.fn().mockResolvedValue(undefined),
    selectSource: vi.fn().mockResolvedValue(undefined),
    selectEntry: vi.fn().mockResolvedValue(undefined),
    reloadEntries: vi.fn().mockResolvedValue(undefined),
    retryEntries: vi.fn().mockResolvedValue(true),
    reloadSubscriptions: vi.fn().mockResolvedValue(true),
    loadMoreEntries: vi.fn().mockResolvedValue(true),
    searchFeed: vi.fn().mockResolvedValue(undefined),
    mergePendingEntries: vi.fn(),
    isMarkingRead: false,
    markCurrentSourceRead: vi.fn().mockResolvedValue(true),
    markFeedRead: vi.fn().mockResolvedValue(true),
    nextUnreadSource: vi.fn().mockResolvedValue(undefined),
    previousUnreadSource: vi.fn().mockResolvedValue(undefined),
    toggleRead: vi.fn().mockResolvedValue(undefined),
    toggleStar: vi.fn().mockResolvedValue(undefined),
    addSubscription: vi.fn().mockResolvedValue(undefined),
    deleteSubscription: vi.fn().mockResolvedValue(undefined),
    refreshSubscription: vi.fn().mockResolvedValue(undefined),
    createCategory: vi.fn().mockResolvedValue(true),
    updateCategory: vi.fn().mockResolvedValue(true),
    deleteCategory: vi.fn().mockResolvedValue(true),
    updateSubscription: vi.fn().mockResolvedValue(true),
    recordScrollAnchor: vi.fn(),
    clearMutationError: vi.fn(),
    clearCache: vi.fn(async () => undefined),
  }
}

function subscription(
  subscriptionId: string,
  feedId: string,
  title: string,
  categoryId: string | null,
) {
  return {
    subscriptionId,
    feedId,
    categoryId,
    titleOverride: null,
    position: 0,
    title,
    feedUrl: `https://example.com/${feedId}.xml`,
    siteUrl: null,
    unreadCount: 3,
    refresh: null,
  }
}

function withUnreadSources(controller: ReaderController): ReaderController {
  controller.state.categoriesById.category = {
    categoryId: "category",
    title: "Engineering",
    position: 1024,
  }
  controller.state.categoryOrder = ["category"]
  controller.state.subscriptionsById = {
    rust: subscription("rust", "feed-rust", "Rust Dispatch", "category"),
    quiet: subscription("quiet", "feed-quiet", "Quiet Web", null),
  }
  controller.state.subscriptionOrder = ["quiet", "rust"]
  return controller
}
