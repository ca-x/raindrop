import { cleanup, computed, Scroll, signal, Text, View } from "nsh";
import { Button, Input } from "nsh-ui";
import { ChevronLeft, Cloud, Pause, Play, Square, Volume2 } from "nsh-icon-kubai";
import { Action, Row, touch } from "./controls";
import {
  active,
  busy,
  call,
  configure,
  fail,
  feeds,
  followFetch,
  notice,
  panel,
  prefs,
  reload,
  remove,
  run,
  show,
  story,
  subscribe,
  t,
} from "./client";

function Add() {
  const url = signal("");
  const save = () => {
    if (url().trim()) void subscribe(url().trim());
  };
  return (
    <View class="gap-4">
      <Text>
        {t(
          "输入 RSS 或 Atom 地址，文章保存在本机。",
          "Enter an RSS or Atom URL. Articles stay on this device.",
        )}
      </Text>
      <Input
        autoFocus
        value={url()}
        inputTestID="feed-url"
        accessibilityLabel={t("订阅地址", "Feed URL")}
        placeholder="https://example.org/feed.xml"
        onChange={(e) => url.set(e.value)}
        onSubmit={save}
      />
      <Button disabled={busy() || !url().trim()} onPress={save}>
        {busy() ? t("正在订阅…", "Adding…") : t("订阅", "Subscribe")}
      </Button>
    </View>
  );
}
function Options() {
  return (
    <View class="gap-4">
      <Text class="text-muted-foreground">{t("外观", "Appearance")}</Text>
      <View class="flex-row gap-2">
        {(["System", "Light", "Dark"] as const).map((theme) => (
          <Button
            variant={prefs().theme === theme ? "default" : "outline"}
            onPress={() => configure({ theme })}
          >
            {t({ System: "跟随系统", Light: "浅色", Dark: "深色" }[theme], theme)}
          </Button>
        ))}
      </View>
      <Text class="text-muted-foreground">{t("语言", "Language")}</Text>
      <View class="flex-row gap-2">
        <Button
          variant={prefs().language === "Chinese" ? "default" : "outline"}
          onPress={() => configure({ language: "Chinese" })}
        >
          中文
        </Button>
        <Button
          variant={prefs().language === "English" ? "default" : "outline"}
          onPress={() => configure({ language: "English" })}
        >
          English
        </Button>
      </View>
      <View class="border-t border-border pt-3">
        <Row icon={Volume2} label={t("朗读设置", "Read aloud")} press={() => show("voice")} />
        <Row icon={Cloud} label={t("同步订阅地址", "Sync feed URLs")} press={() => show("sync")} />
      </View>
      <If when={!touch}>
        <Text class="text-muted-foreground">
          {t(
            "J / K 切换文章    M 切换已读    S 收藏    Esc 返回",
            "J / K Navigate    M Read    S Star    Esc Back",
          )}
        </Text>
      </If>
      <Text class="text-muted-foreground text-xs">Raindrop 0.3.0 · NSH 0.11.1</Text>
    </View>
  );
}

