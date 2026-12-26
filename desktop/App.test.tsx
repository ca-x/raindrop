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
async function reader(phone = false, empty = false) {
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
                data: { preferences: { theme: "System", language: "English" }, feeds: empty ? [] : [feed] },
              });
            case "entries":
              return JSON.stringify({
                data: { items: empty || args.search ? [] : articles, nextCursor: null },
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
  const { app, calls } = await reader(true, true);
  await app.waitFor("Add your first feed");
  await app.press("text:Add feed");
  await app.waitFor("id:feed-url");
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
