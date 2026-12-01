import { expect, test, type Page, type TestInfo } from "@playwright/test"

import type { AiConfigEnvelope } from "../src/features/ai/api/content.generated"
import { completeSetup, createCredentials } from "./support/app"
import {
  installReaderApiFixture,
  readerIds,
  type ReaderApiFixture,
} from "./support/readerApiFixture"
import {
  expectHostileContentContained,
  expectNoHorizontalOverflow,
  expectReducedMotion,
  expectScrollTop,
  readerRow,
  readerRowButton,
  setScrollTop,
} from "./support/readerAssertions"
import {
  verifyCompactCategoryRoute,
  verifyDirectCompactCategory,
  verifyMediumCategoryFocus,
  verifyWideCategoryWorkflow,
} from "./support/readerCategoryScenarios"
import {
  verifyCompactPreferences,
  verifyMediumPreferencesFocus,
  verifyWidePreferences,
} from "./support/readerPreferenceScenarios"
import {
  verifyCompactQueueMenu,
  verifyMediumFeedSearchAndMenu,
  verifyStableSnapshotBulkRead,
  verifyWideUnreadSourceHotkeys,
} from "./support/readerEfficiencyScenarios"
import { startProductionServer, type ProductionServer } from "./support/productionServer"

let server: ProductionServer

test.beforeAll(async () => {
  server = await startProductionServer()
})

test.afterAll(async () => {
  await server?.stop()
})

test("Reader workspace production contract", async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000)
  const fixture = await installReaderApiFixture(page)
  await completeSetup(page, server, createCredentials())
  await expect(page.getByRole("region", { name: "Entry queue" }).getByRole("heading", { name: "Unread", level: 1 })).toBeVisible()
  if ((page.viewportSize()?.width ?? 0) >= 720) {
    await expect(page.getByRole("heading", { name: "Select an article", level: 2 })).toBeVisible()
  }
  await expectNoHorizontalOverflow(page)

  switch (testInfo.project.name) {
    case "reader-1280x800":
      await verifyWide(page, fixture)
      break
    case "reader-900x800":
      await verifyMedium(page, fixture)
      break
    case "reader-390x844":
      await verifyCompactHistory(page, fixture)
      break
    case "reader-360x800":
      await verifyDirectCompact(page, fixture)
      break
    default:
      throw new Error(`unexpected Reader project ${testInfo.project.name}`)
  }

  await verifyHostileDeepLink(page, testInfo)
})

test("Save from the list, keep reading at the end, and return to the same queue", async ({ page }, testInfo) => {
  const readingServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    await completeSetup(page, readingServer, createCredentials())
    const all = `${readingServer.baseURL}/reader/all`
    await page.goto(all)
    for (const id of [readerIds.firstEntry, readerIds.secondEntry]) {
      const row = readerRow(page, id)
      const star = row.getByRole("button", { name: "Save for later" })
      if (testInfo.project.use.hasTouch) await star.tap()
      else {
        await row.hover()
        await star.click()
      }
      await expect(star).toHaveAttribute("aria-pressed", "true")
      await expect.poll(() => fixture.entryState(id)).toEqual({ entryId: id, isStarred: true, isRead: false })
      await expect(page).toHaveURL(all)
    }
    await expectNoHorizontalOverflow(page)
    await page.screenshot({ path: testInfo.outputPath("saved-from-list.png") })

    await readerRowButton(page, readerIds.firstEntry).click()
    const article = page.getByRole("article")
    const heading = article.getByRole("heading", { level: 1 })
    await expect(heading).toHaveText("First quiet article")
    await heading.focus()
    await page.keyboard.press("Space")
    await expect.poll(() => article.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
    await setScrollTop(article, Number.MAX_SAFE_INTEGER)
    const next = article.getByRole("button", { name: "Next article Second quiet article" })
    await expect(next).toBeInViewport()
    await page.screenshot({ path: testInfo.outputPath("article-end.png") })
    await heading.dispatchEvent("keydown", { key: " ", code: "Space", repeat: true, bubbles: true })
    await expect(page).toHaveURL(`${all}/entry/${readerIds.firstEntry}`)
    if (testInfo.project.use.hasTouch) await next.tap()
    else await page.keyboard.press("Space")
    await expect(heading).toHaveText("Second quiet article")
    await expect(heading).toBeFocused()
    await expectScrollTop(article, 0)
    await page.goBack()
    await expect(page).toHaveURL(all)
    await expect(readerRowButton(page, readerIds.secondEntry)).toBeFocused()

    await page.goto(`${readingServer.baseURL}/reader/starred`)
    for (const id of [readerIds.firstEntry, readerIds.secondEntry]) {
      const row = readerRow(page, id)
      const star = row.getByRole("button", { name: "Save for later" })
      await star.focus()
      await page.keyboard.press("Space")
      await expect(row).toHaveCount(0)
      if (id === readerIds.firstEntry) await expect(readerRowButton(page, readerIds.secondEntry)).toBeFocused()
    }
    const viewAll = page.getByRole("button", { name: "View all articles" })
    await expect(viewAll).toBeFocused()
    await viewAll.click()
    await expect(page).toHaveURL(all)
  } finally {
    await readingServer.stop()
  }
})

