import assert from "node:assert/strict";
import { test, vi } from "vite-plus/test";
import { type Inbox, load } from "../src/inbox.ts";
import { box, entry } from "./fixtures.ts";

test("skip mail, oversized and unrelated payloads, retry failed reads and cache completed reads", async () => {
  const read = vi.fn<Inbox["read"]>(async (_box: string, seq: number) =>
    new TextEncoder().encode(seq === 2 ? "{}" : "body=ok"),
  );
  read.mockRejectedValueOnce(new Error("busy"));
  const inbox = {
    boxes: async () => [box],
    list: async () => [entry(5, "email"), entry(4, "webhook", 65537), entry(3), entry(2), entry(1)],
    read,
  };
  const first = await load(inbox);
  assert.ok(first.partial);
  assert.deepEqual(
    first.messages.map((m) => m.seq),
    [1],
  );
  const retry = await load(inbox, first.cache);
  assert.equal(retry.partial, false);
  assert.deepEqual(
    retry.messages.map((m) => m.seq),
    [3, 1],
  );
  assert.deepEqual(
    read.mock.calls.map((call) => call[1]),
    [3, 2, 1, 3],
  );
});

test("a burst reads only the latest 30 webhooks and repeat sync skips known bodies", async () => {
  const list = Array.from({ length: 100 }, (_, i) => entry(i + 1));
  const read = vi.fn<Inbox["read"]>(async () => new TextEncoder().encode("body=new"));
  const inbox = { boxes: async () => [box], list: async () => list, read };
  const { cache, messages } = await load(inbox);
  assert.equal(messages.length, 30);
  assert.equal(messages[0].seq, 100);
  assert.equal(messages.at(-1)?.seq, 71);
  await load(inbox, cache);
  assert.equal(read.mock.calls.length, 30);
});

test("concurrent reads keep delivery order when the second message finishes first", async () => {
  const finished: number[] = [];
  const inbox: Inbox = {
    boxes: async () => [box],
    list: async () => [entry(2), entry(1)],
    read: async (_, seq) => {
      if (seq === 2) await Promise.resolve();
      finished.push(seq);
      return new TextEncoder().encode(seq === 2 ? "body=newer" : "body=older");
    },
  };
  const { messages } = await load(inbox);
  assert.deepEqual(finished, [1, 2]);
  assert.deepEqual(
    messages.map((m) => m.body),
    ["newer", "older"],
  );
});
