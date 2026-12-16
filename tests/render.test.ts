import assert from "node:assert/strict";
import { afterEach, test, vi } from "vite-plus/test";
import type { Inbox } from "../src/inbox.ts";
import type { h } from "../src/ui.ts";
import { box, entry } from "./fixtures.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

type Node = ReturnType<typeof h>;
function find(node: Node, key: string): Node | undefined {
  if (node.props.key === key) return node;
  for (const child of node.children ?? []) {
    const hit = find(child as Node, key);
    if (hit) return hit;
  }
}

function walk(node: Node, visit: (node: Node) => void) {
  visit(node);
  for (const child of node.children ?? []) walk(child as Node, visit);
}

function assertUiContract(root: Node) {
  walk(root, (node) => {
    assert.equal(node.props.tw, undefined, `unexpected tw on ${node.type}`);
    if (node.type !== "ButtonBase") return;
    if (node.props.disabled) {
      assert.equal(typeof node.props.opacity, "number");
      assert.ok((node.props.opacity as number) < 1);
      assert.equal(node.props.hover, undefined);
      assert.equal(node.props.pressed, undefined);
    } else {
      const focusVisible = node.props.focusVisible as Record<string, unknown> | undefined;
      assert.ok(focusVisible && typeof focusVisible.borderColor === "string");
      assert.ok(node.props.hover);
      assert.ok(node.props.pressed);
    }
  });
}

async function setup(options?: {
  locale?: string | (() => Promise<string>);
  localeSupported?: boolean;
  navigatorLanguage?: string;
  initialStorage?: Record<string, string>;
  storageThrowOnGet?: boolean;
  storageThrowOnSet?: boolean;
}) {
  const storage = new Map<string, string>(Object.entries(options?.initialStorage ?? {}));
  const alerts: { title: string; body: string; tag: string }[] = [];
  vi.stubGlobal(
    "Notification",
    class {
      tag: string;
      constructor(title: string, options: { body: string; tag: string }) {
        this.tag = options.tag;
        alerts.push({ title, ...options });
      }
      close() {
        const index = alerts.findIndex((alert) => alert.tag === this.tag);
        if (index >= 0) alerts.splice(index, 1);
      }
    },
  );
  if (options?.navigatorLanguage !== undefined) {
    vi.stubGlobal("navigator", { language: options.navigatorLanguage });
  }
  const list = [entry(2), entry(1)];
  const read = vi.fn<Inbox["read"]>(async (_box: string, n: number) =>
    new TextEncoder().encode(
      "body=message" + n + "&level=" + (n === 1 ? "critical" : n === 4 ? "passive" : "active"),
    ),
  );
  const locale = options?.locale ?? "zh-Hans";
  const host = {
    platform: "darwin",
    system: typeof locale === "function" ? locale : async () => locale,
    caniuse: vi.fn<typeof $metrix.caniuse>(async (name: string) =>
      name === "app.locale" ? (options?.localeSupported ?? true) : true,
    ),
    subscription: () => "plus",
    inbox: { boxes: async () => [box], list: async () => list, read },
    panel: { open: vi.fn<typeof $metrix.panel.open>().mockResolvedValue(undefined) },
    invalidate: vi.fn<typeof $metrix.invalidate>(),
    toast: vi.fn<typeof $metrix.toast>(),
  };
  vi.stubGlobal("$metrix", host);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => {
      if (options?.storageThrowOnGet) throw new Error("Denied");
      return storage.get(k);
    },
    setItem: (k: string, v: string) => {
      if (options?.storageThrowOnSet) throw new Error("Quota");
      storage.set(k, v);
    },
  });
  const app = await import("../src/index.ts");
  await app.scheduled({ reason: "initial" });
  return {
    app,
    alerts,
    host,
    storage,
    list,
    click: (key: string) =>
      (find(app.render().panel, key)!.props.onClick as () => void | Promise<void>)(),
  };
}