test("Reader curved article scrollbar supports themes and direct navigation", async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000)
  const scrollbarServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    await completeSetup(page, scrollbarServer, createCredentials())
    await page.goto(`${scrollbarServer.baseURL}/reader/unread/entry/${readerIds.firstEntry}`)
    const article = page.getByRole("article")
    const scrollbar = page.getByRole("scrollbar", { name: "Article scroll position" })
    await expect(scrollbar).toBeVisible()
    await expect(article).toHaveCSS("scrollbar-width", "none")

    const point = await scrollbar.locator(".reader-article-scrollbar-thumb").first().evaluate((element) => {
      const path = element as SVGPathElement
      const position = path.getPointAtLength(20).matrixTransform(path.getScreenCTM()!)
      return { x: position.x, y: position.y }
    })
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.mouse.move(point.x, point.y + 100, { steps: 5 })
    await page.mouse.up()
    await expect.poll(() => article.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    await expect(scrollbar).not.toHaveAttribute("data-dragging")

    await scrollbar.focus()
    await page.keyboard.press("End")
    await expect(scrollbar).toHaveAttribute("aria-valuenow", "100")
    await page.keyboard.press("Home")
    await expectScrollTop(article, 0)
    await expect(scrollbar).toHaveAttribute("aria-valuenow", "0")
    await page.keyboard.press("Space")
    await expect.poll(() => article.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)

    const themes = [
      { themeMode: "LIGHT", colorScheme: "light" },
      { themeMode: "DARK", colorScheme: "dark" },
      { themeMode: "SYSTEM", colorScheme: "light" },
      { themeMode: "SYSTEM", colorScheme: "dark" },
    ] as const
    for (const { themeMode, colorScheme } of themes) {
      await page.emulateMedia({ colorScheme })
      for (const readingColorScheme of ["AUTO", "PAPER", "SEPIA", "GRAY"] as const) {
        fixture.preferences.setCurrent({ ...fixture.preferences.current(), themeMode, readingColorScheme })
        await page.reload()
        await expect(scrollbar).toBeVisible()
        await expect(page.locator("html")).toHaveAttribute("data-raindrop-reading-color", readingColorScheme.toLowerCase())
        const bodyColor = await article.locator(".reader-article-body").evaluate((element) => getComputedStyle(element).color)
        await expect(article.locator(".reader-article-body p").first()).toHaveCSS("color", bodyColor)
        const contrast = await scrollbar.evaluate((element) => {
          const plane = element.closest(".reader-article-plane")!
          const thumb = element.querySelector(".reader-article-scrollbar-thumb")!
          const canvas = document.createElement("canvas")
          canvas.width = 1
          canvas.height = 1
          const context = canvas.getContext("2d")!
          context.fillStyle = getComputedStyle(plane).backgroundColor
          context.fillRect(0, 0, 1, 1)
          const background = context.getImageData(0, 0, 1, 1).data
          context.globalAlpha = Number(getComputedStyle(thumb).opacity)
          context.fillStyle = getComputedStyle(thumb).stroke
          context.fillRect(0, 0, 1, 1)
          const foreground = context.getImageData(0, 0, 1, 1).data
          const luminance = (color: Uint8ClampedArray) => {
            const channels = Array.from(color.slice(0, 3), (channel) => {
              const normalized = channel / 255
              return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
            })
            return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722
          }
          const backgroundLuminance = luminance(background)
          const foregroundLuminance = luminance(foreground)
          return (Math.max(backgroundLuminance, foregroundLuminance) + 0.05) /
            (Math.min(backgroundLuminance, foregroundLuminance) + 0.05)
        })
        expect(contrast, `${themeMode}/${colorScheme}/${readingColorScheme} thumb contrast`).toBeGreaterThanOrEqual(3)
        await expectNoHorizontalOverflow(page)
      }
    }

    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" })
    await expect(scrollbar).toBeVisible()
    await expect(scrollbar).toHaveCSS("forced-color-adjust", "none")
    await scrollbar.focus()
    await page.keyboard.press("End")
    await expect(scrollbar).toHaveAttribute("aria-valuenow", "100")
    await page.emulateMedia({ forcedColors: "none", reducedMotion: "no-preference" })

    await article.locator(".reader-article-body").evaluate((element) => {
      element.innerHTML = "<p>Short article.</p>"
    })
    await expect(scrollbar).toBeHidden()
  } finally {
    await scrollbarServer.stop()
  }
})

test("Reader font settings and keyboard resizing persist across reloads", async ({ page }) => {
  const fontServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    await completeSetup(page, fontServer, createCredentials())
    const menu = page.getByRole("button", { name: "Open menu" })
    if (!(await menu.isVisible())) {
      await page.getByRole("button", { name: "Open sources" }).click()
    }
    await menu.click()
    await page.getByRole("menuitem", { name: "Settings" }).click()
    const dialog = page.getByRole("dialog", { name: "Settings" })
    await dialog.getByRole("button", { name: /^Reading\b/u }).click()
    await expectDialogFontControls()
    await dialog.getByRole("combobox", { name: "Article font" }).click()
    await page.keyboard.press("End")
    await page.keyboard.press("Enter")
    await dialog.getByRole("spinbutton", { name: "Reading size" }).fill("120")
    await dialog.getByRole("button", { name: "Save changes" }).click()
    await expect(dialog).toBeHidden()
    await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(120)
    expect(fixture.preferences.current().readingFontFamily).toBe("SANS")

    await page.goto(`${fontServer.baseURL}/reader/unread/entry/${readerIds.firstEntry}`)
    const heading = page.getByRole("heading", { name: "First quiet article" })
    const body = page.locator(".reader-article-body")
    const paragraph = body.locator("p").first()
    await expect(paragraph).toHaveCSS("font-size", "24px")
    await expect(paragraph).toHaveCSS("font-family", /Segoe UI/u)
    await heading.focus()
    for (const [key, scale] of [["+", 125], ["Control+-", 120], ["Meta+=", 125], ["0", 100]] as const) {
      await page.keyboard.press(key)
      await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(scale)
      await expect(paragraph).toHaveCSS("font-size", `${20 * scale / 100}px`)
    }
    if ((page.viewportSize()?.width ?? 0) >= 1280) {
      let release!: () => void
      const pending = new Promise<void>((resolve) => { release = resolve })
      let delayNextPatch = true
      await page.route("**/api/v2/preferences", async (route) => {
        if (route.request().method() === "PATCH" && delayNextPatch) {
          delayNextPatch = false
          await pending
        }
        await route.fallback()
      })
      await page.keyboard.press("+")
      await page.keyboard.press("+")
      await page.keyboard.press("+")
      await expect(body).toHaveCSS("font-size", "23px")
      await menu.click()
      await page.getByRole("menuitem", { name: "Settings" }).click()
      await dialog.getByRole("button", { name: /^Reading\b/u }).click()
      await expect(dialog.getByRole("spinbutton", { name: "Reading size" })).toHaveValue("115")
      release()
      await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(115)
      await dialog.getByRole("radio", { name: "Sepia" }).click()
      await dialog.getByRole("button", { name: "Save changes" }).click()
      await expect(dialog).toBeHidden()
      expect(fixture.preferences.current().readingFontScale).toBe(115)
      await heading.focus()
      await page.keyboard.press("0")
      await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(100)
    }
    const patchCount = fixture.preferences.patches.length
    fixture.preferences.failNextPatch()
    await page.keyboard.press("+")
    await expect(body).toHaveCSS("font-size", "20px")
    await expect.poll(() => fixture.preferences.patches.length).toBe(patchCount + 1)
    expect(fixture.preferences.current().readingFontScale).toBe(100)
    await page.keyboard.press("-")
    await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(95)
    await page.reload({ waitUntil: "domcontentloaded" })
    await expect(paragraph).toHaveCSS("font-size", "19px")
    await heading.focus()
    // Repeated presses stop at the saved preference limits.
    for (let index = 0; index < 3; index += 1) {
      await page.keyboard.press("-")
      await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(Math.max(85, 90 - index * 5))
    }
    await expect(body).toHaveCSS("font-size", "17px")
    await page.keyboard.press("0")
    await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(100)
    for (let index = 0; index < 7; index += 1) {
      await page.keyboard.press("+")
      await expect.poll(() => fixture.preferences.current().readingFontScale).toBe(Math.min(130, 105 + index * 5))
    }
    await expect(body).toHaveCSS("font-size", "26px")
    await expectNoHorizontalOverflow(page)
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
    await expectNoHorizontalOverflow(page)

    async function expectDialogFontControls() {
      await expect(dialog.getByRole("combobox", { name: "Article font" })).toBeVisible()
      await expect(dialog.getByRole("spinbutton", { name: "Reading size" })).toHaveValue("100")
      await expectNoHorizontalOverflow(page)
    }
  } finally {
    await fontServer.stop()
  }
})