type Profile = { id: string; address: string; username: string };
type Connections = {
  profiles: Profile[];
  current: string | null;
  pending: { id: string; url: string; status: string }[];
};
function Exchange() {
  const data = signal<Connections>({ profiles: [], current: null, pending: [] });
  const current = computed(() => data().profiles.find((p) => p.id === data().current));
  const address = signal(""),
    login = signal(""),
    secret = signal(""),
    forget = signal("");
  const query = signal("");
  const queued = computed(() => new Set(data().pending.map((p) => p.url)));
  const candidates = computed(() => {
    const term = query().trim().toLowerCase();
    const matches = [];
    for (const feed of feeds()) {
      if (!term || feed.title?.toLowerCase().includes(term) || feed.feedUrl.toLowerCase().includes(term))
        matches.push(feed);
      if (matches.length > 30) break;
    }
    return matches;
  });
  const fetchStatus = async () => data.set(await call<Connections>("connections"));
  const exchange = (action: string, args: object = {}) =>
    run(async () => {
      try {
        const response = await call<{ added: number; linked: number; suppressed: number; changed: number }>(
          action,
          { profile: data().current, ...args },
        );
        if (action === "import") {
          await reload();
          followFetch();
          notice.set(
            t(
              `已添加 ${response.added} 个订阅，已关联 ${response.linked} 个，跳过 ${response.suppressed + response.changed} 个。`,
              `Added ${response.added}, linked ${response.linked}, skipped ${response.suppressed + response.changed}.`,
            ),
          );
        }
      } finally {
        secret.set("");
        forget.set("");
        await fetchStatus();
      }
    });
  void fetchStatus().catch(fail);
  return (
    <View class="gap-4">
      <Text class="text-muted-foreground">
        {t(
          "可选。只同步订阅地址，不上传文章、已读、收藏或朗读设置。订阅链接可能含有私人令牌，发送前请核对。",
          "Optional. Only feed URLs are exchanged, not articles, flags or voice settings. Review URLs for private tokens before sending.",
        )}
      </Text>
      <If
        when={!current()}
        else={
          <View class="gap-3">
            <Text class="font-semibold">{current()?.username + " · " + current()?.address}</Text>
            <Button disabled={busy()} onPress={() => exchange("import")}>
              {t("从上游导入地址", "Import URLs")}
            </Button>
            <Button variant="outline" disabled={busy()} onPress={() => exchange("logout")}>
              {t("退出登录", "Sign out")}
            </Button>
            <If when={data().pending.length > 0}>
              <Text class="font-semibold">{t("待发送地址", "Pending URLs")}</Text>
              {data().pending.map((p) => (
                <View class="gap-1">
                  <Text>{p.url}</Text>
                  <If when={p.status === "Unknown"}>
                    <Text>{t("结果未知，只核对，不重复发送", "Unconfirmed: recheck only, never resend")}</Text>
                  </If>
                  <Button variant="outline" disabled={busy()} onPress={() => exchange("cancel", { id: p.id })}>
                    {t("移出队列", "Remove from queue")}
                  </Button>
                </View>
              ))}
              <Button disabled={busy()} onPress={() => exchange("push")}>
                {t("核对并发送以上地址", "Check and send listed URLs")}
              </Button>
            </If>
            <Text class="font-semibold">{t("选择要发送的本地订阅", "Queue a local feed")}</Text>
            <If when={feeds().length > 30}>
              <Input
                value={query()}
                cleanable
                accessibilityLabel={t("筛选订阅", "Find a feed")}
                placeholder={t("按名称或地址筛选", "Filter by title or URL")}
                onChange={(e) => query.set(e.value)}
              />
            </If>
            {candidates()
              .slice(0, 30)
              .map((f) => (
                <Button
                  variant="outline"
                  disabled={busy() || queued().has(f.feedUrl)}
                  onPress={() => exchange("queue", { id: f.subscriptionId })}
                >
                  {f.title || f.feedUrl}
                </Button>
              ))}
            <If when={candidates().length > 30}>
              <Text class="text-muted-foreground">
                {t("显示前 30 条，请筛选查找其他订阅。", "First 30 shown. Filter to find more feeds.")}
              </Text>
            </If>
          </View>
        }
      >
        <Input
          value={address()}
          placeholder="https://rss.example.org/"
          accessibilityLabel={t("服务器地址", "Server URL")}
          onChange={(e) => address.set(e.value)}
        />
        <Input value={login()} placeholder={t("用户名", "Username")} onChange={(e) => login.set(e.value)} />
        <Input
          value={secret()}
          masked
          placeholder={t("密码（不保存）", "Password (never saved)")}
          onChange={(e) => secret.set(e.value)}
        />
        <Button
          disabled={busy() || !address().trim() || !login().trim() || !secret()}
          onPress={() => exchange("connect", { address: address(), login: login(), secret: secret() })}
        >
          {t("连接上游", "Connect")}
        </Button>
        {data().profiles.map((p) => (
          <View class="gap-2 pt-2 border-t border-border">
            <Text>{p.address}</Text>
            <Button
              variant="outline"
              onPress={() => {
                address.set(p.address);
                login.set(p.username);
                secret.set("");
                forget.set("");
              }}
            >
              {p.username}
            </Button>
            <Button
              variant={forget() === p.id ? "destructive" : "ghost"}
              disabled={busy()}
              onPress={() => (forget() === p.id ? exchange("disconnect", { id: p.id }) : forget.set(p.id))}
            >
              {forget() === p.id
                ? t("确认移除连接和待发队列", "Confirm removing connection and queue")
                : t("移除连接", "Forget connection")}
            </Button>
          </View>
        ))}
      </If>
    </View>
  );
}