test("a burst announces only the newest non-passive push and a click selects it across groups", async () => {
  const { app, alerts, host, list, click, storage } = await setup();
  assert.equal(alerts.length, 0);
  await click("toggle-history");
  await click("group-main:2");
  list.unshift(entry(5), entry(4), entry(3));
  host.inbox.read.mockImplementation(async (_, seq) =>
    new TextEncoder().encode(
      seq === 5
        ? "body=quiet&level=passive"
        : seq === 4
          ? "group=CI&title=Deploy&markdown=**Ready**&copy=secret"
          : "body=earlier&level=critical",
    ),
  );
  await app.event("inboxchange");
  await app.scheduled({ reason: "interval" });
  assert.deepEqual(alerts, [{ title: "2 条新消息 · CI · Deploy", body: "Ready", tag: "main:4" }]);
  assert.ok(find(app.render().panel, "read-main:1"));
  assert.equal(host.panel.open.mock.calls.length, 0);
  list.unshift(entry(6));
  await app.event("inboxchange");
  await app.event("system", { type: "notification.click", tag: alerts[0].tag });
  assert.equal(host.panel.open.mock.calls.length, 1);
  assert.ok(find(app.render().panel, "timeline-all"));
  assert.ok(find(app.render().panel, "read-main:4"));
  assert.equal(storage.get("read"), '["main:1","main:4"]');
  assert.deepEqual(
    alerts.map((n) => n.tag),
    ["main:6"],
  );
});

test("system alerts follow the setting independently of the notch and do not replay", async () => {
  const { app, alerts, host, list } = await setup();
  const toggle = (notify: boolean) =>
    app.scheduled({ reason: "inputs-changed", inputs: { notify } });
  await toggle(false);
  list.unshift(entry(3));
  await app.event("inboxchange");
  assert.equal(app.render().notch?.activity?.id, "main:3");
  await toggle(true);
  list.unshift(entry(4));
  await app.event("inboxchange");
  assert.equal(alerts.length, 0);
  host.platform = "linux";
  list.unshift(entry(5));
  await app.event("inboxchange");
  assert.deepEqual(alerts, [{ title: "Main", body: "message5", tag: "main:5" }]);
  assert.equal(app.render().notch, undefined);
  await toggle(false);
  assert.equal(alerts.length, 0);
  await app.event("system", { type: "notification.click", tag: "main:5" });
  assert.equal(host.panel.open.mock.calls.length, 0);
});

test("notification and panel errors leave the inbox usable and the message unread", async () => {
  const { app, alerts, host, list, storage } = await setup();
  list.unshift(entry(3));
  await app.event("inboxchange");
  host.panel.open.mockRejectedValueOnce(new Error("Unavailable"));
  await app.event("system", { type: "notification.click", tag: alerts[0].tag });
  assert.equal(storage.has("read"), false);
  vi.stubGlobal(
    "Notification",
    class {
      constructor() {
        throw new Error("Denied");
      }
    },
  );
  list.unshift(entry(5));
  await app.event("inboxchange");
  assert.equal(app.render().tray.title, "4");
  assert.equal(app.render().notch?.activity?.id, "main:5");
  assert.equal(app.render().tray.error, undefined);
});

test("long group names leave room for a title in a Windows tray notification", async () => {
  const { app, host, alerts, list } = await setup();
  host.platform = "windows";
  list.unshift(entry(3));
  host.inbox.read.mockResolvedValueOnce(
    new TextEncoder().encode(
      JSON.stringify({
        group: "🚀".repeat(30),
        title: "Deploy\n" + "📦".repeat(30),
        body: "Done\n\nAll regions",
      }),
    ),
  );
  await app.event("inboxchange");
  const [{ title, body }] = alerts;
  assert.ok(title.length <= 63);
  assert.match(title, /^🚀+… · Deploy 📦+…$/u);
  assert.equal(body, "Done All regions");
});