test("Reader stable snapshot bulk read", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "reader-1280x800",
    "Stable snapshot transaction is exercised once in the wide Reader project.",
  )
  const transactionServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    fixture.discoverPending()
    await completeSetup(page, transactionServer, createCredentials())
    await verifyStableSnapshotBulkRead(page, fixture, transactionServer.baseURL)
  } finally {
    await transactionServer.stop()
  }
})

test("Reader immersive mode keeps the article live and reveals panels on demand", async ({
  page,
}, testInfo) => {
  test.skip(
    !["reader-1280x800", "reader-900x800"].includes(testInfo.project.name),
    "Immersive reading is exercised in wide and medium Reader projects.",
  )
  const immersiveServer = await startProductionServer()
  try {
    await installReaderApiFixture(page)
    await completeSetup(page, immersiveServer, createCredentials())
    await readerRowButton(page, readerIds.firstEntry).click()
    await expect(page.getByRole("heading", { name: "First quiet article" })).toBeVisible()

    const layout = page.locator(".reader-workspace-layout")
    const sources = page.getByRole("navigation", { name: "Sources" })
    const queue = page.getByRole("region", { name: "Entry queue" })
    const queuePanel = page.locator(".reader-immersive-queue-panel")
    await page.getByRole("button", { name: "Enter immersive reading" }).click()
    await expect(layout).toHaveClass(/reader-workspace-immersive/u)
    await expect(sources).toBeHidden()
    await expect(queue).toBeHidden()
    await expect(page.getByRole("article")).toBeVisible()

    await page.locator(".reader-immersive-sources-edge").hover()
    await expect(sources).toBeVisible()
    await page.mouse.move(640, 400)
    await expect(sources).toBeHidden()

    await page.keyboard.press("]")
    await expect(queue).toBeVisible()
    await expect(queuePanel).toHaveAttribute("data-keyboard-open", "true")
    await expect.poll(() => queue.evaluate((node) => node.contains(document.activeElement))).toBe(true)
    await page.keyboard.press("Escape")
    await expect(queuePanel).toHaveAttribute("data-hover-suppressed", "true")
    await expect(queue).toBeHidden()
    await expect(layout).toHaveClass(/reader-workspace-immersive/u)
    await page.keyboard.press("Escape")
    await expect(layout).not.toHaveClass(/reader-workspace-immersive/u)
    if (testInfo.project.name === "reader-1280x800") {
      await expect(sources).toBeVisible()
    } else {
      await expect(sources).toBeHidden()
    }
    await expect(queue).toBeVisible()
  } finally {
    await immersiveServer.stop()
  }
})

test("Reader source quick mark-read uses a fresh snapshot despite a stale zero count", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "reader-1280x800",
    "The source-row quick action is exercised once with a fine pointer.",
  )
  const quickReadServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    const subscription = fixture.organization.subscriptions.find(
      (item) => item.feedId === readerIds.feedA,
    )
    if (!subscription) throw new Error("Reader fixture is missing Quiet Web")
    subscription.unreadCount = 0
    await completeSetup(page, quickReadServer, createCredentials())

    const sources = page.getByRole("navigation", { name: "Sources" })
    await expect(sources.locator(".reader-source-tree")).toHaveAttribute(
      "aria-busy",
      "false",
    )
    await sources.getByRole("treeitem", { name: /Quiet Web/u }).hover()
    const quickMarkRead = sources.getByRole("button", {
      name: "Mark all from Quiet Web read",
    })
    await expect(quickMarkRead).toBeEnabled()
    await quickMarkRead.click()

    const dialog = page.getByRole("alertdialog", { name: "Mark “Quiet Web” read?" })
    await dialog.getByRole("button", { name: "Mark all read" }).click()
    await expect.poll(() => fixture.markReadCalls.length).toBe(1)
    expect(fixture.markReadCalls[0]).toMatchObject({
      body: { snapshotGeneration: 1, feedId: readerIds.feedA },
    })
    await expect(dialog).not.toBeVisible()
  } finally {
    await quickReadServer.stop()
  }
})

test("Reader reload restores IndexedDB rows before background reconciliation", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "reader-1280x800",
    "The real browser cache lifecycle is exercised once in the wide Reader project.",
  )
  const cacheServer = await startProductionServer()
  let releaseNetwork: () => void = () => undefined
  try {
    const fixture = await installReaderApiFixture(page)
    await completeSetup(page, cacheServer, createCredentials())
    await expect(readerRow(page, readerIds.firstEntry)).toBeVisible()
    await expect.poll(async () => Boolean(await activeReaderCacheRecord(page))).toBe(true)

    let release!: () => void
    const networkGate = new Promise<void>((resolve) => { release = resolve })
    releaseNetwork = release
    let delayedRequests = 0
    await page.route(
      /\/api\/v1\/(?:categories|subscriptions|entries)(?:[/?]|$)/u,
      async (route) => {
        if (route.request().method() !== "GET") return route.fallback()
        delayedRequests += 1
        await networkGate
        await route.fallback()
      },
    )
    const entryListCallsBeforeReload = fixture.entryLists.length

    await page.reload({ waitUntil: "domcontentloaded" })

    await expect.poll(() => delayedRequests).toBeGreaterThan(0)
    await expect(readerRow(page, readerIds.firstEntry)).toBeVisible()
    await expect(page.getByRole("region", { name: "Entry queue" })).toHaveAttribute(
      "aria-busy",
      "false",
    )
    await expect(page.locator(".reader-skeletons")).toHaveCount(0)

    releaseNetwork()
    await expect.poll(() => fixture.entryLists.length).toBeGreaterThan(
      entryListCallsBeforeReload,
    )
  } finally {
    releaseNetwork()
    await cacheServer.stop()
  }
})

