import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { App } from "../../app/App"
import { Providers } from "../../app/Providers"
import { activateLocale } from "../../shared/i18n/i18n"
import { setTestViewport } from "../../test/setup"

const fetchMock = vi.fn<typeof fetch>()

describe("Local authentication", () => {
  beforeEach(() => {
    activateLocale("en")
    localStorage.clear()
    window.history.replaceState(null, "", "/")
    vi.stubGlobal("fetch", fetchMock)
    fetchMock.mockReset()
  })

  afterEach(() => vi.unstubAllGlobals())

  it("focuses missing credentials before sending a login request", async () => {
    const user = userEvent.setup()
    mockLoginBootstrap()
    renderApp()
    const login = await screen.findByLabelText(/Username or email/)
    const password = screen.getByLabelText(/Password/)
    expect(login).toHaveAttribute("autocomplete", "username")
    expect(password).toHaveAttribute("autocomplete", "current-password")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(login).toHaveFocus()
    expect(login).toHaveAttribute("aria-invalid", "true")
    await user.type(login, "reader")
    await user.keyboard("{Enter}")
    expect(password).toHaveFocus()
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/v1/auth/login")).toBe(false)
  })

  it("shows login loading and a stable authentication error", async () => {
    const user = userEvent.setup()
    const loginRequest = deferred<Response>()
    mockLoginBootstrap()
    fetchMock.mockReturnValueOnce(loginRequest.promise)
    renderApp()

    const logo = await screen.findByAltText((text, image) => text === "" && image?.getAttribute("width") === "32")
    expect(logo).toHaveAttribute("aria-hidden", "true")
    await fillLogin(user)
    const submit = screen.getByRole("button", { name: "Sign in" })
    await user.click(submit)
    expect(submit).toBeDisabled()
    expect(submit).toHaveAttribute("aria-busy", "true")

    loginRequest.resolve(
      jsonResponse({ error: { code: "INVALID_CREDENTIALS", message: "Invalid" } }, 401),
    )
    expect(await screen.findByText("Sign-in failed")).toBeVisible()
    expect(screen.getByDisplayValue("reader@example.com")).toBeVisible()
  })

  it("signs in and keeps the CSRF token only in application state", async () => {
    const user = userEvent.setup()
    mockLoginBootstrap()
    fetchMock.mockResolvedValueOnce(jsonResponse(sessionResponse))
    mockReaderWorkspace()
    renderApp()

    await fillLogin(user)
    await user.click(screen.getByRole("button", { name: "Sign in" }))

    expect(await screen.findByRole("heading", { name: "No entries here" })).toBeVisible()
    await waitFor(() => expect(window.location.pathname).toBe("/reader/unread"))
    expect(screen.getByRole("img", { name: "Raindrop" })).toBeVisible()
    expect(screen.queryByText("Raindrop")).not.toBeInTheDocument()
    const storedValues = Array.from(
      { length: localStorage.length },
      (_, index) => localStorage.getItem(localStorage.key(index) ?? ""),
    )
    expect(storedValues).not.toContain(sessionResponse.csrfToken)
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/login",
      expect.objectContaining({ credentials: "same-origin" }),
    )
  })

  it("turns a malformed login success body into the stable error state", async () => {
    const user = userEvent.setup()
    mockLoginBootstrap()
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: null, csrfToken: 42 }))
    renderApp()

    await fillLogin(user)
    await user.click(screen.getByRole("button", { name: "Sign in" }))

    expect(await screen.findByText("Sign-in failed")).toBeVisible()
    expect(screen.queryByText("invalid login response")).not.toBeInTheDocument()
  })

  it.each([
    { width: 360, height: 800, mode: "mobile" },
    { width: 390, height: 844, mode: "mobile" },
    { width: 1280, height: 800, mode: "desktop" },
  ])("exposes logout and exits at $width px", async ({ width, height, mode }) => {
    const user = userEvent.setup()
    setTestViewport(width, height)
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: "READY", version: "0.1.0" }))
      .mockResolvedValueOnce(jsonResponse(sessionResponse))
    mockReaderWorkspace()
    renderApp()

    expect(await screen.findByRole("heading", { name: "No entries here" })).toBeVisible()

    if (mode === "mobile") {
      await user.click(screen.getByRole("button", { name: "Open sources" }))
      const dialog = await screen.findByRole("dialog", { name: "Sources" })
      await user.click(within(dialog).getByRole("button", { name: "Open menu" }))
    } else {
      expect(screen.queryByRole("button", { name: "Open sources" })).not.toBeInTheDocument()
      await user.click(screen.getByRole("button", { name: "Open menu" }))
    }
    await user.click(
      await screen.findByRole("menuitem", { name: "Sign out", hidden: true }),
    )

    expect(await screen.findByRole("heading", { name: "Sign in to Raindrop" })).toBeVisible()
    await waitFor(() => expect(window.location.pathname).toBe("/login"))
    const [path, init] = fetchMock.mock.calls.at(-1) ?? []
    expect(path).toBe("/api/v1/auth/logout")
    expect(new Headers(init?.headers).get("x-csrf-token")).toBe(sessionResponse.csrfToken)
  })

  it("exposes 44px login fields, locale choices, and submit at 360x800", async () => {
    setTestViewport(360, 800)
    mockLoginBootstrap(false)
    renderApp()

    const identifier = await screen.findByLabelText(/Username or email/)
    expect(identifier.parentElement).toHaveStyle({ minHeight: "44px" })
    expect(screen.getByLabelText(/Password/).parentElement).toHaveStyle({ minHeight: "44px" })
    expect(screen.getByRole("radiogroup", { name: "Language" })).toHaveStyle({
      "--size-element-md": "48px",
    })
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveStyle({ minHeight: "44px" })
  })

  it("closes the mobile menu before showing a logout failure", async () => {
    const user = userEvent.setup()
    const logoutRequest = deferred<Response>()
    setTestViewport(390, 844)
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: "READY", version: "0.1.0" }))
      .mockResolvedValueOnce(jsonResponse(sessionResponse))
    mockReaderWorkspace(logoutRequest.promise)
    renderApp()

    expect(await screen.findByRole("heading", { name: "No entries here" })).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Open sources" }))
    const dialog = await screen.findByRole("dialog", { name: "Sources" })
    await user.click(within(dialog).getByRole("button", { name: "Open menu" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Sign out", hidden: true }),
    )

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Sources" })).not.toBeInTheDocument()
    })
    logoutRequest.resolve(
      jsonResponse({ error: { code: "REQUEST_FAILED", message: "Request failed" } }, 500),
    )
    expect(await screen.findByText("Raindrop could not sign you out. Try again.")).toBeVisible()
  })
})