test("continued arrivals retire old notifications and losing access withdraws the rest", async () => {
  const { app, host, list, alerts, click } = await setup();
  for (let i = 3; i <= 33; i++) list.unshift(entry(i));
  await app.event("inboxchange");
  await click("toggle-history");
  await click("older");
  for (let i = 34; i <= 103; i++) {
    list.unshift(entry(i));
    await app.event("inboxchange");
    assert.ok(alerts.length < 64);
  }
  assert.equal(alerts.at(-1)?.tag, "main:103");
  await app.event("system", { type: "notification.click", tag: "main:33" });
  assert.equal(host.panel.open.mock.calls.length, 0);
  host.caniuse.mockResolvedValue(false);
  await app.event("subscription");
  assert.equal(alerts.length, 0);
});

test("preview is unread, explicit navigation persists only IDs and a new push leaves selection intact", async () => {
  const { app, storage, list, click, host } = await setup();
  assert.equal(app.render().tray.title, "2");
  assert.equal(app.render().notch?.activity, undefined);
  assert.match(JSON.stringify(app.render().panel), /紧急/);
  assert.match(JSON.stringify(app.render().notch), /message2/);
  await click("arrow-left-s-line");
  assert.equal(storage.get("read"), '["main:2"]');
  list.unshift(entry(3));
  await app.event("inboxchange");
  assert.equal(app.render().notch?.activity?.id, "main:3");
  assert.match(JSON.stringify(app.render().panel), /message2/);
  assert.equal(host.inbox.read.mock.calls.length, 3);
  await click("check-double-line");
  assert.equal(app.render().tray.title, "");
  list.unshift(entry(4));
  await app.event("inboxchange");
  assert.equal(app.render().notch?.activity, undefined);
  assert.equal(app.render().tray.title, "1");
  vi.resetModules();
  const restarted = await import("../src/index.ts");
  await restarted.scheduled({ reason: "initial" });
  assert.equal(restarted.render().tray.title, "1");
  host.platform = "linux";
  assert.equal(restarted.render().notch, undefined);
});

test("loss of access clears the panel and supersedes an earlier refresh", async () => {
  const { app, host } = await setup();
  let release!: (value: boolean) => void;
  host.caniuse.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const pending = app.event("inboxchange");
  host.caniuse.mockResolvedValue(false);
  await app.event("subscription");
  release(true);
  await pending;
  const output = JSON.stringify(app.render());
  assert.match(output, /选择收件箱/);
  assert.doesNotMatch(output, /message1/);
});

test("only a user click copies the exact Bark copy value and marks the message read", async () => {
  const write = vi
    .fn<(items: Record<string, Blob>[]) => Promise<void>>()
    .mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { write } });
  vi.stubGlobal(
    "ClipboardItem",
    class {
      constructor(items: Record<string, Blob>) {
        return items;
      }
    },
  );
  const { app, list, host, click } = await setup();
  list.unshift(entry(3));
  host.inbox.read.mockResolvedValueOnce(
    new TextEncoder().encode("body=hello&copy=+007+&autoCopy=1&level=critical"),
  );
  await app.event("inboxchange");
  assert.equal(write.mock.calls.length, 0);
  write.mockRejectedValueOnce(new Error("Denied"));
  await click("file-copy-line");
  assert.deepEqual(host.toast.mock.calls, [["复制失败"]]);
  assert.equal(app.render().tray.title, "3");
  await click("file-copy-line");
  assert.deepEqual(host.toast.mock.calls, [["复制失败"], ["已复制"]]);
  assert.equal(await write.mock.calls[1][0][0]["text/plain"].text(), " 007 ");
  assert.equal(app.render().tray.title, "2");
});

test("channel selection updates the receiver, and the hour ring remains lit after reading", async () => {
  vi.useFakeTimers({ now: 4000 });
  const { app, host, list, click } = await setup();
  list.unshift(entry(3));
  host.inbox.read.mockResolvedValueOnce(new TextEncoder().encode("body=channel3&group=Team"));
  await app.event("inboxchange");
  const screen = () => app.render().panel;
  assert.equal(find(screen(), "glyph")?.props.label, "03");
  assert.ok(find(screen(), "read-main:1"));
  await click("group-main:3");
  assert.ok(find(screen(), "read-main:3"));
  assert.equal(find(screen(), "arrow-right-s-line")?.props.disabled, true);
  assert.equal(find(screen(), "glyph")?.props.label, "02");
  const before = find(screen(), "glyph")!.props.commands as { op: string }[];
  await click("check-double-line");
  assert.equal(find(screen(), "glyph")?.props.label, "00");
  assert.equal(find(screen(), "check-double-line")?.props.disabled, true);
  const after = find(screen(), "glyph")!.props.commands as { op: string }[];
  assert.deepEqual(
    after.filter((c) => c.op === "path"),
    before.filter((c) => c.op === "path"),
  );
});