test("Expanded source tree keeps hover distinct and reaches the final feed", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "reader-1280x800",
    "The constrained desktop source pane is exercised once in the wide project.",
  )
  const overflowServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    const overflowCount = 18
    for (let index = 0; index < overflowCount; index += 1) {
      const suffix = (600 + index).toString(16).padStart(12, "0")
      const categoryId = `00000000-0000-4000-8000-${suffix}`
      const feedId = `00000000-0000-4000-9000-${suffix}`
      const subscriptionId = `00000000-0000-4000-a000-${suffix}`
      fixture.organization.categories.push({
        categoryId,
        title: `Overflow category ${String(index + 1).padStart(2, "0")}`,
        position: (index + 2) * 1024,
      })
      fixture.organization.subscriptions.push({
        subscriptionId,
        feedId,
        categoryId,
        titleOverride: null,
        position: 0,
        title: `Overflow feed ${String(index + 1).padStart(2, "0")}`,
        feedUrl: `https://overflow-${index + 1}.example/feed.xml`,
        siteUrl: `https://overflow-${index + 1}.example/`,
        unreadCount: index + 1,
        refresh: null,
      })
    }

    await completeSetup(page, overflowServer, createCredentials())
    const sources = page.getByRole("navigation", { name: "Sources" })
    const tree = sources.locator(".reader-source-list > [role='tree']")
    await expect.poll(() => tree.evaluate((element) => element.scrollHeight > element.clientHeight))
      .toBe(true)

    await sources.getByRole("button", { name: "Rust Dispatch", exact: true }).click()
    const selectedRow = sources
      .getByRole("treeitem", { name: /Rust Dispatch/u })
      .locator(":scope > div:last-of-type > div")
    const hoveredRow = sources
      .getByRole("treeitem", { name: /Engineering/u })
      .locator(":scope > div:last-of-type > div")
    await hoveredRow.hover()
    const [selectedStyle, hoverStyle] = await Promise.all([
      selectedRow.evaluate((element) => {
        const style = getComputedStyle(element)
        return { background: style.backgroundColor, shadow: style.boxShadow }
      }),
      hoveredRow.evaluate((element) => {
        const style = getComputedStyle(element)
        return { background: style.backgroundColor, shadow: style.boxShadow }
      }),
    ])
    expect(hoverStyle.background).not.toBe(selectedStyle.background)
    expect(selectedStyle.shadow).not.toBe("none")
    expect(hoverStyle.shadow).not.toBe("none")

    const queueRows = page.locator(".reader-entry-item")
    await queueRows.nth(0).locator(":scope > button").click()
    await queueRows.nth(1).hover()
    const [selectedEntryStyle, hoverEntryStyle] = await Promise.all([
      queueRows.nth(0).evaluate((element) => {
        const style = getComputedStyle(element)
        return { background: style.backgroundColor, shadow: style.boxShadow }
      }),
      queueRows.nth(1).evaluate((element) => {
        const style = getComputedStyle(element)
        return { background: style.backgroundColor, shadow: style.boxShadow }
      }),
    ])
    expect(hoverEntryStyle.background).not.toBe(selectedEntryStyle.background)
    expect(selectedEntryStyle.shadow).not.toBe("none")
    expect(hoverEntryStyle.shadow).not.toBe("none")

    const finalFeed = sources.getByRole("button", {
      name: "Overflow feed 18",
      exact: true,
    })
    await tree.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(finalFeed).toBeInViewport()
    await finalFeed.click()
    await expect(page).toHaveURL(/\/reader\/feed\/00000000-0000-4000-9000-/u)
  } finally {
    await overflowServer.stop()
  }
})

async function activeReaderCacheRecord(page: Page): Promise<unknown> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open("raindrop-reader-cache", 2)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const database = open.result
      const transaction = database.transaction("snapshots", "readonly")
      const read = transaction.objectStore("snapshots").get("active")
      read.onsuccess = () => resolve(read.result ?? null)
      read.onerror = () => reject(read.error)
      transaction.oncomplete = () => database.close()
      transaction.onabort = () => {
        database.close()
        reject(transaction.error)
      }
    }
  }))
}

test("Reader lists respect every layout density", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "reader-1280x800",
    "Reader density is measured once with a fine pointer in the wide project.",
  )
  const densityServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    await completeSetup(page, densityServer, createCredentials())
    const sources = page.getByRole("navigation", { name: "Sources" })
    const tree = sources.locator(".reader-source-list")
    const feedRow = sources.locator(
      `[data-tree-id="feed:${readerIds.feedB}"] > div:last-of-type > div`,
    )
    const icon = feedRow.locator(".reader-source-icon")
    const entryRow = page.locator(".reader-entry-item").first()

    for (const [layoutDensity, density, rowBlockSize, iconSize, entryBlockSize] of [
      ["COMPACT", "compact", 28, 14, 64],
      ["BALANCED", "balanced", 36, 16, 76],
      ["SPACIOUS", "spacious", 44, 18, 88],
    ] as const) {
      fixture.preferences.setCurrent({
        ...fixture.preferences.current(),
        layoutDensity,
      })
      await page.evaluate(() => localStorage.clear())
      await page.reload({ waitUntil: "domcontentloaded" })
      await expect(tree).toHaveAttribute("data-density", density)
      await expect.poll(async () => ({
        rowBlockSize: Math.round(
          await feedRow.evaluate((element) => element.getBoundingClientRect().height),
        ),
        iconSize: Math.round(
          await icon.evaluate((element) => element.getBoundingClientRect().width),
        ),
        entryBlockSize: Math.round(
          await entryRow.evaluate((element) => element.getBoundingClientRect().height),
        ),
      })).toEqual({ rowBlockSize, iconSize, entryBlockSize })
    }
  } finally {
    await densityServer.stop()
  }
})

