import { batch, computed, openUrl, setColorScheme, signal } from "nsh";
import { Reader } from "raindrop-desktop/native";

export type Feed = {
  subscriptionId: string;
  feedId: string;
  title: string;
  unreadCount: number;
  feedUrl: string;
};
export type Story = {
  entryId: string;
  feedId: string;
  feedTitle: string;
  title: string | null;
  author?: string;
  summary?: string;
  canonicalUrl?: string;
  sortAtUs: number;
  isRead: boolean;
  isStarred: boolean;
  contentHtml: string;
};
type Page = { items: Story[]; nextCursor: string | null };
type Flags = Pick<Story, "isRead" | "isStarred">;
export type Preferences = { language: "Chinese" | "English"; theme: "Light" | "Dark" | "System" };
export type Filter = "all" | "unread" | "starred";
export type Panel = "library" | "sources" | "add" | "remove" | "settings" | "sync" | "voice";

export const prefs = signal<Preferences>({ language: "Chinese", theme: "System" });
export const t = (zh: string, en: string) => (prefs().language === "Chinese" ? zh : en);
export const feeds = signal<Feed[]>([]),
  items = signal<Story[]>([]);
export const filter = signal<Filter>("all"),
  source = signal("");
export const active = computed(() => feeds().find((f) => f.feedId === source()));
export const selected = signal(""),
  story = signal<Story>();
export const search = signal(""),
  panel = signal<Panel>("library");
export const chooseFeed = computed(() => !!search().trim() && !source() && feeds().length > 1);
export const ready = signal(false),
  loading = signal(false),
  busy = signal(false),
  reading = signal(false);
export const problem = signal(""),
  notice = signal("");
export const hasMore = signal(false);
export let lastRow = 0;
const english: Record<string, string> = {
  Unauthorized: "Sign in again to continue.",
  Forbidden: "The server refused this request.",
  Address: "Check the address. Servers require HTTPS.",
  LocalBusy: "The library is open in another window.",
  LocalData: "Cannot open local data. Check permissions and free space.",
  Conflict: "Already queued or modified. Check the current status.",
  RateLimited: "Please wait before retrying.",
  Transport: "Could not connect. Check your network and address.",
};
export async function call<T>(action: string, args: object = {}): Promise<T> {
  const result = JSON.parse(await Reader.command(action, JSON.stringify(args)));
  if (result.error != null)
    throw new Error(
      t(result.error, english[result.code] ?? "Request failed. Check your inputs and try again."),
    );
  return result.data;
}
export function fail(error: unknown) {
  problem.set(error instanceof Error ? error.message : t("操作未完成，请重试。", "Please try again."));
}
export async function run(work: () => Promise<void>) {
  if (busy()) return;
  busy.set(true);
  problem.set("");
  notice.set("");
  try {
    await work();
  } catch (error) {
    fail(error);
  } finally {
    busy.set(false);
  }
}
export function show(next: Panel) {
  problem.set("");
  notice.set("");
  panel.set(next);
}
function apply(value: Preferences) {
  prefs.set(value);
  setColorScheme(value.theme === "Dark" ? "dark" : value.theme === "Light" ? "light" : "system");
}
export function configure(change: Partial<Preferences>) {
  return run(async () => apply(await call("preferences", { ...prefs(), ...change })));
}
export function start() {
  return run(async () => {
    const data = await call<{ preferences: Preferences | null; feeds: Feed[] }>("open");
    if (data.preferences) apply(data.preferences);
    else
      problem.set(
        t("无法读取偏好设置，已使用默认外观。", "Using default appearance: preferences unavailable."),
      );
    feeds.set(data.feeds);
    ready.set(true);
    await load();
  });
}

// Navigation, detail and paging have separate lifetimes. A delayed response
// must never replace a newer query, including during the search debounce.
let epoch = 0,
  detail = 0,
  cursor: string | null = null;