test("opening history keeps the pager, sorts by time, filters by channel and opens details on the left", async () => {
  const { app, list, click, host } = await setup();
  list.unshift(entry(3));
  host.inbox.read.mockResolvedValueOnce(new TextEncoder().encode("body=Team+news&group=Team"));
  await app.event("inboxchange");
  await click("toggle-history");
  const panel = () => app.render().panel;
  const feed = find(panel(), "timeline-all")!;
  assert.deepEqual(
    feed.children.map((child) => (child as Node).props.key),
    ["item-main:3", "item-main:2", "item-main:1"],
  );
  assert.ok(find(find(panel(), "receiver")!, "read-main:1"));
  assert.equal(app.render().tray.title, "3");
  await click("item-main:3");
  assert.ok(find(find(panel(), "receiver")!, "read-main:3"));
  assert.equal(app.render().tray.title, "2");
  await click("arrow-right-s-line");
  assert.ok(find(panel(), "read-main:2"));
  await click("group-main:3");
  assert.ok(!find(panel(), "item-main:2"));
  assert.ok(find(panel(), "item-main:3"));
  await click("show-all");
  assert.ok(find(panel(), "item-main:2"));
  await click("close-history");
  assert.ok(!find(panel(), "history"));
  assert.ok(find(panel(), "read-main:3"));
  await click("toggle-history");
  await app.event("panel", { open: false });
  assert.ok(!find(panel(), "history"));
});

test("scrolling beyond 100 entries keeps the current message, deduplicates loads and does not announce history", async () => {
  const { list, host, alerts } = await setup();
  for (let i = 3; i <= 107; i++) list.unshift(entry(i));
  host.inbox.list = async (_id?: string, options?: { limit: number; before?: number }) =>
    list.filter((m) => m.seq < (options?.before ?? Infinity)).slice(0, options?.limit);
  vi.resetModules();
  const session = await import("../src/index.ts");
  await session.scheduled({ reason: "initial" });
  const panel = () => session.render().panel;
  (find(panel(), "toggle-history")!.props.onClick as () => void)();
  const end = find(panel(), "timeline-all")!.props.onEndReached as () => Promise<void>;
  await Promise.all([end(), end()]);
  assert.equal(session.render().tray.title, "60");
  assert.ok(find(panel(), "item-main:48"));
  assert.ok(!find(panel(), "item-main:47"));
  await end();
  await end();
  assert.equal(find(panel(), "glyph")?.props.label, "107");
  assert.ok(find(panel(), "item-main:1"));
  assert.ok(find(panel(), "read-main:107"));
  assert.ok(!find(panel(), "older"));
  assert.equal(session.render().notch?.activity, undefined);
  assert.equal(alerts.length, 0);
  assert.equal(host.inbox.read.mock.calls.length, 109);
});

test("an unrelated first page offers older Bark messages without opening an empty list", async () => {
  const { app, host, list, click } = await setup();
  for (let i = 3; i <= 32; i++) list.unshift(entry(i));
  host.inbox.read.mockResolvedValue(new TextEncoder().encode("{}"));
  await app.event("inboxchange");
  assert.match(JSON.stringify(app.render().panel), /加载更早的消息/);
  assert.equal(app.render().tray.title, "");
  host.inbox.read.mockResolvedValue(new TextEncoder().encode("body=earlier"));
  await click("browse-older");
  assert.ok(find(app.render().panel, "read-main:2"));
  assert.equal(app.render().tray.title, "2");
  assert.equal(app.render().notch?.activity, undefined);
});