test("Reader refresh observability", async ({ page }, testInfo) => {
  testInfo.setTimeout(60_000)
  const refreshServer = await startProductionServer()
  try {
    const fixture = await installReaderApiFixture(page)
    switch (testInfo.project.name) {
      case "reader-900x800":
        fixture.organization.setRefreshState(readerIds.subscriptionA, "DEGRADED")
        break
      case "reader-390x844":
        fixture.organization.setRefreshState(readerIds.subscriptionA, "BACKING_OFF")
        break
      case "reader-360x800":
        fixture.organization.setRefreshState(readerIds.subscriptionA, "ERROR")
        break
    }
    await completeSetup(page, refreshServer, createCredentials())
    const sources = await selectQuietWebAndShowSources(page, refreshServer.baseURL)
    const sourceOverlay = page.getByRole("dialog", { name: "Sources" })
    const isSourceOverlay = await sourceOverlay.isVisible()
    if (isSourceOverlay) {
      await page.keyboard.press("Escape")
      await expect(sourceOverlay).not.toBeVisible()
    }
    const queueMenu = page.getByRole("button", { name: "Queue menu" })
    await expectTouchTarget(queueMenu)
    await queueMenu.click()
    const refreshItem = page.getByRole("menuitem", { name: "Refresh Quiet Web" })
    await expect(refreshItem).toBeVisible()
    if (testInfo.project.use.hasTouch) await expectTouchTarget(refreshItem)
    if (testInfo.project.name === "reader-1280x800") await refreshItem.click()
    else await page.keyboard.press("Escape")
    if (isSourceOverlay) await page.getByRole("button", { name: "Open sources" }).click()
    const refresh = sources.locator(".reader-refresh-ready")
    const refreshStatus = refresh.getByRole("status")
    const refreshSummary = refresh.locator("summary")
    await expect(refresh).toHaveJSProperty("open", false)
    const initialSummaryBounds = await refreshSummary.boundingBox()

    switch (testInfo.project.name) {
      case "reader-1280x800":
        await expect(refreshStatus).toHaveText("Queued for refresh")
        await expect(refresh.getByText("Waiting for a refresh worker.")).toBeHidden()
        await queueMenu.click()
        await expect(refreshItem).toHaveAttribute("aria-disabled", "true")
        await page.keyboard.press("Escape")
        await refreshSummary.click()
        await expect(refresh.getByText("Waiting for a refresh worker.")).toBeVisible()
        await expect(refresh.getByText("Fetching and processing feed updates.")).toBeVisible({
          timeout: 3_000,
        })
        await expect(refreshStatus).toHaveText("Refresh complete", {
          timeout: 3_000,
        })
        await expect(refresh.getByText(/Last successful refresh:/)).toBeVisible()
        break
      case "reader-900x800":
        await expect(refreshStatus).toHaveText("Refresh completed with skipped entries")
        await expect(refresh.getByText("2 duplicate entries were ignored.")).toBeHidden()
        await refreshSummary.click()
        await expect(refresh.getByText("2 duplicate entries were ignored.")).toBeVisible()
        break
      case "reader-390x844":
        await expect(refreshStatus).toHaveText("Refresh cooling down")
        await expect(refresh.getByText(/Next attempt after/)).toBeHidden()
        await refreshSummary.click()
        await expect(refresh.getByText(/Next attempt after/)).toBeVisible()
        break
      case "reader-360x800":
        await expect(refreshStatus).toHaveText("Refresh failed")
        await expect(refresh.getByText(/Last successful refresh:/)).toBeHidden()
        await refreshSummary.click()
        await expect(refresh.getByText(/Last successful refresh:/)).toBeVisible()
        break
      default:
        throw new Error(`unexpected Reader project ${testInfo.project.name}`)
    }
    const finalSummaryBounds = await refreshSummary.boundingBox()
    expect(initialSummaryBounds).not.toBeNull()
    expect(finalSummaryBounds).not.toBeNull()
    expect(Math.abs(finalSummaryBounds!.height - initialSummaryBounds!.height)).toBeLessThanOrEqual(1)
    await expect(refresh.getByRole("alert")).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  } finally {
    await refreshServer.stop()
  }
})

test("Selected text translation waits for an explicit floating action", async ({
  page,
}, testInfo) => {
  test.skip(
    !["reader-1280x800", "reader-390x844"].includes(testInfo.project.name),
    "Selection translation is exercised once per pointer family.",
  )
  const selectionServer = await startProductionServer()
  try {
    const translation = await installSelectionTranslationFixture(page)
    await installReaderApiFixture(page)
    await completeSetup(page, selectionServer, createCredentials())
    await readerRowButton(page, readerIds.firstEntry).click()
    await expect(page.getByRole("heading", { name: "First quiet article" })).toBeVisible()

    const paragraph = page.locator(".reader-article-body p").first()
    const selectionPoint = await paragraph.evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      const selection = document.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      const rectangle = range.getBoundingClientRect()
      return { clientX: rectangle.right, clientY: rectangle.bottom }
    })
    await paragraph.dispatchEvent("pointerup", {
      bubbles: true,
      ...selectionPoint,
      pointerType: testInfo.project.name.includes("390") ? "touch" : "mouse",
    })

    const action = page.getByRole("button", {
      name: "Look up or translate selected text",
    })
    await expect(action).toBeVisible()
    expect(translation.requests).toEqual([])
    const contextMenuWasPrevented = await paragraph.evaluate((element) => {
      const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true })
      element.dispatchEvent(event)
      return event.defaultPrevented
    })
    expect(contextMenuWasPrevented).toBe(false)
    if (testInfo.project.name === "reader-390x844") {
      await expect.poll(async () => {
        const box = await action.boundingBox()
        // Wait for the entrance and round off floating-point noise from the transform.
        return box ? Math.round(Math.min(box.width, box.height) * 100) / 100 : 0
      }).toBeGreaterThanOrEqual(44)
    }

    await action.click()
    const dialog = page.getByRole("dialog", { name: "Selected text translation" })
    const popover = dialog.locator("xpath=ancestor::*[@popover][1]")
    await expect
      .poll(() => popover.evaluate((element) => element.matches(":popover-open")))
      .toBe(true)
    await expect(dialog).toBeVisible()
    if (testInfo.project.name === "reader-390x844") {
      const viewport = page.viewportSize()
      const box = await popover.boundingBox()
      expect(box?.x ?? 0).toBeGreaterThanOrEqual(16)
      expect(
        (viewport?.width ?? 0) - ((box?.x ?? 0) + (box?.width ?? 0)),
      ).toBeGreaterThanOrEqual(16)
    }
    await expect(dialog.getByText("确定性阅读条目 1", { exact: true })).toBeVisible()
    expect(translation.requests).toEqual(["Deterministic Reader entry 1"])
    expect(translation.hasCsrf).toBe(true)
  } finally {
    await selectionServer.stop()
  }
})

