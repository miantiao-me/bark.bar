const priorities = { critical: 3, timeSensitive: 2, active: 1, passive: 0 };

export type Push = {
  title: string;
  subtitle: string;
  body: string;
  markdown?: string;
  preview: string;
  group: string;
  copy: string;
  url?: URL;
  level: keyof typeof priorities;
};

// Leave ordinary notifications (especially multi-line logs) in their original layout.
const blockMarkup =
  /^ {0,3}(?:#{1,6}\s|>|[-+*]\s|\d+[.)]\s|[-=]{3,}|~~~|\|?[ \t]*:?-{3,}:?[ \t]*\|)/m;
const inlineMarkup = /`|\*\S|~~|(?:^|\s)_\S|\]\(|\]\[|^\[.+\]:|<https?:\/\//m;

function formatBody(body: string, explicit: boolean) {
  if (!explicit && !blockMarkup.test(body) && !inlineMarkup.test(body))
    return { preview: body.slice(0, 160) };

  // The native renderer fetches image destinations, including reference-style images.
  // Turn them into ordinary links before the host sees the Markdown.
  const markdown = body.replace(/!+(\[\]?)?/g, (run, bracket) =>
    bracket === "[]" ? "[↗]" : bracket || run,
  );
  const preview = markdown
    .slice(0, 512)
    .replace(/^[ \t]*(?:```|~~~|\[[^\]\n]+\]:).*$/gm, "")
    .replace(/^\|?[-: |]+\|[-: |]*$/gm, "")
    .replace(/^\|(.+)\|$/gm, (_, row: string) => row.replaceAll("|", " ").trim())
    .replace(/^[ \t]*(?:#{1,6}|>|[-+*]|\d+[.)])[ \t]+/gm, "")
    .replace(/\[([^\]\n]*)\](?:\([^\n)]*\)|\[[^\]\n]*\])/g, "$1")
    .replace(/(`+|\*{1,3}|~~)([^\n]+?)\1/g, "$2")
    .replace(/(^|\s)(_{1,2})([^\n]+?)\2(?=\s|$|[.,!?，。！？])/g, "$1$3")
    .trim()
    .replace(/\s*\n\s*/g, " · ")
    .replace(/[ \t]+/g, " ");
  return { markdown, preview: (preview || body).slice(0, 160) };
}

export type Message = Push & {
  id: string;
  box: string;
  boxName: string;
  seq: number;
  time: number;
};

function webLink(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  try {
    const target = new URL(url);
    if (!target.username && !target.password) return target;
  } catch {
    // A malformed optional link should not hide the notification.
  }
}

export function parsePush(raw: string): Push | null {
  let data: Record<string, unknown>;
  try {
    data = raw.trimStart().startsWith("{")
      ? JSON.parse(raw)
      : Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return null;
  }
  const field = (key: string) => (typeof data[key] === "string" ? data[key].trim() : "");
  const explicit = Boolean(field("markdown"));
  const body = explicit ? data.markdown : data.body;
  if (typeof body !== "string" || !body.trim()) return null;
  const level = field("level");
  return {
    body,
    ...formatBody(body, explicit),
    title: field("title"),
    subtitle: field("subtitle"),
    group: field("group"),
    copy: typeof data.copy === "string" && data.copy.trim() ? data.copy : body,
    url: webLink(field("url")),
    level:
      level === "critical" || level === "timeSensitive" || level === "passive" ? level : "active",
  };
}

export function priority(m: Message) {
  return priorities[m.level];
}

export function groupKey(m: Message) {
  return JSON.stringify([m.box, m.group]);
}

export function groupLabel(m: Message, multiple: boolean) {
  return m.group ? (multiple ? m.boxName + " / " : "") + m.group : m.boxName;
}

export type Group = { key: string; items: Message[]; lead: Message; unread: number };

export function threads(
  messages: Message[],
  read: Set<string>,
  order?: ReadonlyMap<string, number>,
) {
  const groups = new Map<string, Group>();
  const rank = (m: Message) => (read.has(m.id) ? -1 : priority(m));
  for (const m of messages) {
    const key = groupKey(m);
    let group = groups.get(key);
    if (!group) {
      group = { key, items: [], lead: m, unread: 0 };
      groups.set(key, group);
    }
    group.items.push(m);
    if (!read.has(m.id)) {
      group.unread++;
      if (priority(m) > rank(group.lead)) group.lead = m;
    }
  }
  const position = (key: string) => order?.get(key) ?? order?.size ?? 0;
  return [...groups.values()].sort(
    (a, b) =>
      position(a.key) - position(b.key) || rank(b.lead) - rank(a.lead) || b.lead.time - a.lead.time,
  );
}

export function rhythm(messages: Message[], now: number) {
  const bins = Array<number>(30).fill(0);
  for (const m of messages) {
    const age = Math.floor((now - m.time) / 120000);
    if (age >= 0 && age < bins.length) bins[bins.length - 1 - age]++;
  }
  return bins;
}
