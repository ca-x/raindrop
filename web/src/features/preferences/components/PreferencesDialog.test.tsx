import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"

import { Providers } from "../../../app/Providers"
import { activateLocale } from "../../../shared/i18n/i18n"
import { fakeAiSettingsController } from "../../ai/model/testFixtures"
import type { TranslationSettingsController } from "../../translation/model/useTranslationSettingsController"
import type { UserPreferences } from "../api/preferences.generated"
import { PreferencesDialog } from "./PreferencesDialog"

const preferences: UserPreferences = {
  locale: "en",
  themeMode: "SYSTEM",
  layoutDensity: "BALANCED",
  readingFontScale: 100,
  readingFontFamily: "SERIF",
  readingCustomFontId: null,
  readingColorScheme: "AUTO",
  interfaceBlur: true,
  interfaceShadows: true,
  linkOpenMode: "NEW_TAB",
}

it("edits personal and reading preferences through ASTRYX controls and saves once", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  const onSave = vi.fn().mockResolvedValue(true)
  const onOpenChange = vi.fn()
  renderDialog({ onSave, onOpenChange })
  const dialog = screen.getByRole("dialog", { name: "Settings" })

  await user.click(within(dialog).getByRole("button", { name: /^Appearance/ }))
  await user.click(within(dialog).getByRole("radio", { name: "Dark" }))
  await user.click(within(dialog).getByRole("radio", { name: "Compact" }))
  await user.click(within(dialog).getByRole("button", { name: /^Personal/ }))
  await user.click(within(dialog).getByRole("radio", { name: "中文" }))
  await user.click(within(dialog).getByRole("button", { name: /^Reading/ }))
  await user.click(within(dialog).getByRole("combobox", { name: "Article font" }))
  await user.keyboard("{End}{Enter}")
  const size = within(dialog).getByRole("spinbutton", { name: "Reading size" })
  await user.clear(size)
  await user.type(size, "103")
  await user.tab()
  expect((size as HTMLInputElement).checkValidity()).toBe(true)
  await user.click(within(dialog).getByRole("radio", { name: "Sepia" }))
  await user.click(within(dialog).getByRole("radio", { name: "Current page" }))
  await user.click(within(dialog).getByRole("button", { name: "Save changes" }))

  expect(onSave).toHaveBeenCalledOnce()
  expect(onSave).toHaveBeenCalledWith({
    locale: "zh-CN",
    themeMode: "DARK",
    layoutDensity: "COMPACT",
    readingFontScale: 103,
    readingFontFamily: "SANS",
    readingCustomFontId: null,
    readingColorScheme: "SEPIA",
    interfaceBlur: true,
    interfaceShadows: true,
    linkOpenMode: "CURRENT_TAB",
  })
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
})

it("preserves the draft and inline error when saving fails", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  const onSave = vi.fn().mockResolvedValue(false)
  const { rerender } = renderDialog({ onSave })
  let dialog = screen.getByRole("dialog", { name: "Settings" })
  await user.click(within(dialog).getByRole("button", { name: /^Appearance/ }))
  await user.click(within(dialog).getByRole("radio", { name: "Dark" }))
  await user.click(within(dialog).getByRole("button", { name: "Save changes" }))

  rerender(
    <Providers>
      <PreferencesDialog
        isOpen
        profile={{
          userId: "00000000-0000-4000-8000-000000000001",
          username: "reader",
          displayName: null,
          email: null,
        }}
        preferences={preferences}
        fonts={[]}
        fontLimits={{ maximumCount: 8, maximumBytes: 5 * 1024 * 1024 }}
        isSaving={false}
        isProfileSaving={false}
        isFontMutating={false}
        error="SAVE"
        profileError={null}
        profileFieldErrors={{}}
        onOpenChange={vi.fn()}
        onClearError={vi.fn()}
        onClearProfileError={vi.fn()}
        onSave={onSave}
        onSaveProfile={vi.fn().mockResolvedValue(true)}
        onUploadFont={vi.fn().mockResolvedValue(true)}
        onDeleteFont={vi.fn().mockResolvedValue(true)}
      />
    </Providers>,
  )
  dialog = screen.getByRole("dialog", { name: "Settings" })
  expect(within(dialog).getByText("Preferences could not be saved")).toBeVisible()
  expect(within(dialog).getByRole("radio", { name: "Dark" })).toHaveAttribute(
    "aria-checked",
    "true",
  )
})

it("cancels without saving and uses a viewport-bounded form dialog", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  const onSave = vi.fn()
  const onOpenChange = vi.fn()
  renderDialog({ onSave, onOpenChange })
  const dialog = screen.getByRole("dialog", { name: "Settings" })

  expect(dialog).toHaveClass("reader-preferences-dialog")
  expect(dialog.getAttribute("style")).toContain("100vw - 24px")
  expect(dialog.getAttribute("style")).toContain("100dvh - 16px")
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }))

  expect(onSave).not.toHaveBeenCalled()
  expect(onOpenChange).toHaveBeenCalledWith(false)
})