test("DeepLX article translation renders progressive segments", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "reader-1280x800",
    "Progressive article rendering is exercised once in the wide Reader project.",
  )
  const progressiveServer = await startProductionServer()
  try {
    await installSelectionTranslationFixture(page)
    await installReaderApiFixture(page)
    await installProgressiveArticleTranslationStream(page)
    await completeSetup(page, progressiveServer, createCredentials())
    await readerRowButton(page, readerIds.firstEntry).click()
    await expect(page.getByRole("heading", { name: "First quiet article" })).toBeVisible()

    await page.getByRole("button", { name: "Translate article" }).click()
    await expect(page.getByText("确定性阅读条目 1", { exact: true })).toBeVisible()
    await expect(page.getByText("Translating 1/2", { exact: true })).toBeVisible()
    await expect(page.getByText("可滚动段落 1", { exact: true })).not.toBeVisible()
    await expect(page.getByText("可滚动段落 1", { exact: true })).toBeVisible()
    await expect(page.getByText("Translated by DeepLX", { exact: true })).toBeVisible()
  } finally {
    await progressiveServer.stop()
  }
})

async function verifyWide(page: Page, fixture: ReaderApiFixture): Promise<void> {
  await expect(page.getByRole("navigation", { name: "Sources" })).toBeVisible()
  await expect(page.getByRole("region", { name: "Entry queue" })).toBeVisible()
  await expect(page.getByRole("complementary", { name: "Article" })).toBeVisible()
  await expect(page.getByRole("group", { name: "Queue shortcuts" })).toBeHidden()
  await page.getByRole("button", { name: "Queue menu" }).click()
  await page.getByRole("menuitem", { name: "Queue shortcuts" }).click()
  for (const key of ["J", "K", "N", "P"]) {
    await expect(page.getByRole("img", { name: key, exact: true })).toBeVisible()
  }
  await verifyWideUnreadSourceHotkeys(page, server.baseURL)

  await page.keyboard.press("n")
  await expect(readerRow(page, readerIds.firstEntry)).toHaveAttribute("data-cursor", "true")
  await expect(readerRow(page, readerIds.firstEntry)).not.toHaveAttribute("aria-current")
  await expect(readerRowButton(page, readerIds.firstEntry)).toBeFocused()
  await expect.poll(() => readerRow(page, readerIds.firstEntry).evaluate((element) => {
    const style = getComputedStyle(element)
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth }
  })).toEqual({ outlineStyle: "solid", outlineWidth: "2px" })
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread`)
  expect(fixture.patches).toHaveLength(0)

  await page.keyboard.press("j")
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread/entry/${readerIds.secondEntry}`)
  await expect(page.getByRole("heading", { name: "Second quiet article" })).toBeVisible()
  await expect(readerRow(page, readerIds.secondEntry)).toHaveAttribute("aria-current", "true")
  await expect(readerRow(page, readerIds.secondEntry)).not.toHaveAttribute("aria-selected")
  for (const key of ["M", "S"]) {
    await expect(page.getByRole("img", { name: key, exact: true })).toBeVisible()
  }
  await expect.poll(() => fixture.entryState(readerIds.secondEntry).isRead).toBe(true)
  await page.keyboard.press("k")
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread/entry/${readerIds.firstEntry}`)
  await page.goBack()
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread`)

  await page.keyboard.press("m")
  await page.keyboard.press("s")
  await expect.poll(() => fixture.entryState(readerIds.firstEntry)).toEqual({
    entryId: readerIds.firstEntry,
    isRead: false,
    isStarred: true,
  })

  await page.getByRole("button", { name: "Manage subscriptions" }).click()
  const addDialog = page.getByRole("dialog", { name: "Manage subscriptions" })
  await expect(addDialog).toBeVisible()
  for (const button of [
    addDialog.getByRole("button", { name: "Continue" }),
    addDialog.getByRole("button", { name: "Close" }),
  ]) {
    await expect.poll(() => button.evaluate((element) => getComputedStyle(element).boxShadow))
      .not.toBe("none")
  }
  const beforeDialog = { url: page.url(), patches: fixture.patches.length }
  await addDialog.getByRole("button", { name: "Close" }).focus()
  await page.keyboard.press("j")
  await page.keyboard.press("m")
  expect({ url: page.url(), patches: fixture.patches.length }).toEqual(beforeDialog)
  await addDialog.getByRole("button", { name: "Close" }).click()

  await readerRowButton(page, readerIds.firstEntry).click()
  await expect.poll(() => fixture.entryState(readerIds.firstEntry).isRead).toBe(true)
  const articleUrl = page.url()
  const queue = page.getByTestId("entry-queue-scroll")
  await setScrollTop(queue, 260)
  const pending = page.locator(".reader-queue-update-notice")
  const initialNoticeBounds = await pending.boundingBox()
  fixture.discoverPending()
  await page.getByRole("button", { name: "Reload stored entries" }).click()
  await expect(pending.getByRole("status").filter({ hasText: "1 new entries available" })).toBeVisible()
  const pendingNoticeBounds = await pending.boundingBox()
  expect(initialNoticeBounds).not.toBeNull()
  expect(pendingNoticeBounds).not.toBeNull()
  expect(Math.abs(pendingNoticeBounds!.height - initialNoticeBounds!.height)).toBeLessThanOrEqual(1)
  await pending.getByRole("button", { name: "Show 1 new entries" }).click()
  await expect(page).toHaveURL(articleUrl)
  await expectScrollTop(queue, 0)
  await expect(readerRow(page, readerIds.pendingEntry)).toHaveAttribute("data-cursor", "true")
  await expect(readerRowButton(page, readerIds.pendingEntry)).toBeFocused()

  const article = page.getByRole("article")
  const articlePlane = page.locator(".reader-article-plane")
  await readerRowButton(page, readerIds.firstEntry).click()
  await setScrollTop(article, 320)
  await expect(articlePlane).toHaveAttribute("data-article-scrolled", "true")
  await expect.poll(() => articlePlane.evaluate((element) => ({
    progress: Number.parseFloat(
      getComputedStyle(element).getPropertyValue("--reader-article-progress"),
    ),
    shadowOpacity: getComputedStyle(
      element.querySelector(".reader-article-toolbar")!,
      "::after",
    ).opacity,
  }))).toEqual({
    progress: expect.any(Number),
    shadowOpacity: "0.34",
  })
  expect(
    await articlePlane.evaluate((element) => Number.parseFloat(
      getComputedStyle(element).getPropertyValue("--reader-article-progress"),
    )),
  ).toBeGreaterThan(0)
  await readerRowButton(page, readerIds.secondEntry).click()
  await expectScrollTop(article, 0)
  await expect(articlePlane).not.toHaveAttribute("data-article-scrolled")
  await setScrollTop(article, 180)
  await readerRowButton(page, readerIds.firstEntry).click()
  await expectScrollTop(article, 320)
  await verifyWideCategoryWorkflow(page, fixture, server.baseURL)
  const managementDialog = page.getByRole("dialog", { name: "Manage subscriptions" })
  await managementDialog.getByRole("button", { name: "Close" }).click()
  await expect(managementDialog).not.toBeVisible()
  await readerRowButton(page, readerIds.fourthEntry).click()
  await expect(page.getByRole("heading", { name: "Fixture entry 04" })).toBeVisible()
  await verifyWidePreferences(page, fixture)
  await expectNoHorizontalOverflow(page)
}

