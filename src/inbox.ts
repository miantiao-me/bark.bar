import { parsePush, type Message, type Push } from "./bark.ts";

type Box = { id: string; name: string; paused: boolean };
type Entry = { seq: number; source: string; received_at: number; size: number };
export interface Inbox {
  boxes(): Promise<Box[]>;
  list(id: string, options: { limit: number; before?: number }): Promise<Entry[]>;
  read(id: string, seq: number): Promise<Uint8Array>;
}

export const pageSize = 30;

export async function load(
  inbox: Inbox,
  previous?: ReadonlyMap<string, Push | null>,
  limit = pageSize,
) {
  const boxes = await inbox.boxes();
  const rows = [];
  const newest = new Map<string, number>();
  let partial = false;
  for (const box of boxes) {
    try {
      // Page each source independently before merging so a busy inbox cannot hide another.
      let before: number | undefined;
      let candidates = 0;
      while (candidates <= limit) {
        const entries = await inbox.list(box.id, { limit: 100, before });
        if (!before) newest.set(box.id, entries[0]?.seq ?? 0);
        for (const e of entries) {
          if (e.source !== "webhook" || e.size > 65536) continue;
          rows.push({
            id: box.id + ":" + e.seq,
            box: box.id,
            boxName: box.name || box.id,
            seq: e.seq,
            time: e.received_at * 1000,
          });
          candidates++;
        }
        if (entries.length < 100) break;
        before = entries[entries.length - 1].seq;
      }
    } catch {
      partial = true;
    }
  }
  const recent = rows.sort((a, b) => b.time - a.time || b.seq - a.seq).slice(0, limit);
  const cache = new Map<string, Push | null>();
  const messages: Message[] = [];
  const decoder = new TextDecoder();
  async function read(row: (typeof recent)[number]) {
    let push = previous?.get(row.id);
    if (push === undefined) {
      try {
        push = parsePush(decoder.decode(await inbox.read(row.box, row.seq)));
      } catch {
        partial = true;
        return;
      }
    }
    cache.set(row.id, push);
    if (push) return { ...row, ...push };
  }

  // Promise.all keeps delivery order within the host's two-read concurrency limit.
  for (let i = 0; i < recent.length; i += 2) {
    const batch = await Promise.all(recent.slice(i, i + 2).map(read));
    for (const message of batch) if (message) messages.push(message);
  }
  return { boxes, newest, messages, cache, partial, hasMore: rows.length > limit };
}
