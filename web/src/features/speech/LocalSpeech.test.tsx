import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { Providers } from "../../app/Providers"
import { activateLocale } from "../../shared/i18n/i18n"
import { LocalSpeech } from "./LocalSpeech"

afterEach(() => vi.unstubAllGlobals())

it.each(["model", "voice"])("confirms %s deletion in the app", async (kind) => {
  activateLocale("en")
  const user = userEvent.setup()
  const select = vi.fn()
  const model = kind === "model"
  const fetchMock = vi.fn(async () =>
    Response.json({
      admin: true,
      runtime: true,
      stock: ["mei"],
      models: model ? [{ id: "suqing", installed: true, size: 100 }] : [],
      voices: model ? [] : [{ id: "custom", name: "My voice" }],
    }),
  )
  vi.stubGlobal("fetch", fetchMock)
  render(
    <Providers>
      <LocalSpeech
        csrf="csrf"
        neu={!model}
        voice={model ? "suqing" : "custom"}
        select={select}
        busy={false}
        ready={vi.fn()}
        managing={vi.fn()}
      />
    </Providers>,
  )
  const remove = await screen.findByRole("button", { name: "Delete" })
  await user.click(remove)
  const dialog = await screen.findByRole("alertdialog")
  expect(dialog).toHaveTextContent(model ? "苏晴" : "My voice")
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await user.click(remove)
  await user.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    }),
  )
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining(model ? "/models/suqing" : "/voices/custom"),
    expect.objectContaining(
      model ? { body: JSON.stringify({ remove: true }) } : { method: "DELETE" },
    ),
  )
  if (!model) expect(select).toHaveBeenCalledWith("mei")
})