async function selectQuietWebAndShowSources(page: Page, baseURL: string) {
  const navigation = page.getByRole("navigation", { name: "Sources" })
  if (await navigation.count()) {
    await navigation.getByRole("button", { name: "Quiet Web", exact: true }).click()
    await expect(page).toHaveURL(`${baseURL}/reader/feed/${readerIds.feedA}`)
    return navigation
  }

  const openSources = page.getByRole("button", { name: "Open sources" })
  await openSources.click()
  let sources = page.getByRole("dialog", { name: "Sources" })
  await sources.getByRole("button", { name: "Quiet Web", exact: true }).click()
  await expect(page).toHaveURL(`${baseURL}/reader/feed/${readerIds.feedA}`)
  await openSources.click()
  sources = page.getByRole("dialog", { name: "Sources" })
  await expect(sources).toBeVisible()
  return sources
}

async function expectTouchTarget(locator: ReturnType<Page["getByRole"]>): Promise<void> {
  await expect.poll(async () => (await locator.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(44)
  await expect.poll(async () => (await locator.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
}

async function installSelectionTranslationFixture(page: Page): Promise<{
  requests: string[]
  hasCsrf: boolean
}> {
  const state = { requests: [] as string[], hasCsrf: false }
  await page.route("**/api/v3/plugins/translation**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === "/api/v3/plugins/translation" && request.method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          engine: "DEEPLX",
          displayMode: "BILINGUAL",
          isEnabled: true,
          defaultTargetLocale: "zh-CN",
          openAi: {
            providerId: null,
            maxOutputTokens: 2048,
            profile: "GENERAL",
            customSystemPrompt: null,
            customPrompt: null,
          },
          deepLx: {
            displayName: "DeepLX",
            description: null,
            baseUrl: null,
            isProgressive: true,
            hasApiKey: false,
          },
          revision: 1,
        }),
      })
      return
    }
    if (url.pathname === "/api/v3/plugins/translation/lookup" && request.method() === "POST") {
      const body = request.postDataJSON() as { text: string }
      state.requests.push(body.text)
      state.hasCsrf = Boolean(request.headers()["x-csrf-token"])
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          query: body.text,
          translation: "确定性阅读条目 1",
          definition: "用于验证选区查词的确定性结果。",
          examples: [],
          providerLabel: "DeepLX",
          detectedSourceLocale: "en",
          targetLocale: "zh-CN",
        }),
      })
      return
    }
    throw new Error(`unexpected Translation request: ${request.method()} ${url.pathname}`)
  })
  return state
}

async function installProgressiveArticleTranslationStream(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
      if (!url.endsWith("/translate/progressive")) return originalFetch(input, init)
      const encoder = new TextEncoder()
      const event = (kind: string, patch: Record<string, unknown>) =>
        `${JSON.stringify({
          kind,
          title: null,
          segment: null,
          providerLabel: null,
          detectedSourceLocale: null,
          targetLocale: null,
          completedSegments: 0,
          totalSegments: 0,
          error: null,
          ...patch,
        })}\n`
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode([
              event("STARTED", { targetLocale: "zh-CN", totalSegments: 2 }),
              event("TITLE", {
                title: "安静的第一篇文章",
                providerLabel: "DeepLX",
                detectedSourceLocale: "en",
                targetLocale: "zh-CN",
                totalSegments: 2,
              }),
              event("SEGMENT", {
                segment: {
                  index: 0,
                  originalText: "Deterministic Reader entry 1",
                  translatedText: "确定性阅读条目 1",
                },
                completedSegments: 1,
                totalSegments: 2,
              }),
            ].join("")))
            window.setTimeout(() => {
              controller.enqueue(encoder.encode([
                event("SEGMENT", {
                  segment: {
                    index: 1,
                    originalText: "Scrollable paragraph 1",
                    translatedText: "可滚动段落 1",
                  },
                  completedSegments: 2,
                  totalSegments: 2,
                }),
                event("COMPLETED", {
                  completedSegments: 2,
                  totalSegments: 2,
                }),
              ].join("")))
              controller.close()
            }, 1_500)
          },
        }),
        {
          status: 200,
          headers: { "content-type": "application/x-ndjson; charset=utf-8" },
        },
      )
    }
  })
}