function renderApp() {
  render(<Providers><App /></Providers>)
}

function mockLoginBootstrap(resetViewport = true) {
  if (resetViewport) setTestViewport(1280, 800)
  fetchMock
    .mockResolvedValueOnce(jsonResponse({ status: "READY", version: "0.1.0" }))
    .mockResolvedValueOnce(jsonResponse({ error: { code: "AUTHENTICATION_REQUIRED" } }, 401))
}

function mockReaderWorkspace(
  logoutResponse: Response | Promise<Response> = new Response(null, { status: 204 }),
) {
  fetchMock.mockImplementation((input) => {
    const path = String(input)
    if (path === "/api/v1/categories") {
      return Promise.resolve(jsonResponse({ ownerUserId: sessionResponse.user.id, items: [] }))
    }
    if (path.startsWith("/api/v1/subscriptions")) {
      return Promise.resolve(jsonResponse({
        ownerUserId: sessionResponse.user.id,
        items: [],
        nextCursor: null,
      }))
    }
    if (path.startsWith("/api/v1/entries")) {
      return Promise.resolve(
        jsonResponse({
          ownerUserId: sessionResponse.user.id,
          items: [],
          nextCursor: null,
          snapshotGeneration: 1,
        }),
      )
    }
    if (path === "/api/v2/preferences") {
      return Promise.resolve(
        jsonResponse({
          locale: "en",
          themeMode: "SYSTEM",
          layoutDensity: "BALANCED",
          readingFontScale: 100,
          readingFontFamily: "SERIF",
          readingColorScheme: "AUTO",
          interfaceBlur: true,
          interfaceShadows: true,
          linkOpenMode: "NEW_TAB",
        }),
      )
    }
    if (path === "/api/v1/ai/providers") {
      return Promise.resolve(
        jsonResponse({ keyringStatus: "AVAILABLE", items: [] }),
      )
    }
    if (path === "/api/v1/ai/config") {
      return Promise.resolve(
        jsonResponse({
          pluginState: "READY",
          mcpState: "CONTRACT_READY_TRANSPORT_UNAVAILABLE",
          config: null,
        }),
      )
    }
    if (path === "/api/v1/auth/logout") return Promise.resolve(logoutResponse)
    return Promise.reject(new Error(`Unexpected Reader request: ${path}`))
  })
}

async function fillLogin(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText(/Username or email/), "reader@example.com")
  await user.type(screen.getByLabelText(/Password/), "correct horse battery staple")
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

const sessionResponse = {
  user: {
    id: "98d3278e-b1bf-4eca-8158-e55c226f9965",
    username: "Reader",
    email: "reader@example.com",
    isDisabled: false,
    roles: ["ADMIN", "USER"],
  },
  csrfToken: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  expiresAt: "2026-08-15T08:00:00Z",
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}