test("the notch bounds long previews and the receiver retains the full message", async () => {
  const { app, host, list, click } = await setup();
  const fields = {
    title: "Title ".repeat(80).trim(),
    subtitle: "Topic ".repeat(60).trim(),
    body: "Body ".repeat(600).trim(),
    level: "critical",
  };
  list.unshift(entry(3));
  host.inbox.read.mockResolvedValueOnce(new TextEncoder().encode(JSON.stringify(fields)));
  await app.event("inboxchange");
  const preview = find(app.render().notch!.expanded, "main:3")!;
  const full = find(app.render().panel, "main:3")!;
  for (const [value, lines] of [
    [fields.title, 2],
    [fields.subtitle, 1],
    [fields.body, 3],
  ] as const) {
    const limits = (node: Node) => {
      const text = (node.children as Node[]).find((n) => n.props.text === value)!;
      return text.props.singleLine ? 1 : text.props.maxLines;
    };
    assert.equal(limits(preview), lines);
    assert.equal(limits(full), undefined);
  }
  await click("check-double-line");
  assert.equal(app.render().notch?.compact.trailing.props.text, "0");
  assert.equal(app.render().tray.title, "");
});

test("paging across groups reveals the selected channel once and then allows free scrolling", async () => {
  const { app, list, click, host } = await setup();
  for (let i = 3; i <= 12; i++) list.unshift(entry(i));
  host.inbox.read.mockImplementation(async (_, i) =>
    new TextEncoder().encode("body=test&group=" + i),
  );
  await app.event("inboxchange");
  await click("toggle-history");
  await click("item-main:4");
  const channel = () => find(app.render().panel, "channel-main:4")!;
  assert.ok(find(channel(), "group-main:4"));
  const appeared = channel().props.onInView as (visible: boolean) => void;
  appeared(false);
  assert.equal(channel().props.scrollIntoView, true);
  appeared(true);
  assert.equal(channel().props.scrollIntoView, undefined);
  assert.ok(find(app.render().panel, "read-main:4"));
});

test("a form push renders in the reader and notch without embedding sender images", async () => {
  const { app, host, list, click } = await setup();
  const markdown =
    "**Ready** · [Log](https://example.com)\n\n![Map](https://example.com/map.png)\n\n![Trace][id]\n\n[id]: https://example.com/trace.png";
  list.unshift(entry(3));
  host.inbox.read.mockResolvedValueOnce(
    new TextEncoder().encode(new URLSearchParams({ markdown, level: "critical" }).toString()),
  );
  await app.event("inboxchange");
  await click("toggle-history");
  const { panel, notch, tray } = app.render();
  assert.equal(tray.title, "3");
  for (const surface of [panel, notch!.expanded]) {
    const content = find(surface, "body-main:3")!.props.content as string;
    assert.equal(content, markdown.replaceAll("![", "["));
  }
  const row = JSON.stringify(find(panel, "item-main:3"));
  assert.match(row, /Ready · Log · Map · Trace/);
  assert.doesNotMatch(row, /https:|\*\*/);
});

test("a failed first listing stays silent on recovery, then announces new deliveries", async () => {
  const { app, host, list, alerts } = await setup();
  const archive = { ...box, id: "archive" };
  host.inbox.boxes = async () => [box, archive];
  let unavailable = true;
  host.inbox.list = async (id?: string) => {
    if (id !== archive.id) return list;
    if (unavailable) throw new Error("Offline");
    return [entry(10)];
  };
  await app.event("inboxchange");
  assert.ok(app.render().tray.error);
  unavailable = false;
  await app.event("inboxchange");
  assert.equal(app.render().tray.title, "3");
  assert.equal(app.render().notch?.activity, undefined);
  assert.equal(alerts.length, 0);
  list.unshift(entry(11));
  await app.event("inboxchange");
  assert.equal(app.render().notch?.activity?.id, "main:11");
  assert.deepEqual(
    alerts.map((alert) => alert.tag),
    ["main:11"],
  );
});