async function verifyMedium(page: Page, fixture: ReaderApiFixture): Promise<void> {
  await expect(page.getByRole("navigation", { name: "Sources" })).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Entry queue" })).toBeVisible()
  await expect(page.getByRole("complementary", { name: "Article" })).toBeVisible()
  const menu = page.getByRole("button", { name: "Open sources" })
  await menu.click()
  const sources = page.getByRole("dialog", { name: "Sources" })
  await expect(sources).toBeVisible()
  const before = { url: page.url(), patches: fixture.patches.length }
  await page.keyboard.press("j")
  await page.keyboard.press("m")
  expect({ url: page.url(), patches: fixture.patches.length }).toEqual(before)
  await page.keyboard.press("Escape")
  await expect(sources).not.toBeVisible()
  await expect(menu).toBeFocused()

  await verifyMediumFeedSearchAndMenu(page, fixture, server.baseURL)
  await verifyMediumCategoryFocus(page)
  await verifyMediumPreferencesFocus(page)
  await expectNoHorizontalOverflow(page)
}

async function verifyCompactHistory(
  page: Page,
  fixture: ReaderApiFixture,
): Promise<void> {
  await verifyCompactQueueMenu(page)
  const queue = page.getByTestId("entry-queue-scroll")
  await setScrollTop(queue, 260)
  await readerRow(page, readerIds.fourthEntry).scrollIntoViewIfNeeded()
  const restoredOffset = await queue.evaluate((element) => element.scrollTop)
  await readerRowButton(page, readerIds.fourthEntry).click()
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread/entry/${readerIds.fourthEntry}`)
  await expect(page.getByRole("heading", { name: "Fixture entry 04" })).toBeFocused()
  await page.getByRole("button", { name: "Back to entry queue" }).click()
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread`)
  await expectScrollTop(page.getByTestId("entry-queue-scroll"), restoredOffset)
  await expect(readerRowButton(page, readerIds.fourthEntry)).toBeFocused()
  await page.goForward()
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread/entry/${readerIds.fourthEntry}`)
  await page.goBack()
  await expect(page).toHaveURL(`${server.baseURL}/reader/unread`)
  await verifyCompactCategoryRoute(page, server.baseURL)
  await verifyCompactPreferences(page, fixture, false)
}

async function verifyDirectCompact(
  page: Page,
  fixture: ReaderApiFixture,
): Promise<void> {
  await verifyCompactQueueMenu(page)
  await verifyDirectCompactCategory(page, server.baseURL)
  await verifyCompactPreferences(page, fixture, true)
}

async function verifyHostileDeepLink(page: Page, testInfo: TestInfo): Promise<void> {
  await page.goto(`${server.baseURL}/reader/unread/entry/${readerIds.deepOnlyEntry}`)
  await expect(page.getByRole("heading", { name: "Hostile deep-link article" })).toBeVisible()
  await expect(page.getByRole("article")).toBeVisible()
  await expectHostileContentContained(page)
  if (testInfo.project.name === "reader-360x800") await expectReducedMotion(page)
}

test("AI summary recovers state reads without repeating model generation", async ({ page }, testInfo) => {
  testInfo.setTimeout(45_000)
  const aiServer = await startProductionServer()
  try {
    await installReaderApiFixture(page)
    const providerId = "00000000-0000-4000-8000-000000000902"
    await page.route("**/api/v1/ai/config", (route) => route.fulfill({ json: {
      pluginState: "READY", mcpState: "CONTRACT_READY_TRANSPORT_UNAVAILABLE",
      config: {
        revision: 0, isEnabled: true,
        summary: { enabled: true, providerId, style: "BALANCED", maxOutputTokens: 1024 },
        translation: { enabled: false, providerId, defaultTargetLocale: "zh-CN", maxOutputTokens: 4096 },
      },
    } satisfies AiConfigEnvelope }))
    const jobId = "00000000-0000-4000-8000-000000000401"
    const queued = { jobId, status: "QUEUED", attempts: 0, maxAttempts: 3,
      nextAttemptAt: "2026-07-20T10:00:00Z", lastErrorCode: null,
      createdAt: "2026-07-20T10:00:00Z", startedAt: null, completedAt: null }
    const artifact = { artifactId: "00000000-0000-4000-8000-000000000501",
      kind: "AI_SUMMARY", providerLabel: "Primary model", createdAt: "2026-07-20T10:00:03Z",
      sourceLanguage: "en", summary: "Recovered summary without another generation.",
      bullets: [], conclusion: null }
    let statusReads = 0
    let resultReads = 0
    let generations = 0
    page.on("request", (request) => {
      if (request.method() === "POST" && /\/ai\/(?:jobs|jobs\/[^/]+\/retry)$/u.test(new URL(request.url()).pathname)) generations += 1
    })
    await page.route(`**/api/v1/entries/${readerIds.firstEntry}/ai`, (route) => route.fulfill({ json: {
      availability: "READY", mcpState: "CONTRACT_READY_TRANSPORT_UNAVAILABLE",
      summary: { operation: "SUMMARIZE", state: "QUEUED", job: queued, artifact: null },
      translation: { operation: "TRANSLATE", targetLocale: "zh-CN", state: "IDLE", job: null, artifact: null },
    } }))
    await page.route(`**/api/v1/ai/jobs/${jobId}`, (route) => {
      statusReads += 1
      return statusReads <= 3
        ? route.fulfill({ status: 503, json: { error: { code: "UNAVAILABLE", message: "Temporary read failure" } } })
        : route.fulfill({ json: { ...queued, status: "SUCCEEDED", attempts: 1,
          startedAt: "2026-07-20T10:00:01Z", completedAt: "2026-07-20T10:00:03Z" } })
    })
    await page.route(`**/api/v1/ai/jobs/${jobId}/result`, (route) => {
      resultReads += 1
      return resultReads === 1
        ? route.fulfill({ status: 503, json: { error: { code: "UNAVAILABLE", message: "Temporary result failure" } } })
        : route.fulfill({ json: artifact })
    })
    await completeSetup(page, aiServer, createCredentials())
    await readerRowButton(page, readerIds.firstEntry).click()
    await page.getByRole("button", { name: "Summary", exact: true }).click()
    const sidecar = page.getByRole("region", { name: "AI reading tools" })
    await expect(sidecar.getByRole("button", { name: "Reload status" })).toBeVisible({ timeout: 15_000 })
    expect(statusReads).toBe(3)
    await sidecar.getByRole("button", { name: "Reload status" }).click()
    await expect(sidecar.getByText(artifact.summary)).toBeVisible({ timeout: 10_000 })
    await expect(sidecar.getByText("The AI request did not complete")).toHaveCount(0)
    expect(resultReads).toBe(2)
    expect(generations).toBe(0)
    await expectNoHorizontalOverflow(page)
  } finally {
    await aiServer.stop()
  }
})