// Playback outlives the selected article. Poll only while a session exists.
const state = signal("Idle");
let tick: ReturnType<typeof setTimeout> | undefined,
  generation = 0;
async function audio(action: string, args: object = {}) {
  const id = ++generation;
  clearTimeout(tick);
  const poll = async () => {
    try {
      const status = await call<{ failure?: string; state?: string }>("status");
      if (id !== generation) return;
      state.set(status.state ?? "Idle");
      if (status.failure) fail(new Error(status.failure));
      if (state() !== "Idle") tick = setTimeout(poll, 500);
    } catch (error) {
      fail(error);
    }
  };
  try {
    await call(action, args);
    await poll();
  } catch (error) {
    fail(error);
  }
}
export function Listen() {
  return (
    <Action
      icon={Volume2}
      label={t("朗读", "Read aloud")}
      press={() => audio("play", { id: story()?.entryId })}
    />
  );
}
export function Player() {
  cleanup(() => {
    clearTimeout(tick);
    ++generation;
  });
  return (
    <If when={state() !== "Idle"}>
      <View class="flex-row items-center px-4 gap-2 border-t border-border">
        <Text class="flex-1">
          {state() === "Generating"
            ? t("准备朗读…", "Preparing…")
            : state() === "Paused"
              ? t("已暂停", "Paused")
              : t("正在朗读", "Playing")}
        </Text>
        <Action
          icon={state() === "Paused" ? Play : Pause}
          label={state() === "Paused" ? t("继续", "Resume") : t("暂停", "Pause")}
          press={() => audio("pause")}
        />
        <Action icon={Square} label={t("停止", "Stop")} press={() => audio("stop")} />
      </View>
    </If>
  );
}
type Config = {
  isEnabled: boolean;
  baseUrl: string;
  model: string;
  voice: string;
  speed: number;
  hasApiKey: boolean;
  keyringAvailable: boolean;
  revision: number;
};
function Voice() {
  const config = signal<Config>(),
    voices = signal<string[][]>([]),
    key = signal(""),
    clear = signal(false);
  const update = (change: Partial<Config>) => {
    const old = config();
    if (old) config.set({ ...old, ...change });
  };
  void call<{ config: Config; voices: string[][] }>("voice")
    .then((data) => {
      config.set(data.config);
      voices.set(data.voices);
    })
    .catch(fail);
  const draft = () => ({ config: config(), key: key(), clear: clear() });
  const save = () =>
    run(async () => {
      config.set(await call<Config>("saveVoice", draft()));
      key.set("");
      clear.set(false);
      notice.set(t("朗读设置已保存", "Voice settings saved"));
    });
  return (
    <If when={!!config()}>
      <View class="gap-3">
        <Text class="text-muted-foreground">
          {t("朗读会把正文发送至指定语音服务。", "Reading aloud sends text to the configured speech provider.")}
        </Text>
        <Button variant="outline" onPress={() => update({ isEnabled: !config()?.isEnabled })}>
          {config()?.isEnabled ? t("已启用朗读", "Enabled") : t("已关闭朗读", "Disabled")}
        </Button>
        <Input value={config()?.baseUrl} placeholder="API URL" onChange={(e) => update({ baseUrl: e.value })} />
        <Input
          value={config()?.model}
          placeholder={t("模型", "Model")}
          onChange={(e) => update({ model: e.value })}
        />
        <Input
          value={key()}
          masked
          placeholder={
            config()?.hasApiKey ? t("已保存密钥，留空保留", "Key saved, leave blank to keep") : "API Key"
          }
          onChange={(e) => {
            key.set(e.value);
            clear.set(false);
          }}
        />
        <If when={config()?.hasApiKey}>
          <Button
            variant="ghost"
            onPress={() => {
              key.set("");
              clear.set(!clear());
            }}
          >
            {clear() ? t("撤销清除", "Undo clearing") : t("保存时清除密钥", "Clear key on save")}
          </Button>
        </If>
        <Input
          value={config()?.voice}
          placeholder={t("音色", "Voice")}
          onChange={(e) => update({ voice: e.value })}
        />
        <View class="flex-row flex-wrap gap-2">
          {voices().map((v) => (
            <Button
              variant={config()?.voice === v[0] ? "default" : "outline"}
              onPress={() => update({ voice: v[0] })}
            >
              {v[1]}
            </Button>
          ))}
        </View>
        <View class="flex-row gap-3 items-center">
          <Button
            variant="outline"
            onPress={() => update({ speed: Math.max(0.5, Number(((config()?.speed ?? 1) - 0.1).toFixed(1))) })}
          >
            −
          </Button>
          <Text>{`${config()?.speed}×`}</Text>
          <Button
            variant="outline"
            onPress={() => update({ speed: Math.min(2, Number(((config()?.speed ?? 1) + 0.1).toFixed(1))) })}
          >
            +
          </Button>
        </View>
        <Button variant="outline" onPress={() => audio("preview", draft())}>
          {t("试听", "Preview")}
        </Button>
        <Button disabled={busy()} onPress={save}>
          {t("保存", "Save")}
        </Button>
      </View>
    </If>
  );
}
export function Dialog(p: { back: () => void }) {
  const title = () =>
    ({
      add: t("添加订阅", "Add feed"),
      remove: t("取消订阅", "Unsubscribe"),
      settings: t("设置", "Settings"),
      sync: t("同步订阅地址", "Sync feed URLs"),
      voice: t("朗读设置", "Read aloud"),
      sources: "",
      library: "",
    })[panel()];
  return (
    <View class="flex-1 min-h-0">
      <View class="flex-row items-center px-3 h-16 gap-3 border-b border-border">
        <Action icon={ChevronLeft} label={t("返回", "Back")} press={p.back} />
        <Text class="text-lg font-semibold">{title()}</Text>
      </View>
      <Scroll class="flex-1">
        <View class="w-full self-center max-w-xl p-5 gap-4">
          <If when={panel() === "add"}>
            <Add />
          </If>
          <If when={panel() === "remove"}>
            <Text>
              {t(
                "仅在这台设备取消订阅，不会删除上游订阅。",
                "Remove this feed only on this device. The server is unchanged.",
              )}
            </Text>
            <Text class="font-semibold">{active()?.title}</Text>
            <Text>{active()?.feedUrl}</Text>
            <Button variant="destructive" disabled={busy()} onPress={remove}>
              {t("确认取消订阅", "Confirm removal")}
            </Button>
            <Button variant="outline" onPress={p.back}>
              {t("保留", "Keep feed")}
            </Button>
          </If>
          <If when={panel() === "settings"}>
            <Options />
          </If>
          <If when={panel() === "sync"}>
            <Exchange />
          </If>
          <If when={panel() === "voice"}>
            <Voice />
          </If>
        </View>
      </Scroll>
    </View>
  );
}
