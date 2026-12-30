import { Banner } from "@astryxdesign/core/Banner"
import { Button } from "@astryxdesign/core/Button"
import { NumberInput } from "@astryxdesign/core/NumberInput"
import { Selector } from "@astryxdesign/core/Selector"
import { Spinner } from "@astryxdesign/core/Spinner"
import { Stack } from "@astryxdesign/core/Stack"
import { Switch } from "@astryxdesign/core/Switch"
import { TextInput } from "@astryxdesign/core/TextInput"
import { TextArea } from "@astryxdesign/core/TextArea"
import { useLingui } from "@lingui/react"
import { useEffect, useRef, useState } from "react"
import {
  configChanged,
  getSpeechConfig,
  putSpeechConfig,
  speechEvents,
  testSpeech,
  type SpeechConfig,
  type Backend,
  type Profile,
  type SpeechDraft,
} from "./api"
import { SpeechPlayback, type PlaybackState } from "./playback"

import { LocalSpeech } from "./LocalSpeech"
import "./speech.css"
const defaults: Record<Backend, Profile> = {
  openai: { model: "tts-1", voice: "alloy", speed: 1 },
  mili: { model: "mili-tts-zh", voice: "suqing", speed: 1 },
  neutts: { model: "neutts-mini-1", voice: "mei", speed: 1 },
}
export const VOICES = [
  ["zh-CN-YunyangNeural", "云扬 · zh-CN-YunyangNeural"],
  ["zh-CN-XiaoxiaoNeural", "晓晓 · zh-CN-XiaoxiaoNeural"],
  ["zh-CN-YunxiNeural", "云希 · zh-CN-YunxiNeural"],
  ["en-US-JennyNeural", "Jenny · en-US-JennyNeural"],
  ...["alloy", "echo", "fable", "onyx", "nova", "shimmer", "coral"].map(
    (voiceId) => [voiceId, `OpenAI · ${voiceId}`],
  ),
]
export function SpeechSettingsPanel({
  csrfToken = "",
}: {
  csrfToken?: string
}) {
  const { i18n } = useLingui()
  const translate = (key: string) => i18n._(`speech.${key}`)
  const [draft, setDraft] = useState<SpeechDraft>()
  const [config, setConfig] = useState<SpeechConfig>()
  const [ready, setReady] = useState(false)
  const [managing, setManaging] = useState(false)
  const cache = useRef<Partial<Record<Backend, SpeechDraft>>>({})
  const [custom, setCustom] = useState(false)
  const [text, setText] = useState("")
  const [error, setError] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [state, setState] = useState<PlaybackState>("idle")
  const [player] = useState(() => new SpeechPlayback(setState))
  const requests = useRef(new AbortController())
  useEffect(() => {
    requests.current = new AbortController()
    const controller = new AbortController()
    void getSpeechConfig(controller.signal)
      .then((config) => {
        if (controller.signal.aborted) return
        setConfig(config)
        setDraft(toDraft(config))
        setCustom(!VOICES.some(([voiceId]) => voiceId === config.voice))
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    const stop = () => {
      controller.abort()
      requests.current.abort()
      player.stop()
    }
    speechEvents.addEventListener("stop", stop)
    return () => {
      stop()
      speechEvents.removeEventListener("stop", stop)
    }
  }, [player])
  const update = (patch: Partial<SpeechDraft>) => {
    setDraft((currentDraft) => currentDraft && { ...currentDraft, ...patch })
    setError(false)
    setSaved(false)
    player.stop()
  }
  const valid = () => {
    if (!draft) return false
    if (draft.backend && draft.backend !== "openai")
      return ready || !draft.isEnabled
    try {
      const url = new URL(draft.baseUrl)
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.pathname.replace(/\/+$/u, "").endsWith("/audio/speech") &&
        !!draft.model.trim() &&
        !!draft.voice.trim() &&
        Number.isFinite(draft.speed) &&
        draft.speed >= 0.25 &&
        draft.speed <= 4
      )
    } catch {
      return false
    }
  }
  if (!draft || !config)
    return error ? (
      <Banner status="error" title={translate("error")} />
    ) : (
      <Spinner label={translate("loading")} />
    )
  const active = config.backend ?? "openai"
  const editing = draft.backend ?? "openai"
  const local = editing !== "openai"
  const switchTo = (backend: Backend) => {
    if (backend === editing) return
    cache.current[editing] = draft
    const profile = config.profiles?.[backend] ?? defaults[backend]
    const next = cache.current[backend] ?? {
      ...toDraft(config),
      backend,
      ...profile,
    }
    setReady(false)
    setCustom(!VOICES.some(([id]) => id === next.voice))
    update({
      ...next,
      isEnabled: draft.isEnabled,
      apiKey: next.apiKey,
      backend,
    })
  }
  const busy =
    managing ||
    saving ||
    state === "loading" ||
    state === "playing" ||
    state === "paused"
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid()) {
          setError(true)
          return
        }
        setSaving(true)
        setError(false)
        setSaved(false)
        void putSpeechConfig(csrfToken, draft, requests.current.signal)
          .then((config) => {
            if (requests.current.signal.aborted) return
            setConfig(config)
            setDraft(toDraft(config))
            cache.current = {}
            setSaved(true)
            configChanged()
          })
          .catch(() => {
            if (!requests.current.signal.aborted) setError(true)
          })
          .finally(() => {
            if (!requests.current.signal.aborted) setSaving(false)
          })
      }}
    >
      <Stack gap={5}>
        {error || state === "error" ? (
          <Banner status="error" title={translate("error")} />
        ) : null}
        {saved ? <Banner status="success" title={translate("saved")} /> : null}
        <Switch
          label={translate("enabled")}
          value={draft.isEnabled}
          onChange={(isEnabled) => update({ isEnabled })}
          isDisabled={busy}
        />
        <fieldset className="speech-backends" disabled={busy}>
          <legend>{translate("backends")}</legend>
          {(["openai", "mili", "neutts"] as const).map((id) => (
            <label key={id}>
              <input
                type="radio"
                name="backend"
                value={id}
                checked={editing === id}
                onChange={() => switchTo(id)}
              />
              <span>
                <strong>
                  {id === "openai"
                    ? translate("openai")
                    : id === "mili"
                      ? "Mili TTS"
                      : "NeuTTS Mini 1"}
                </strong>
                <small>
                  {translate(id === "openai" ? "cloud" : "server")} ·{" "}
                  {
                    (id === editing
                      ? draft
                      : id === active
                        ? config
                        : (config.profiles?.[id] ?? defaults[id])
                    ).model
                  }
                </small>
              </span>
              {active === id && <small>{translate("current")}</small>}
            </label>
          ))}
        </fieldset>
        {local ? (
          <LocalSpeech
            key={editing}
            neu={editing === "neutts"}
            csrf={csrfToken}
            busy={busy}
            voice={draft.voice}
            select={(voice) => update({ voice })}
            ready={setReady}
            managing={setManaging}
          />
        ) : (
          <>
            <TextInput
              label={translate("baseUrl")}
              description={translate("baseUrlHelp")}
              value={draft.baseUrl}
              onChange={(baseUrl) => update({ baseUrl })}
              isDisabled={busy}
              width="100%"
            />
            <TextInput
              label={translate("apiKey")}
              type="password"
              description={translate(
                config.hasApiKey ? "keySaved" : "keyOptional",
              )}
              value={draft.apiKey ?? ""}
              onChange={(apiKey) => update({ apiKey: apiKey || undefined })}
              isDisabled={busy || !config.keyringAvailable}
              width="100%"
            />
            {!config.keyringAvailable ? (
              <p className="reader-preference-description">
                {translate("keyringUnavailable")}
              </p>
            ) : null}
            {config.hasApiKey ? (
              <Button
                label={translate(
                  draft.apiKey === null ? "keepKey" : "clearKey",
                )}
                variant="secondary"
                isDisabled={busy}
                onClick={() =>
                  update({ apiKey: draft.apiKey === null ? undefined : null })
                }
              />
            ) : null}
            {draft.apiKey === null ? (
              <p role="status">{translate("keyCleared")}</p>
            ) : null}
            <TextInput
              label={translate("model")}
              value={draft.model}
              onChange={(model) => update({ model })}
              isDisabled={busy}
              width="100%"
            />
            <Selector
              label={translate("voice")}
              description={translate("voiceHelp")}
              value={custom ? "CUSTOM" : draft.voice}
              options={[
                ...VOICES.map(([value, label]) => ({
                  value: value!,
                  label: label!,
                })),
                { value: "CUSTOM", label: translate("custom") },
              ]}
              onChange={(voice) => {
                setCustom(voice === "CUSTOM")
                if (voice !== "CUSTOM") update({ voice })
              }}
              isDisabled={busy}
              width="100%"
            />
            {custom ? (
              <TextInput
                label={translate("customVoice")}
                value={draft.voice}
                onChange={(voice) => update({ voice })}
                isDisabled={busy}
                width="100%"
              />
            ) : null}
          </>
        )}
        {editing !== "neutts" && (
          <NumberInput
            label={translate("speed")}
            value={draft.speed}
            min={0.25}
            max={4}
            step={0.25}
            onChange={(speed) => update({ speed })}
            isDisabled={busy}
            width="100%"
          />
        )}
        <TextArea
          label={translate("previewText")}
          description={translate(local ? "localHint" : "cost")}
          value={text}
          onChange={setText}
          isDisabled={busy}
          rows={3}
          width="100%"
        />
        {state === "loading" || state === "playing" ? (
          <p role="status" className="reader-preference-description">
            {translate(state)}
          </p>
        ) : null}
        <div className="reader-dialog-actions">
          <Button
            label={translate("test")}
            variant="secondary"
            isDisabled={busy || !csrfToken || (local && !ready)}
            isLoading={state === "loading"}
            onClick={() => {
              if (!valid() || !text.trim() || Array.from(text).length > 200) {
                setError(true)
                return
              }
              setError(false)
              void player.run(async function* (signal) {
                yield await testSpeech(csrfToken, draft, text, signal)
              })
            }}
          />
          {busy && !saving ? (
            <Button
              label={translate("stop")}
              variant="ghost"
              onClick={() => player.stop()}
            />
          ) : null}
          <Button
            label={translate(active === editing ? "save" : "activate")}
            type="submit"
            isLoading={saving}
            isDisabled={
              busy || !csrfToken || (local && !ready && draft.isEnabled)
            }
            variant="primary"
          />
        </div>
      </Stack>
    </form>
  )
}
function toDraft(config: SpeechConfig): SpeechDraft {
  return {
    backend: config.backend,
    isEnabled: config.isEnabled,
    baseUrl: config.baseUrl,
    model: config.model,
    voice: config.voice,
    speed: config.speed,
    revision: config.revision,
  }
}