let debounce: ReturnType<typeof setTimeout> | undefined;
export const nextIndex = computed(() => {
  const position = items().findIndex((x) => x.entryId === selected());
  return !selected() ? 0 : position >= 0 ? position + 1 : lastRow;
});
export function closeStory() {
  ++detail;
  selected.set("");
  story.set(undefined);
  reading.set(false);
}
export async function load(more = false) {
  if (more && (!cursor || loading())) return;
  clearTimeout(debounce);
  const request = ++epoch;
  if (chooseFeed()) {
    loading.set(false);
    return;
  }
  loading.set(true);
  if (!more) {
    cursor = null;
    hasMore.set(false);
  }
  try {
    const page = await call<Page>("entries", {
      feed: source() || (search().trim() ? feeds()[0]?.feedId : undefined),
      filter: filter(),
      search: search().trim(),
      cursor,
    });
    if (request !== epoch) return;
    cursor = page.nextCursor;
    hasMore.set(!!cursor);
    items.set(more ? items().concat(page.items) : page.items);
  } catch (e) {
    if (request === epoch) fail(e);
  } finally {
    if (request === epoch) loading.set(false);
  }
}
export function browse(feed = "", state: Filter = "all", query = "") {
  clearTimeout(debounce);
  ++epoch;
  lastRow = 0;
  batch(() => {
    closeStory();
    show("library");
    source.set(feed);
    filter.set(state);
    search.set(query);
    items.set([]);
    hasMore.set(false);
    loading.set(true);
  });
  if (chooseFeed()) {
    loading.set(false);
    return;
  }
  if (query) debounce = setTimeout(() => void load(), 240);
  else void load();
}
export async function select(id: string) {
  const request = ++detail;
  lastRow = Math.max(
    0,
    items().findIndex((i) => i.entryId === id),
  );
  selected.set(id);
  story.set(undefined);
  reading.set(true);
  problem.set("");
  try {
    const entry = await call<Story>("entry", { id });
    if (request === detail) story.set(entry);
  } catch (e) {
    if (request === detail) fail(e);
  } finally {
    if (request === detail) reading.set(false);
  }
}
export const marking = signal(false);
export async function toggle(key: keyof Flags, item = story()) {
  if (!item || marking()) return;
  marking.set(true);
  problem.set("");
  const id = item.entryId;
  try {
    const flags = await call<Flags>("patch", { id, patch: { [key]: !item[key] } });
    const delta = Number(item.isRead) - Number(flags.isRead);
    batch(() => {
      if (selected() === id && story()) story.update((current) => current && { ...current, ...flags });
      if (delta)
        feeds.update((all) =>
          all.map((f) =>
            f.feedId === item.feedId ? { ...f, unreadCount: Math.max(0, f.unreadCount + delta) } : f,
          ),
        );
      const hide = (filter() === "unread" && flags.isRead) || (filter() === "starred" && !flags.isStarred);
      items.update((all) =>
        hide
          ? all.filter((i) => i.entryId !== id)
          : all.map((i) => (i.entryId === id ? { ...i, ...flags } : i)),
      );
    });
    if (loading()) await load();
    else if (!items().length && cursor) await load(true);
  } catch (e) {
    fail(e);
  } finally {
    marking.set(false);
  }
}
export async function reload() {
  feeds.set(await call<Feed[]>("feeds"));
  await load();
}
// Fetches run on the local worker. Recheck the queue without moving a
// reader's scroll position, discarding pages or interrupting navigation.
let timer: ReturnType<typeof setTimeout> | undefined;
export function followFetch() {
  clearTimeout(timer);
  let remaining = 4;
  const watch = async () => {
    try {
      if (ready() && !busy() && !loading() && !selected() && items().length <= 50 && !search()) await reload();
    } catch (error) {
      fail(error);
    }
    if (--remaining > 0) timer = setTimeout(watch, 3500);
    else notice.set("");
  };
  timer = setTimeout(watch, 1400);
}
export function dispose() {
  clearTimeout(timer);
  clearTimeout(debounce);
  ++epoch;
  ++detail;
}
export function subscribe(url: string) {
  return run(async () => {
    const created = await call<Feed>("subscribe", { url });
    feeds.set(await call<Feed[]>("feeds"));
    browse(created.feedId);
    followFetch();
    notice.set(t("已订阅，正在获取文章…", "Subscribed. Fetching articles…"));
  });
}
export function remove() {
  return run(async () => {
    await call("remove", { id: active()?.subscriptionId });
    feeds.set(await call<Feed[]>("feeds"));
    browse();
  });
}
export function refresh() {
  return run(async () => {
    const feed = active();
    if (feed) await call("refresh", { id: feed.subscriptionId });
    await reload();
    if (feed) {
      notice.set(t("已加入更新队列", "Refresh queued"));
      followFetch();
    }
  });
}
export async function external(url?: string) {
  if (!url) return;
  try {
    if (/^https?:\/\/[^@\s/?#\\]+(?:[/?#]|$)/i.test(url) && (await openUrl(url)).opened) return;
  } catch {
    /* Use one safe message, without echoing private URLs. */
  }
  problem.set(t("无法打开该链接", "Could not open this link"));
}