test("a filtered reader stays in its group when the selected message drops out", async () => {
  const { app, host, list, click } = await setup();
  list.unshift(entry(5), entry(4), entry(3));
  host.inbox.read.mockImplementation(async (_, seq) =>
    new TextEncoder().encode("body=preview&group=" + (seq === 5 ? "News" : "Work")),
  );
  await app.event("inboxchange");
  await click("toggle-history");
  await click("group-main:4");
  list.splice(1, 1);
  await app.event("inboxchange");
  const panel = app.render().panel;
  assert.ok(find(panel, "item-main:3"));
  assert.ok(find(panel, "read-main:3"));
  assert.equal(find(panel, "arrow-right-s-line")?.props.disabled, true);
  assert.equal(app.render().tray.title, "4");
  list.splice(1, 1);
  await app.event("inboxchange");
  assert.ok(find(app.render().panel, "timeline-all"));
  assert.ok(find(app.render().panel, "read-main:1"));
});

test("an unbound host without subscription details still offers inbox setup", async () => {
  const { app, host } = await setup();
  host.caniuse.mockResolvedValue(false);
  vi.stubGlobal("$metrix", { ...host, subscription: undefined });
  await app.event("subscription");
  assert.ok(find(app.render().panel, "bind"));
  assert.equal(app.render().tray.error, undefined);
});

test("a code tap copies only digits while the copy key keeps the sender's text", async () => {
  const copied: string[] = [];
  vi.stubGlobal("navigator", {
    clipboard: {
      write: async (items: Record<string, Blob>[]) => {
        copied.push(await items[0]["text/plain"].text());
      },
    },
  });
  vi.stubGlobal(
    "ClipboardItem",
    class {
      constructor(items: Record<string, Blob>) {
        return items;
      }
    },
  );
  const { app, host, list, click } = await setup();
  list.unshift(entry(3));
  host.inbox.read.mockResolvedValueOnce(
    new TextEncoder().encode(
      JSON.stringify({
        title: "登录验证码",
        body: "验证码：004829，5 分钟内有效",
        copy: "original",
        level: "critical",
      }),
    ),
  );
  await app.event("inboxchange");
  const before = app.render();
  assert.ok(find(before.notch!.expanded, "code-main:3"));
  assert.match(JSON.stringify(before.panel), /5 分钟内有效/);
  assert.doesNotMatch(JSON.stringify(before.panel), /验证码：004829/);
  assert.equal(before.tray.title, "3");
  await click("code-main:3");
  assert.equal(app.render().tray.title, "2");
  await click("file-copy-line");
  assert.deepEqual(copied, ["004829", "original"]);
});

test("repeated refresh clicks share a single inbox load", async () => {
  const { host, click } = await setup();
  host.caniuse.mockClear();
  await Promise.all([click("refresh-line"), click("refresh-line")]);
  assert.equal(host.caniuse.mock.calls.length, 1);
});

test("English locale, underscore zh_CN and app.locale fallback resolve cleanly", async () => {
  const en = await setup({ locale: "en-US" });
  assert.match(JSON.stringify(en.app.render().panel), /Urgent/);
  assert.doesNotMatch(JSON.stringify(en.app.render().panel), /紧急通知/);
  vi.resetModules();

  const underscore = await setup({ locale: "zh_CN" });
  assert.match(JSON.stringify(underscore.app.render().panel), /紧急通知/);
  vi.resetModules();

  const rejected = await setup({
    locale: async () => {
      throw new Error("Unavailable");
    },
    navigatorLanguage: "zh_SG",
  });
  assert.match(JSON.stringify(rejected.app.render().panel), /紧急通知/);
  vi.resetModules();

  const unsupported = await setup({
    localeSupported: false,
    navigatorLanguage: "en-GB",
  });
  assert.match(JSON.stringify(unsupported.app.render().panel), /Urgent/);
});