it("renders the complete settings workflow in Chinese", async () => {
  activateLocale("zh-CN")
  const user = userEvent.setup()
  renderDialog()

  const dialog = screen.getByRole("dialog", { name: "设置" })
  expect(within(dialog).getByText("管理账户、阅读、插件与备份设置。")).toBeVisible()
  await user.click(within(dialog).getByRole("button", { name: /^外观/ }))
  expect(within(dialog).getByRole("radio", { name: "跟随系统" })).toBeVisible()
  expect(within(dialog).getByRole("radio", { name: "均衡" })).toBeVisible()
  expect(within(dialog).getByRole("button", { name: "保存更改" })).toBeVisible()
})

it("uses functional settings descriptions in English", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  renderDialog({
    aiController: fakeAiSettingsController(),
    translationController: fakeTranslationSettingsController(),
  })
  const dialog = screen.getByRole("dialog", { name: "Settings" })

  expect(within(dialog).getByText("Manage account, reading, plugins, and backups.")).toBeVisible()
  expect(within(dialog).getByText("Manage your display name, email, and display language.")).toBeVisible()
  await user.click(within(dialog).getByRole("button", { name: /^Plugins/ }))
  expect(within(dialog).getByText("Manage speech, MCP access, AI providers, summaries, and translation.")).toBeVisible()
  expect(
    within(dialog).getByText(
      "Translate full articles and look up words with OpenAI or DeepLX.",
    ),
  ).toBeVisible()
})

it("keeps subscription transfer out of settings", () => {
  activateLocale("en")
  renderDialog()
  const dialog = screen.getByRole("dialog", { name: "Settings" })

  expect(within(dialog).queryByRole("button", { name: "Subscriptions" })).not.toBeInTheDocument()
  expect(within(dialog).queryByLabelText("OPML file")).not.toBeInTheDocument()
})

it("uses icon-assisted navigation and exposes the current build version", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  renderDialog()
  const dialog = screen.getByRole("dialog", { name: "Settings" })
  const navigation = within(dialog).getByRole("navigation", { name: "Settings sections" })

  expect(navigation.querySelectorAll("svg").length).toBeGreaterThanOrEqual(3)
  const about = within(navigation).getByRole("button", { name: /^About/ })
  within(navigation).getAllByRole("button")[0].focus()
  await user.keyboard("{End}")
  expect(about).toHaveFocus()
  expect(within(dialog).queryByText(`v${__RAINDROP_VERSION__}`)).not.toBeInTheDocument()
  await user.keyboard("{Enter}")
  expect(within(dialog).getByText("Raindrop")).toBeVisible()
  expect(within(dialog).getByText(`v${__RAINDROP_VERSION__}`)).toBeVisible()
})

it("clears a deleted active custom font from the open draft before saving", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  const fontId = "00000000-0000-4000-8000-000000000701"
  const onSave = vi.fn().mockResolvedValue(true)
  const onDeleteFont = vi.fn().mockResolvedValue(true)
  renderDialog({
    initialTab: "reading",
    preferences: { ...preferences, readingCustomFontId: fontId },
    fonts: [{
      fontId,
      displayName: "Reader Serif",
      byteSize: 24_000,
      fileUrl: `/api/v2/preferences/fonts/${fontId}/file`,
    }],
    onSave,
    onDeleteFont,
  })
  const dialog = screen.getByRole("dialog", { name: "Settings" })

  await user.click(
    within(dialog).getByRole("button", { name: "Delete “Reader Serif”" }),
  )
  expect(
    within(dialog).getByRole("button", { name: "Delete “Reader Serif”" }),
  ).not.toHaveTextContent("Reader Serif")
  await user.click(within(dialog).getByRole("button", { name: "Save changes" }))

  expect(onDeleteFont).toHaveBeenCalledWith(fontId)
  expect(onSave).toHaveBeenCalledWith({
    ...preferences,
    readingCustomFontId: null,
  })
})

it.each([
  [false, true], [true, false], [false, false], [true, true],
])("previews independent materials (%s, %s) without changing saved preferences", async (interfaceBlur, interfaceShadows) => {
  activateLocale("en")
  const user = userEvent.setup()
  const onSave = vi.fn().mockResolvedValue(true)
  renderDialog({ initialTab: "appearance", onSave })
  const dialog = screen.getByRole("dialog", { name: "Settings" })
  if (!interfaceBlur) await user.click(within(dialog).getByRole("switch", { name: "Frosted surfaces" }))
  if (!interfaceShadows) await user.click(within(dialog).getByRole("switch", { name: "Soft shadows" }))
  const preview = dialog.querySelector(".reader-appearance-preview")
  expect(preview).toHaveAttribute("data-raindrop-blur", String(interfaceBlur))
  expect(preview).toHaveAttribute("data-raindrop-shadows", String(interfaceShadows))
  expect(document.documentElement).toHaveAttribute("data-raindrop-blur", "true")
  expect(document.documentElement).toHaveAttribute("data-raindrop-shadows", "true")
  expect(onSave).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
  expect(onSave).toHaveBeenCalledWith({ ...preferences, interfaceBlur, interfaceShadows })
})

