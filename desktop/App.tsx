import {
  cleanup,
  computed,
  keymap,
  List,
  type ListRef,
  mount,
  safeArea,
  Scroll,
  Text,
  View,
  windowSize,
} from "nsh";
import { TextView } from "nsh/base";
import { BackHandler } from "nsh/mobile";
import { Icon } from "nsh-icon";
import {
  BookOpen,
  ChevronLeft,
  Circle,
  CircleCheck,
  Droplet,
  ExternalLink,
  Inbox,
  Menu,
  Newspaper,
  Plus,
  RotateCw,
  Rss,
  Settings,
  Star,
  Trash,
  X,
} from "nsh-icon-kubai";
import { Button, Input, type InputRef } from "nsh-ui";
import { Action, Row } from "./controls";
import {
  active,
  browse,
  busy,
  chooseFeed,
  closeStory,
  dispose,
  external,
  feeds,
  filter,
  hasMore,
  items,
  load,
  loading,
  lastRow,
  marking,
  nextIndex,
  notice,
  panel,
  problem,
  reading,
  ready,
  refresh,
  search,
  select,
  selected,
  show,
  source,
  start,
  story,
  t,
  toggle,
  type Story,
} from "./client";
import { Dialog, Listen, Player } from "./Settings";

const wide = computed(() => windowSize().width >= 1010);
const narrow = computed(() => windowSize().width < 730);
const inReader = () => panel() === "library";
let queue: ListRef | undefined, find: InputRef | undefined;
function back() {
  if (panel() === "voice" || panel() === "sync") show("settings");
  else if (!inReader()) show("library");
  else if (selected()) closeStory();
  else if (search()) browse(source(), filter());
  else if (source()) browse();
  else return false;
  return true;
}
async function move(step: number) {
  if (!inReader() || !items().length) return;
  const id = selected();
  const target = step > 0 ? nextIndex() : Math.max(0, items().findIndex((i) => i.entryId === id) - 1);
  if (target >= items().length && hasMore()) await load(true);
  if (selected() !== id || target >= items().length) return;
  const index = target;
  if (!narrow()) queue?.scrollToIndex({ index, viewPosition: 0.5, animated: false });
  void select(items()[index].entryId);
}
function date(us?: number) {
  if (!us) return "";
  const d = new Date(us / 1000),
    now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  if (d.toDateString() === now.toDateString()) return `${two(d.getHours())}:${two(d.getMinutes())}`;
  return `${d.getFullYear() !== now.getFullYear() ? d.getFullYear() + "/" : ""}${d.getMonth() + 1}/${d.getDate()}`;
}
function Sources() {
  const unread = computed(() => feeds().reduce((total, f) => total + f.unreadCount, 0));
  return (
    <View class={wide() ? "w-56 border-e border-border bg-sidebar px-2" : "flex-1 bg-sidebar px-3"}>
      <View class="h-16 flex-row items-center gap-2 px-2 text-primary">
        <Icon icon={Droplet} size={24} />
        <Text class="flex-1 text-xl font-semibold">Raindrop</Text>
        <If when={!wide()}>
          <Action label={t("返回", "Back")} icon={X} press={back} />
        </If>
      </View>
      <Row
        icon={Newspaper}
        label={t("全部文章", "All articles")}
        active={!source() && filter() === "all"}
        press={() => browse()}
      />
      <Row
        icon={Inbox}
        label={t("未读", "Unread")}
        count={unread()}
        active={!source() && filter() === "unread"}
        press={() => browse("", "unread")}
      />
      <Row
        icon={Star}
        label={t("收藏", "Starred")}
        active={!source() && filter() === "starred"}
        press={() => browse("", "starred")}
      />
      <View class="mt-5 mb-1 ps-3 flex-row items-center">
        <Text class="flex-1 text-xs text-muted-foreground font-semibold">{t("订阅源", "FEEDS")}</Text>
        <Action label={t("添加订阅", "Add feed")} icon={Plus} press={() => show("add")} />
      </View>
      <List class="flex-1 min-h-0" each={feeds()} estimatedItemSize={40} keyExtractor={(f) => f.subscriptionId}>
        {(f) => (
          <Row
            label={f().title || f().feedUrl}
            icon={Rss}
            count={f().unreadCount}
            active={source() === f().feedId}
            press={() => browse(f().feedId)}
          />
        )}
      </List>
      <View class="border-t border-border py-3">
        <Row label={t("设置", "Settings")} icon={Settings} press={() => show("settings")} />
      </View>
    </View>
  );
}
function Empty(p: { first?: boolean }) {
  return (
    <View class="flex-1 justify-center items-center px-6 gap-4">
      <View class="text-primary">
        <Icon icon={p.first ? Rss : BookOpen} size={36} />
      </View>
      <Text class="text-xl font-semibold text-center">
        {p.first ? t("从一个订阅开始", "Add your first feed") : t("选择一篇文章", "Select an article")}
      </Text>
      <Text class="text-muted-foreground text-center">
        {p.first
          ? t("输入 RSS 或 Atom 地址，无需登录。", "Read RSS or Atom without an account.")
          : t("用 J / K 在文章之间切换", "Use J / K to move between articles")}
      </Text>
      <If when={p.first}>
        <Button onPress={() => show("add")}>{t("添加订阅", "Add feed")}</Button>
      </If>
    </View>
  );
}
function ArticleRow(p: { item: Story }) {
  const chosen = () => p.item.entryId === selected();
  const title = () => p.item.title || p.item.summary || t("无标题", "Untitled");
  return (
    <View
      class={
        chosen()
          ? "flex-row items-center border-b border-border bg-accent pe-2"
          : "flex-row items-center border-b border-border hover:bg-muted pe-2"
      }
    >
      <View
        role="button"
        focusable
        accessibilityLabel={title()}
        onPress={() => void select(p.item.entryId)}
        class="flex-1 min-w-0 ps-4 pe-1 py-3 gap-1 focus:bg-accent"
      >
        <View class="flex-row items-center gap-2 text-primary">
          <If when={!p.item.isRead}>
            <View class="size-2 rounded-full bg-primary" />
          </If>
          <Text class="flex-1 text-xs truncate">{p.item.feedTitle}</Text>
          <Text class="text-xs text-muted-foreground">{date(p.item.sortAtUs)}</Text>
        </View>
        <Text class={p.item.isRead ? "text-base line-clamp-2" : "text-base font-semibold line-clamp-2"}>
          {title()}
        </Text>
        <If when={!!p.item.title && !!p.item.summary}>
          <Text class="text-sm truncate text-muted-foreground">{p.item.summary}</Text>
        </If>
      </View>
      <Action
        icon={Star}
        selected={p.item.isStarred}
        disabled={marking()}
        label={(p.item.isStarred ? t("取消收藏：", "Unstar: ") : t("收藏：", "Star: ")) + title()}
        press={() => toggle("isStarred", p.item)}
      />
    </View>
  );
}
function Queue() {
  return (
    <View class={narrow() ? "flex-1 min-w-0" : "w-80 border-e border-border"}>
      <View class="h-16 px-3 flex-row items-center gap-1">
        <If when={!wide()}>
          <Action label={t("订阅源", "Feeds")} icon={Menu} press={() => show("sources")} />
        </If>
        <Text class="flex-1 min-w-0 truncate text-lg font-semibold">
          {active()?.title ||
            (filter() === "starred"
              ? t("收藏", "Starred")
              : filter() === "unread"
                ? t("未读", "Unread")
                : t("全部文章", "All articles"))}
        </Text>
        <If when={!!active()}>
          <Action label={t("取消订阅", "Unsubscribe")} icon={Trash} press={() => show("remove")} />
        </If>
        <If when={!wide()}>
          <Action label={t("添加订阅", "Add feed")} icon={Plus} press={() => show("add")} />
        </If>
        <Action
          label={active() ? t("抓取新文章", "Fetch feed") : t("刷新列表", "Reload library")}
          icon={RotateCw}
          disabled={busy()}
          press={refresh}
        />
      </View>
      <View class="px-3 pb-3 border-b border-border">
        <Input
          ref={(r) => (find = r)}
          inputTestID="search"
          cleanable
          accessibilityLabel={t("搜索文章", "Search")}
          placeholder={t("搜索文章", "Search articles")}
          value={search()}
          onChange={(e) => browse(source(), filter(), e.value)}
        />
      </View>
      <If when={chooseFeed()}>
        <Text class="p-4 text-muted-foreground">{t("选择要搜索的订阅源", "Select a feed to search")}</Text>
        <List
          class="flex-1 min-h-0"
          each={feeds()}
          estimatedItemSize={40}
          keyExtractor={(f) => f.subscriptionId}
        >
          {(f) => (
            <Row
              label={f().title || f().feedUrl}
              icon={Rss}
              press={() => browse(f().feedId, filter(), search())}
            />
          )}
        </List>
      </If>
      <If when={!chooseFeed()}>
        <If
          when={!feeds().length && !loading() && narrow()}
          else={
            <If
              when={!!items().length}
              else={
                <View class="px-4 py-8 items-center gap-3">
                  <Text class="text-muted-foreground">
                    {loading()
                      ? t("正在读取…", "Loading…")
                      : search()
                        ? t("没有匹配的文章", "No matches")
                        : filter() === "unread"
                          ? t("已经读完了", "All caught up")
                          : filter() === "starred"
                            ? t("尚未收藏文章", "No stars yet")
                            : t("暂无文章", "No articles yet")}
                  </Text>
                  <If when={!search() && filter() !== "all"}>
                    <Button variant="outline" onPress={() => browse()}>
                      {t("查看全部文章", "Show all articles")}
                    </Button>
                  </If>
                  <If when={!!search()}>
                    <Button variant="outline" onPress={() => browse(source(), filter())}>
                      {t("清除搜索", "Clear search")}
                    </Button>
                  </If>
                </View>
              }
            >
              <List
                class="flex-1 min-h-0"
                ref={(r) => (queue = r)}
                each={items()}
                initialScrollIndex={Math.min(lastRow, items().length - 1)}
                estimatedItemSize={90}
                keyExtractor={(i) => i.entryId}
                onLoadMore={() => {
                  if (hasMore()) void load(true);
                }}
              >
                {(i) => <ArticleRow item={i()} />}
              </List>
            </If>
          }
        >
          <Empty first />
        </If>
      </If>
    </View>
  );
}
function Detail() {
  return (
    <View class="flex-1 min-w-0">
      <View class="flex-row items-center h-16 px-3 gap-1 border-b border-border">
        <If when={narrow()}>
          <Action label={t("返回", "Back")} icon={ChevronLeft} press={back} />
        </If>
        <Text class="flex-1 min-w-0 truncate text-muted-foreground">{story()?.feedTitle ?? ""}</Text>
        <If when={!!story()}>
          <Listen />
          <Action
            label={story()?.isRead ? t("标为未读", "Mark unread") : t("标为已读", "Mark read")}
            icon={story()?.isRead ? CircleCheck : Circle}
            disabled={marking()}
            press={() => toggle("isRead")}
          />
          <Action
            label={story()?.isStarred ? t("取消收藏", "Unstar") : t("收藏文章", "Star")}
            icon={Star}
            selected={story()?.isStarred}
            disabled={marking()}
            press={() => toggle("isStarred")}
          />
          <If when={!!story()?.canonicalUrl}>
            <Action
              label={t("浏览器打开原文", "Open original")}
              icon={ExternalLink}
              press={() => external(story()?.canonicalUrl)}
            />
          </If>
        </If>
      </View>
      <If
        when={!!story()}
        else={
          <View class="p-6">
            <Text>{reading() ? t("正在读取…", "Loading…") : t("文章暂不可用", "Article unavailable")}</Text>
            <If when={!reading()}>
              <Button onPress={() => select(selected())}>{t("重试", "Retry")}</Button>
            </If>
          </View>
        }
      >
        <Scroll class="flex-1 min-h-0">
          <View class="w-full max-w-3xl self-center gap-5 px-6 py-8">
            <Text role="header" class="text-2xl font-bold">
              {story()?.title || t("无标题", "Untitled")}
            </Text>
            <Text class="text-muted-foreground text-sm">
              {[story()?.author, date(story()?.sortAtUs)].filter(Boolean).join(" · ")}
            </Text>
            <If
              when={!!story()?.contentHtml}
              else={
                <Text class="text-lg">
                  {story()?.summary ?? t("请在浏览器中打开原文。", "Open the original to read more.")}
                </Text>
              }
            >
              <TextView
                html={story()?.contentHtml}
                selectable
                styles={{ root: { fontSize: 17, lineHeight: 28 } }}
                links="report"
                onLinkPress={(e) => external(e.url)}
              />
            </If>
            <View class="pt-4 mt-3 border-t border-border gap-3">
              <If
                when={nextIndex() < items().length || hasMore()}
                else={
                  <Button variant="outline" onPress={closeStory}>
                    {t("返回文章列表", "Back to list")}
                  </Button>
                }
              >
                <Button variant="outline" disabled={loading()} onPress={() => move(1)}>
                  {t("下一篇", "Next article") +
                    (items()[nextIndex()]?.title ? " · " + items()[nextIndex()].title : "")}
                </Button>
              </If>
            </View>
          </View>
        </Scroll>
      </If>
    </View>
  );
}
function App() {
  void start();
  cleanup(dispose);
  if (BackHandler) BackHandler.on("press", back);
  keymap.bind("escape", back, { when: "always" });
  keymap.bind(
    "mod+f",
    () => {
      if (inReader()) find?.focus();
    },
    { when: "always" },
  );
  keymap.bind(
    {
      j: () => move(1),
      k: () => move(-1),
      m: () => {
        if (inReader()) void toggle("isRead");
      },
      s: () => {
        if (inReader()) void toggle("isStarred");
      },
      "mod+r": () => {
        if (inReader()) void refresh();
      },
    },
    { when: "notEditing" },
  );
  return (
    <View
      class="flex-1 bg-background text-foreground text-sm font-sans"
      style={{
        paddingTop: safeArea().top,
        paddingBottom: safeArea().bottom,
        paddingLeft: safeArea().left,
        paddingRight: safeArea().right,
      }}
    >
      <If when={!!problem() || !!notice()}>
        <View class="flex-row items-center gap-2 px-4 bg-muted">
          <Text class={problem() ? "flex-1 text-destructive" : "flex-1"}>{problem() || notice()}</Text>
          <Action
            icon={X}
            label={t("关闭", "Dismiss")}
            press={() => {
              problem.set("");
              notice.set("");
            }}
          />
        </View>
      </If>
      <If
        when={ready()}
        else={
          <View class="flex-1 items-center justify-center">
            <If
              when={busy()}
              else={<Button onPress={start}>{t("重新打开本地库", "Retry opening library")}</Button>}
            >
              <Text>{t("打开本地库…", "Opening library…")}</Text>
            </If>
          </View>
        }
      >
        <If when={inReader() || panel() === "sources"} else={<Dialog back={back} />}>
          <View class="flex-1 flex-row min-h-0">
            <If when={wide() || panel() === "sources"}>
              <Sources />
            </If>
            <If when={wide() || inReader()}>
              <If when={!narrow() || !selected()}>
                <Queue />
              </If>
              <If
                when={!!selected()}
                else={
                  <If when={!narrow()}>
                    <Empty first={!feeds().length} />
                  </If>
                }
              >
                <Detail />
              </If>
            </If>
          </View>
        </If>
        <Player />
      </If>
    </View>
  );
}
mount(App);
