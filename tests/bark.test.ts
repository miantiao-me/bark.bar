import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { parsePush, rhythm, threads, type Message } from "../src/bark.ts";

const push = (
  id: number,
  body: string,
  level = "active",
  group = "Ops",
  box = "main",
): Message => ({
  ...parsePush(JSON.stringify({ body, group, level }))!,
  id: box + ":" + id,
  box,
  boxName: box,
  seq: id,
  time: id * 1000,
});

test("Bark JSON and form data preserve meaningful fields only", () => {
  const p = parsePush(
    '{"title":" Test ","subtitle":"SG","body":"中文\\nOK","device_key":"ignored","copy":"007","level":"timeSensitive","url":"https://example.org"}',
  )!;
  assert.equal(p.title, "Test");
  assert.equal(p.body, "中文\nOK");
  assert.equal(p.copy, "007");
  assert.equal(p.url?.host, "example.org");
  assert.equal(p.level, "timeSensitive");
  assert.ok(!JSON.stringify(p).includes("ignored"));
  const form = parsePush("body=A+B%26C&group=%E5%B7%A5%E4%BD%9C&level=other")!;
  assert.equal(form.group, "工作");
  assert.equal(form.copy, "A B&C");
  assert.equal(form.level, "active");
  for (const input of ["{", '{"title":"no body"}', "body=+", '{"body":true}', "text=skip"])
    assert.equal(parsePush(input), null);
  for (const url of ["file:///tmp", "javascript:alert(1)", "https://u:p@example.org", "http://["]) {
    assert.equal(parsePush(JSON.stringify({ body: "ok", url }))?.url, undefined);
  }
});

test("group by inbox and group, prioritizing urgent unread over more recent pushes", () => {
  const feed = [
    push(30, "fresh"),
    push(25, "other", "timeSensitive", "Ops", "alt"),
    push(19, "urgent", "critical"),
  ];
  const groups = threads(feed, new Set());
  assert.equal(groups.length, 2);
  assert.equal(groups[0].lead.body, "urgent");
  assert.equal(groups[0].unread, 2);
  assert.equal(threads(feed, new Set(["main:19"]))[0].lead.body, "other");
  const ticks = rhythm(
    [3600, 3598, 3480, 1, 0].map((time) => push(time, "m")),
    3600000,
  );
  assert.equal(ticks[0], 1);
  assert.deepEqual(ticks.slice(-2), [1, 2]);
  assert.equal(
    ticks.reduce((a, b) => a + b),
    4,
  );
});

test("Markdown takes precedence, preserves the copy source and keeps list summaries readable", () => {
  const markdown = "- **4 regions** updated\n- Build `#482` took **43s**\n";
  const p = parsePush(JSON.stringify({ body: "Fallback", markdown }))!;
  assert.equal(p.markdown, markdown);
  assert.equal(p.copy, markdown);
  assert.equal(p.preview, "4 regions updated · Build #482 took 43s");
  assert.equal(parsePush("markdown=+&body=**OK**")?.markdown, "**OK**");
  assert.equal(parsePush("markdown=+"), null);
  assert.equal(parsePush("markdown=Only+text&copy=123")?.copy, "123");
  assert.equal(parsePush("body=one%0Atwo")?.markdown, undefined);
  assert.equal(parsePush("body=one%0Atwo")?.body, "one\ntwo");
});

test("image links do not consume surrounding punctuation or change the copy source", () => {
  const punctuation = "!".repeat(16000);
  const markdown = punctuation + " OK! ![](https://example.org/a) ![Map][id]";
  const push = parsePush(JSON.stringify({ markdown }))!;
  assert.equal(push.markdown, punctuation + " OK! [↗](https://example.org/a) [Map][id]");
  assert.equal(push.copy, markdown);
});
