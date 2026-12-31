import { AlertDialog } from "@astryxdesign/core/AlertDialog"
import { Button } from "@astryxdesign/core/Button"
import { Selector } from "@astryxdesign/core/Selector"
import { TextInput } from "@astryxdesign/core/TextInput"
import { TextArea } from "@astryxdesign/core/TextArea"
import { useLingui } from "@lingui/react"
import { useEffect, useState } from "react"
import {
  getAssets,
  changeModel,
  deleteVoice,
  extractVoice,
  type Assets,
} from "./api"

export function LocalSpeech({
  csrf,
  neu,
  voice,
  select,
  busy,
  ready,
  managing,
}: {
  csrf: string
  neu: boolean
  voice: string
  select: (voice: string) => void
  busy: boolean
  ready: (ok: boolean) => void
  managing: (busy: boolean) => void
}) {
  const { i18n } = useLingui()
  const t = (key: string) => i18n._(`speech.${key}`)
  const [assets, setAssets] = useState<Assets>()
  const [deleting, setDeleting] = useState<{
    kind: "model" | "voice"
    id: string
    name: string
  } | null>(null)
  const [pending, setPending] = useState("")
  const [error, setError] = useState(false)
  const [file, setFile] = useState<File>()
  const [name, setName] = useState("")
  const [transcript, setTranscript] = useState("")
  const [lang, setLang] = useState("zh")
  const [consent, setConsent] = useState(false)
  const labels: Record<string, string> = {
    suqing: "苏晴",
    linxi: "林溪",
    luchuan: "陆川",
    yomi: t("yomi"),
    backbone: t("backbone"),
    decoder: t("decoder"),
    "voice-encoder": t("encoder"),
  }
  const installed = (id: string) =>
    !!assets?.models.some((m) => m.id === id && m.installed)
  const options = neu
    ? [
        ...(assets?.stock ?? []).map((value) => ({ value, label: value })),
        ...(assets?.voices ?? []).map((v) => ({ value: v.id, label: v.name })),
      ]
    : ["suqing", "linxi", "luchuan"].map((value) => ({
        value,
        label: labels[value]!,
      }))
  const usable = neu
    ? !!assets?.runtime && installed("backbone") && installed("decoder")
    : installed(voice)
  const canPlay = usable && options.some((o) => o.value === voice) && !pending
  useEffect(() => {
    ready(canPlay)
  }, [ready, canPlay])
  useEffect(() => {
    const ctl = new AbortController()
    void getAssets(ctl.signal)
      .then(setAssets)
      .catch(() => {
        if (!ctl.signal.aborted) setError(true)
      })
    return () => ctl.abort()
  }, [])
  const blocked = busy || !!pending || !csrf
  async function run(id: string, action: () => Promise<unknown>) {
    setPending(id)
    managing(true)
    setError(false)
    try {
      await action()
      setAssets(await getAssets())
    } catch {
      setError(true)
    } finally {
      setPending("")
      managing(false)
    }
  }
  return (
    <section className="speech-assets" aria-busy={!!pending}>
      <p className="reader-preference-description">
        {neu ? t("neuttsHint") : t("miliHint")}{" "}
        {neu && (
          <a
            href="https://github.com/neuphonic/neutts/blob/v2.0.1/LICENSE"
            target="_blank"
            rel="noreferrer"
          >
            {t("license")}
          </a>
        )}
      </p>
      {error && (
        <p role="alert">
          {t("assetError")}{" "}
          <button
            type="button"
            onClick={() => void run("refresh", async () => {})}
          >
            {t("refresh")}
          </button>
        </p>
      )}
      {!assets && !error && <p role="status">{t("loading")}</p>}
      {assets && (
        <>
          {neu && !assets.runtime && <p role="status">{t("runtime")}</p>}
          <Selector
            label={t("voice")}
            width="100%"
            options={options}
            value={voice}
            onChange={select}
            isDisabled={blocked}
          />
          <strong>{t("models")}</strong>
          {!assets.admin && <small>{t("admin")}</small>}
          {assets.models
            .filter(
              (m) =>
                ["backbone", "decoder", "voice-encoder"].includes(m.id) === neu,
            )
            .map((m) => (
              <div className="speech-asset" key={m.id}>
                <span>
                  {labels[m.id]}{" "}
                  <small>
                    {(m.size / 1e6).toFixed(1)} MB ·{" "}
                    {t(m.installed ? "installed" : "missing")}
                  </small>
                </span>
                {assets.admin && (
                  <Button
                    variant="secondary"
                    isDisabled={blocked}
                    isLoading={pending === m.id}
                    label={t(m.installed ? "remove" : "download")}
                    onClick={() => {
                      if (m.installed) {
                        setDeleting({
                          kind: "model",
                          id: m.id,
                          name: labels[m.id] ?? m.id,
                        })
                      } else {
                        void run(m.id, () => changeModel(csrf, m.id, false))
                      }
                    }}
                  />
                )}
              </div>
            ))}
          {neu && (
            <>
              {assets.voices.map((v) => (
                <div className="speech-asset" key={v.id}>
                  <span>{v.name}</span>
                  <Button
                    variant="ghost"
                    label={t("remove")}
                    isDisabled={blocked}
                    onClick={() =>
                      setDeleting({ kind: "voice", id: v.id, name: v.name })
                    }
                  />
                </div>
              ))}
              <details>
                <summary>{t("extract")}</summary>
                <p>{t("recording")}</p>
                <label>
                  WAV{" "}
                  <input
                    type="file"
                    accept=".wav,audio/wav"
                    disabled={blocked}
                    onChange={(e) => setFile(e.currentTarget.files?.[0])}
                  />
                </label>
                {file && file.size > 5 * 1024 * 1024 && (
                  <p role="alert">{t("fileSize")}</p>
                )}
                <TextInput
                  width="100%"
                  label={t("voiceName")}
                  value={name}
                  onChange={setName}
                  isDisabled={blocked}
                />
                <Selector
                  width="100%"
                  label={t("language")}
                  options={[
                    { label: "中文", value: "zh" },
                    { label: "English", value: "en" },
                  ]}
                  value={lang}
                  onChange={setLang}
                  isDisabled={blocked}
                />
                <TextArea
                  width="100%"
                  label={t("transcript")}
                  value={transcript}
                  onChange={setTranscript}
                  isDisabled={blocked}
                />
                <label>
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    disabled={blocked}
                  />{" "}
                  {t("consent")}
                </label>
                <Button
                  variant="secondary"
                  isLoading={pending === "extract"}
                  label={t("extract")}
                  isDisabled={
                    blocked ||
                    !usable ||
                    !installed("voice-encoder") ||
                    !file ||
                    file.size > 5 * 1024 * 1024 ||
                    !name.trim() ||
                    !transcript.trim() ||
                    !consent
                  }
                  onClick={() => {
                    if (file)
                      void run("extract", async () => {
                        const result = await extractVoice(csrf, file, {
                          name,
                          transcript,
                          lang,
                          consent,
                        })
                        select(result.id)
                        setConsent(false)
                      })
                  }}
                />
              </details>
            </>
          )}
        </>
      )}
      <AlertDialog
        isOpen={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setDeleting(null)
        }}
        title={`${t("remove")} · ${deleting?.name ?? ""}`}
        description={t(
          deleting?.kind === "model" ? "confirmModel" : "confirmVoice",
        )}
        actionLabel={t("remove")}
        cancelLabel={i18n._("common.cancel")}
        isActionLoading={!!pending}
        onAction={() => {
          if (!deleting || blocked) return
          const { kind, id } = deleting
          void run(id, async () => {
            if (kind === "model") {
              await changeModel(csrf, id, true)
            } else {
              await deleteVoice(csrf, id)
              if (voice === id) select("mei")
            }
          }).then(() => setDeleting(null))
        }}
      />
    </section>
  )
}
