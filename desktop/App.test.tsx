import { expect, open, test } from "nsh/test";

const feed = {
  subscriptionId: "one",
  feedId: "rss",
  title: "Long reads",
  unreadCount: 2,
  feedUrl: "https://example.org/feed",
};
const articles = ["First article", "Second article"].map((title, i) => ({
  title,
  entryId: String(i),
  feedId: feed.feedId,
  feedTitle: feed.title,
  contentHtml: `<p>Body ${i}</p>`,
  sortAtUs: 1,
  isRead: false,
  isStarred: false,
}));
async function reader(phone = false, feeds = [feed]) {
  const calls: string[] = [];
  const app = await open("./App.tsx", {
    width: phone ? 390 : 1200,
    height: 800,
    platform: phone ? "android" : "linux",
    modules: {
      "raindrop-desktop/native": {
        "Reader.command": (action: string, payload: string) => {
          calls.push(action);
          const args = JSON.parse(payload);
          switch (action) {
            case "open":
              return JSON.stringify({
                data: { preferences: { theme: "System", language: "English" }, feeds },
              });
            case "entries":
              if (args.search && !args.feed) throw new Error("Search requires a feed");
              return JSON.stringify({
                data: { items: !feeds.length || args.search ? [] : articles, nextCursor: null },
              });
            case "entry":
              return JSON.stringify({ data: articles[Number(args.id)] });
            case "patch":
              return JSON.stringify({ data: { ...articles[Number(args.id)], ...args.patch } });
            case "connections":
              return JSON.stringify({ data: { current: null, profiles: [], pending: [] } });
            default:
              throw new Error(`Unexpected command ${action}`);
          }
        },
      },
    },
  });
  return { app, calls };
}

test("first use goes straight to a local subscription without connecting", async () => {
  const { app, calls } = await reader(true, []);
  await app.waitFor("Add your first feed");
  await app.press("text:Add feed");
  await app.waitFor("label:Feed URL");
  await app.type("label:Feed URL", feed.feedUrl);
  expect(calls.join(",")).toBe("open,entries");
});
test("keyboard navigation, local flags and search never fetch subscriptions again", async () => {
  const { app, calls } = await reader();
  await app.waitFor("First article");
  await app.keyboard.press("j");
  await app.waitFor("label:Mark read");
  await app.keyboard.press("m");
  await app.waitFor("label:Mark unread");
  await app.keyboard.press("s");
  await app.waitFor("label:Unstar");
  await app.keyboard.press("j");
  await app.waitFor("label:Mark read");
  await app.type("id:search", "missing");
  await app.waitFor("No matches");
  expect(calls.join(",")).toBe("open,entries,entry,patch,patch,entry,entries");
});
test("phone back returns to the queue, not a server login", async () => {
  const { app } = await reader(true);
  await app.waitFor("Second article");
  await app.press("label:Second article");
  await app.waitFor("label:Back");
  await app.press("label:Back");
  await app.waitFor("First article");
  expect(app.shows("label:Back")).toBe(false);
});

test("search waits for a source before querying a multi-feed library", async () => {
  const { app, calls } = await reader(true, [
    feed,
    { ...feed, feedId: "news", subscriptionId: "two", title: "Short news" },
  ]);
  await app.waitFor("First article");
  await app.type("id:search", "missing");
  await app.waitFor("Select a feed to search");
  expect(calls.join(",")).toBe("open,entries");
  await app.press("label:Short news");
  await app.waitFor("No matches");
  expect(calls.join(",")).toBe("open,entries,entries");
});

test("sync is opt-in and viewing the form does not make an import or a login", async () => {
  const { app, calls } = await reader();
  await app.waitFor("First article");
  await app.press("label:Settings");
  await app.press("label:Sync feed URLs");
  await app.waitFor("label:Server URL");
  expect(calls.join(",")).toBe("open,entries,connections");
});