it("cancels material changes without saving and keeps the appearance draft across sections", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  const onSave = vi.fn()
  renderDialog({ initialTab: "appearance", onSave })
  const dialog = screen.getByRole("dialog", { name: "Settings" })
  await user.click(within(dialog).getByRole("switch", { name: "Frosted surfaces" }))
  await user.click(within(dialog).getByRole("button", { name: /^Reading/ }))
  await user.click(within(dialog).getByRole("radio", { name: "Paper" }))
  expect(dialog.querySelector(".reader-reading-sample")).toHaveAttribute("data-color", "paper")
  await user.click(within(dialog).getByRole("button", { name: /^Appearance/ }))
  expect(within(dialog).getByRole("switch", { name: "Frosted surfaces" })).not.toBeChecked()
  expect(dialog.querySelector(".reader-reading-sample")).toHaveAttribute("data-color", "paper")
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
  expect(onSave).not.toHaveBeenCalled()
})

it("keeps plugin saves separate from the preference controller", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  const onSave = vi.fn().mockResolvedValue(true)
  const saveConfig = vi.fn().mockResolvedValue(true)
  renderDialog({
    onSave,
    aiController: fakeAiSettingsController({ saveConfig }),
    translationController: fakeTranslationSettingsController(),
  })
  const dialog = screen.getByRole("dialog", { name: "Settings" })

  await user.click(within(dialog).getByRole("button", { name: /^Plugins/ }))
  expect(
    within(dialog).getByRole("button", { name: "Settings for AI Provider" }),
  ).toBeVisible()
  expect(
    within(dialog).getByRole("button", { name: "Settings for Translation" }),
  ).toBeVisible()
  const assistant = within(dialog).getByText("AI Assistant").closest("li")
  expect(assistant).not.toBeNull()
  await user.click(
    within(assistant as HTMLElement).getByRole("button", {
      name: "Settings for AI Assistant",
    }),
  )
  await user.click(
    within(dialog).getByRole("switch", { name: "Enable AI reading plugin" }),
  )
  await user.click(
    within(dialog).getByRole("button", { name: "Save AI settings" }),
  )

  expect(saveConfig).toHaveBeenCalledOnce()
  expect(onSave).not.toHaveBeenCalled()
  expect(within(dialog).getByRole("button", { name: "Close" })).toBeVisible()
})

function renderDialog(
  overrides: Partial<React.ComponentProps<typeof PreferencesDialog>> = {},
) {
  const props: React.ComponentProps<typeof PreferencesDialog> = {
    isOpen: true,
    profile: {
      userId: "00000000-0000-4000-8000-000000000001",
      username: "reader",
      displayName: null,
      email: null,
    },
    preferences,
    fonts: [],
    fontLimits: { maximumCount: 8, maximumBytes: 5 * 1024 * 1024 },
    isSaving: false,
    isProfileSaving: false,
    isFontMutating: false,
    error: null,
    profileError: null,
    profileFieldErrors: {},
    onOpenChange: vi.fn(),
    onClearError: vi.fn(),
    onClearProfileError: vi.fn(),
    onSave: vi.fn().mockResolvedValue(true),
    onSaveProfile: vi.fn().mockResolvedValue(true),
    onUploadFont: vi.fn().mockResolvedValue(true),
    onDeleteFont: vi.fn().mockResolvedValue(true),
    ...overrides,
  }
  return render(
    <Providers>
      <PreferencesDialog {...props} />
    </Providers>,
  )
}

function fakeTranslationSettingsController(): TranslationSettingsController {
  return {
    config: {
      engine: "DEEPLX",
      displayMode: "BILINGUAL",
      isEnabled: false,
      defaultTargetLocale: "zh-CN",
      openAi: {
        providerId: null,
        maxOutputTokens: 4096,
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
      revision: null,
    },
    loadStatus: "ready",
    error: null,
    isSaving: false,
    isTesting: false,
    testResult: null,
    load: vi.fn().mockResolvedValue(undefined),
    save: vi.fn().mockResolvedValue(true),
    saveDisplayMode: vi.fn().mockResolvedValue(true),
    test: vi.fn().mockResolvedValue(true),
    clearError: vi.fn(),
    cancel: vi.fn(),
  }
}

it("focuses the first invalid profile field and preserves the draft", async () => {
  activateLocale("en")
  const user = userEvent.setup()
  const onSave = vi.fn()
  const onSaveProfile = vi.fn()
  renderDialog({ onSave, onSaveProfile })
  const dialog = screen.getByRole("dialog", { name: "Settings" })
  const displayName = within(dialog).getByRole("textbox", { name: /^Nickname/u })
  await user.type(displayName, "A".repeat(81))
  await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
  await waitFor(() => expect(displayName).toHaveFocus())
  expect(displayName).toHaveAttribute("aria-invalid", "true")
  expect(displayName).toHaveValue("A".repeat(81))
  expect(onSave).not.toHaveBeenCalled()
  expect(onSaveProfile).not.toHaveBeenCalled()
})