test("frameless headers drag only outside buttons and Escape closes history", async () => {
  const { app, click } = await setup();
  const initialShortcuts = app.render().panel.props.shortcuts as Record<string, () => void>;
  assert.equal(initialShortcuts.Escape, undefined);

  await click("toggle-history");
  const expanded = app.render().panel;
  const dragZones: Node[] = [];
  walk(expanded, (node) => {
    if (node.props.dragWindow === true) dragZones.push(node);
  });
  assert.equal(dragZones.length, 2);
  for (const zone of dragZones) {
    walk(zone, (node) => {
      assert.notEqual(node.type, "ButtonBase");
    });
  }

  const expandedShortcuts = expanded.props.shortcuts as Record<string, () => void>;
  assert.equal(typeof expandedShortcuts.Escape, "function");
  expandedShortcuts.Escape();
  assert.ok(!find(app.render().panel, "history"));
  assert.equal((app.render().panel.props.shortcuts as Record<string, unknown>).Escape, undefined);
});

test("failed inbox load shows an in-place retry button that recovers", async () => {
  const { app, host, click } = await setup({ locale: "en-US" });
  host.inbox.boxes = async () => {
    throw new Error("Network");
  };
  await app.event("inboxchange");
  const failed = app.render().panel;
  assert.ok(find(failed, "retry"));
  assert.match(JSON.stringify(failed), /Retry/);
  assertUiContract(failed);

  host.inbox.boxes = async () => [box];
  await click("retry");
  assert.ok(find(app.render().panel, "read-main:1"));
});

test("lifecycle stop withdraws pending notifications and discards in-flight refreshes", async () => {
  const { app, alerts, host, list } = await setup();
  list.unshift(entry(3));
  await app.event("inboxchange");
  assert.equal(alerts.length, 1);

  let release!: () => void;
  host.inbox.boxes = () =>
    new Promise((resolve) => {
      release = () => resolve([box]);
    });
  list.unshift(entry(4));
  const pending = app.event("inboxchange");
  await Promise.resolve();
  await app.event("lifecycle", { type: "stop" });
  assert.equal(alerts.length, 0);
  release();
  await pending;
  assert.equal(alerts.length, 0);
});

test("localStorage errors degrade gracefully and read set trims beyond 500 IDs", async () => {
  const failing = await setup({
    locale: "en-US",
    storageThrowOnGet: true,
    storageThrowOnSet: true,
  });
  await failing.click("check-line");
  assert.deepEqual(failing.host.toast.mock.calls, [["Couldn’t save read status"]]);
  vi.resetModules();

  const staleIds = Array.from({ length: 500 }, (_, i) => "old:" + i);
  const { storage, click } = await setup({
    initialStorage: { read: JSON.stringify(staleIds) },
  });
  await click("check-line");
  assert.deepEqual(JSON.parse(storage.get("read") ?? "[]"), ["main:1"]);
});

test("UI contract holds across receiver, history, notch, code button and loading older states", async () => {
  const { app, host, list, click } = await setup();
  for (let i = 3; i <= 35; i++) list.unshift(entry(i));
  host.inbox.read.mockImplementation(async (_, seq) =>
    new TextEncoder().encode(
      seq === 35 ? "title=Login&body=Verification+code:+123456&level=critical" : "body=msg" + seq,
    ),
  );
  await app.event("inboxchange");
  await click("toggle-history");

  const populated = app.render();
  assertUiContract(populated.panel);
  assertUiContract(populated.notch!.expanded);

  // Inspect disabled older button while loading.
  let releaseOlder!: () => void;
  host.inbox.boxes = () =>
    new Promise((resolve) => {
      releaseOlder = () => resolve([box]);
    });
  const loadingOlder = click("older");
  await Promise.resolve();
  const loadingTree = app.render().panel;
  const olderBtn = find(loadingTree, "older")!;
  assert.equal(olderBtn.props.disabled, true);
  assert.equal(olderBtn.props.opacity, 0.45);
  assert.equal(olderBtn.props.hover, undefined);
  assert.equal(olderBtn.props.pressed, undefined);
  assertUiContract(loadingTree);
  releaseOlder();
  await loadingOlder;
});
