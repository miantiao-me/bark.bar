import { groupKey, groupLabel, priority, threads, type Group, type Message } from "./bark.ts";
import { load, pageSize } from "./inbox.ts";

type Unavailable = "loading" | "setup" | "plus" | "failed";
type Loaded = Pick<Awaited<ReturnType<typeof load>>, "messages" | "cache" | "newest"> & {
  status: "ready" | "partial" | "paused";
  multiple: boolean;
  limit: number;
  history: "end" | "more" | "loading";
  activity?: { id: string; expiresAt: number };
};
type Reading = {
  selected?: string;
  order?: Map<string, number>;
  archive?: { filter?: string; reveal?: string };
};

let source: Unavailable | Loaded = "loading";
let reading: Reading = {};
let generation = 0;
let zh = false;
let read = new Set<string>();
let notify = true;
const alerts = new Map<string, Notification>();

function dismiss(id: string) {
  alerts.get(id)?.close();
  alerts.delete(id);
}

function clearAlerts() {
  for (const id of alerts.keys()) dismiss(id);
}

export function setNotifications(enabled: boolean) {
  notify = enabled;
  if (!enabled) clearAlerts();
}

// Windows reserves 64 UTF-16 units for the title, including the terminator.
function shorten(text: string, limit: number) {
  if (text.length <= limit) return text;
  return text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, "") + "…";
}

function announce(fresh: Message[], multiple: boolean) {
  if (!notify || !fresh.length || typeof Notification !== "function") return;
  const [m] = fresh;
  const count = fresh.length > 1 ? fresh.length + (zh ? " 条新消息" : " new messages") : "";
  const group = shorten(groupLabel(m, multiple), 32);
  const title = [count, group, m.title || m.subtitle]
    .filter(Boolean)
    .join(" · ")
    .replace(/\s+/g, " ");
  try {
    // The host retains notifications even after the OS hides them. Keep at most one page.
    if (alerts.size >= pageSize) dismiss(alerts.keys().next().value!);
    alerts.set(
      m.id,
      new Notification(shorten(title, 63), {
        body: m.preview.replace(/\s+/g, " ").trim(),
        tag: m.id,
      }),
    );
  } catch {
    // System notification permissions must not affect inbox access.
  }
}

export async function openNotification(id: string) {
  if (!alerts.has(id)) return;
  try {
    await $metrix.panel.open();
  } catch {
    return;
  }
  const s = reader();
  const message = s.messages.find((m) => m.id === id);
  if (!message) return;
  if (s.archive && s.filter && s.filter.key !== groupKey(message)) delete s.archive.filter;
  s.select(message);
}

export function initialize(locale: string) {
  zh = /^zh(?:$|[-_](?:hans|cn|sg)(?:[-_]|$))/i.test(locale);
  try {
    read = new Set(JSON.parse(localStorage.getItem("read") || "[]"));
  } catch {
    read.clear();
  }
}

export function closePanel() {
  reading = {};
}

export function stop() {
  generation++;
  clearAlerts();
  closePanel();
}

function reset(status: Unavailable) {
  clearAlerts();
  source = status;
  closePanel();
}

export async function refresh() {
  const current = ++generation;
  const previous = typeof source === "object" ? source : undefined;
  const limit = previous?.limit ?? pageSize;
  try {
    const allowed = await $metrix.caniuse("inbox.boxes");
    if (current !== generation) return;
    if (!allowed) return reset($metrix.subscription?.() === "free" ? "plus" : "setup");

    const { boxes, partial, messages, cache, newest, hasMore } = await load(
      $metrix.inbox,
      previous?.cache,
      limit,
    );
    if (current !== generation) return;
    if (!boxes.length) return reset("setup");

    // A failed first listing has no baseline. A successful empty listing has sequence zero.
    const fresh = messages.filter(
      (m) =>
        m.seq > (previous?.newest.get(m.box) ?? Infinity) &&
        m.level !== "passive" &&
        !read.has(m.id),
    );
    for (const { id } of boxes) {
      const last = previous?.newest.get(id);
      if (last !== undefined) newest.set(id, Math.max(last, newest.get(id) ?? 0));
    }
    let activity = previous?.activity;
    if (fresh.length) activity = { id: fresh[0].id, expiresAt: Date.now() + 8000 };
    else if (activity && !cache.get(activity.id)) activity = undefined;
    source = {
      status: partial ? "partial" : boxes.every((box) => box.paused) ? "paused" : "ready",
      multiple: boxes.length > 1,
      messages,
      cache,
      newest,
      limit,
      history: hasMore ? "more" : "end",
      activity,
    };

    for (const id of alerts.keys()) if (!cache.get(id)) dismiss(id);
    announce(fresh, source.multiple);
    if (!messages.length) return closePanel();
    if (reading.selected && !cache.get(reading.selected)) reading.selected = undefined;
    const filter = reading.archive?.filter;
    if (filter && !messages.some((m) => groupKey(m) === filter)) reading.archive = {};
  } catch {
    if (current === generation) reset("failed");
  }
}

