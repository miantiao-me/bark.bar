import { groupLabel, type Message } from "./bark.ts";
import type { Reader } from "./reader.ts";

type Props = Record<string, unknown>;

export function h(type: string, props: Props, ...children: unknown[]) {
  return { type, props, children: children.flat().filter(Boolean) };
}
export const row = (props: Props, ...children: unknown[]) =>
  h("Row", { alignItems: "center", gap: 8, ...props }, ...children);
export const text = (value: string, props: Props = {}) =>
  h("Text", {
    text: value,
    textColor: "#FFFFFF",
    fontSize: 13,
    singleLine: true,
    minWidth: 0,
    ellipsis: "…",
    ...props,
  });

export const muted = "#B6B6BB";
export const scrollFade = {
  angle: 180,
  stops: [
    { at: 0, color: "#FFFFFF00" },
    { at: 0.055, color: "#FFFFFF" },
    { at: 0.945, color: "#FFFFFF" },
    { at: 1, color: "#FFFFFF00" },
  ],
};
export const scrollbarStyle = { trackWidth: 6, thumbWidth: 3, radius: 2, thumb: "#FFFFFF50" };
export const mono = { font: "monospace", fontSize: 11, textColor: muted, shrink: 0 };
export const spacer = () => h("Spacer", {});
export const well = { background: "#000000" };
export const center = { alignItems: "center", justify: "center" };
const keySurface = {
  borderWidth: 1,
  borderColor: "#00000000",
  background: "#2A2A2D",
};
export const keycap = {
  ...keySurface,
  cursor: "pointer",
  hover: { background: "#3D3D41" },
  pressed: { background: "#454549" },
  focusVisible: { borderColor: "#FFFFFF" },
};

export const header = { fillWidth: true, height: 36, shrink: 0 };

export function key(key: string, onClick: () => void, props: Props, content: unknown) {
  return h(
    "ButtonBase",
    {
      ...(props.disabled ? { ...keySurface, opacity: 0.45 } : keycap),
      ...center,
      key,
      onClick,
      ...props,
    },
    content,
  );
}

export function button(
  name: string,
  label: string,
  onClick: () => void,
  disabled = false,
  icon = name,
) {
  return key(
    name,
    onClick,
    {
      label,
      tooltip: label,
      width: 36,
      height: 36,
      radius: 18,
      shrink: 0,
      disabled,
    },
    h("Icon", { name: "ri:" + icon, width: 17, height: 17, fontSize: 17, textColor: "#FFFFFF" }),
  );
}

export function lamp(urgent: boolean, idle = "#38383C") {
  return h("Box", {
    width: 7,
    height: 7,
    radius: 4,
    shrink: 0,
    background: urgent ? "#FF3B30" : idle,
  });
}

function clock(time: number, today: string) {
  const date = new Date(time);
  const pad = (v: number) => String(v).padStart(2, "0");
  return date.toDateString() === today
    ? pad(date.getHours()) + ":" + pad(date.getMinutes())
    : pad(date.getMonth() + 1) + "/" + pad(date.getDate());
}

export function screen(s: Reader) {
  const t = (en: string, cn: string) => (s.zh ? cn : en);
  const label = (m: Message) => groupLabel(m, !!s.multiple);
  const now = Date.now();
  const more = s.history !== "end";
  const loading = s.history === "loading";
  const olderLabel = loading
    ? t("Loading…", "正在载入…")
    : t("Load older messages", "加载更早的消息");
  const info = {
    loading: t("Checking inboxes…", "正在读取收件箱…"),
    setup: t("Bind an inbox in Bark settings.", "在 Bark 设置中绑定收件箱。"),
    plus: t("Inbox requires Metrix.Bar Plus.", "收件箱需要 Metrix.Bar Plus。"),
    failed: t("Couldn’t load your inboxes.", "无法读取收件箱。"),
    partial: t("Some messages couldn’t load.", "部分消息未能载入。"),
    paused: t("Receiving is paused.", "已暂停接收新消息。"),
    ready: more
      ? t("No recent Bark pushes", "最近未找到 Bark 推送")
      : t("Waiting for a Bark push", "等待 Bark 推送"),
  }[s.status];

  const dialAction = s.archive ? t("Close messages", "收起消息") : t("All messages", "全部消息");
  const rows = Math.min(3, s.groups.length);
  // 42 case edges + 36 header + 14 gap + 212 display. Each group adds 46 + 6.
  const height = 304 + (s.selected ? 58 + rows * 52 + (s.status === "ready" ? 0 : 32) : 0);
  const enclosure = {
    theme: "vantablack",
    height,
    shrink: 0,
    padding: 20,
    gap: 14,
    radius: 28,
    borderWidth: 1,
    borderColor: "#3D3D41",
    background: "#1B1B1D",
  };
  const today = new Date(now).toDateString();
  return {
    ...s,
    t,
    label,
    now,
    more,
    loading,
    olderLabel,
    info,
    dialAction,
    enclosure,
    clock: (time: number) => clock(time, today),
  };
}
export type Screen = ReturnType<typeof screen>;