async function older() {
  if (typeof source !== "object" || source.history !== "more") return;
  source.history = "loading";
  source.limit += pageSize;
  $metrix.invalidate();
  await refresh();
}

function mark(items: Message[]) {
  if (typeof source !== "object") return;
  for (const m of items) {
    read.add(m.id);
    dismiss(m.id);
  }
  if (source.activity && read.has(source.activity.id)) source.activity = undefined;
  if (read.size > 500) {
    for (const id of read) if (!source.cache.has(id)) read.delete(id);
  }
  try {
    localStorage.setItem("read", JSON.stringify([...read]));
  } catch {
    $metrix.toast(zh ? "无法保存已读状态" : "Couldn’t save read status");
  }
  $metrix.invalidate();
}

export function reader() {
  const data = typeof source === "object" ? source : undefined;
  const messages = data?.messages ?? [];
  const session = reading;
  const { archive, order } = session;
  const groups = threads(messages, read, order);
  const filter = archive?.filter ? groups.find((g) => g.key === archive.filter) : undefined;
  const pinned = session.selected && messages.find((m) => m.id === session.selected);
  const group = filter ?? (pinned ? groups.find((g) => g.items.includes(pinned)) : groups.at(0));
  const selected = pinned || group?.lead;
  const feed = archive ? (filter?.items ?? messages) : (group?.items ?? []);
  const index = selected ? feed.indexOf(selected) : -1;
  const activity =
    data?.activity && data.activity.expiresAt > Date.now() ? data.activity : undefined;

  // Freeze group positions on the first explicit read, until the panel closes.
  function markInPanel(items: Message[]) {
    session.order ??= new Map(groups.map((g, i) => [g.key, i]));
    mark(items);
  }

  function select(m: Message) {
    session.selected = m.id;
    if (archive) archive.reveal = m.id;
    markInPanel([m]);
  }

  async function copy(m: Message, inPanel: boolean) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": new Blob([m.copy], { type: "text/plain" }) }),
      ]);
    } catch {
      $metrix.toast(zh ? "复制失败" : "Couldn’t copy");
      return;
    }
    if (inPanel) {
      // Pin the preview unless the reader moved on while the clipboard was busy.
      session.selected ??= m.id;
      markInPanel([m]);
    } else mark([m]);
    $metrix.toast(zh ? "已复制" : "Copied");
  }

  return {
    zh,
    status: typeof source === "string" ? source : source.status,
    history: data?.history ?? "end",
    multiple: data?.multiple,
    messages,
    groups,
    read,
    selected,
    group,
    archive,
    filter,
    feed,
    index,
    page: (step: 1 | -1) => select(feed[(index + feed.length + step) % feed.length]),
    count: groups.reduce((sum, g) => sum + g.unread, 0),
    urgent: groups.some((g) => g.unread && priority(g.lead) > 1),
    activity,
    notification: activity ? messages.find((m) => m.id === activity.id) : messages.at(0),
    refresh,
    older,
    select,
    copy,
    markAll: () => markInPanel(messages),
    selectGroup(g: Group) {
      if (archive) archive.filter = g.key;
      select(g.lead);
    },
    showAll: () => {
      session.archive = {};
      $metrix.invalidate();
    },
    toggleArchive: () => {
      if (!archive) session.selected = selected?.id;
      session.archive = archive ? undefined : {};
      $metrix.invalidate();
    },
    channelVisible: (visible: boolean) => {
      if (visible && archive?.reveal && archive.reveal === selected?.id) {
        delete archive.reveal;
        $metrix.invalidate();
      }
    },
  };
}
export type Reader = ReturnType<typeof reader>;
