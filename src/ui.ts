import type { Message } from "./bark.ts";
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
    textColor: "#FAFAFA",
    fontSize: 13,
    singleLine: true,
    minWidth: 0,
    ellipsis: "…",
    ...props,
  });

export const muted = "#B1B1B6";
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
export const gradient = (from: string, to: string, angle = 180) => ({ from, to, angle });
export const spacer = () => h("Spacer", {});
export const well = {
  background: "#070708",
  borderWidth: 1,
  borderLinearGradient: gradient("#070708", "#515154"),
  insetShadow: [0, 2, 4, 0, "#000000CC"],
};
export const center = { alignItems: "center", justify: "center" };
export const keycap = {
  borderWidth: 1,
  borderLinearGradient: gradient("#59595C", "#1D1D1F"),
  linearGradient: gradient("#39393C", "#242426"),
  shadow: [0, 2, 3, 0, "#000000D0"],
  cursor: "pointer",
  hover: { linearGradient: gradient("#505054", "#343438") },
  pressed: {
    linearGradient: gradient("#18181B", "#2E2E31"),
    insetShadow: [0, 2, 3, 0, "#00000099"],
    transform: { translate: [0, 1.5] },
  },
  focusVisible: { borderColor: "#FFFFFF" },
};

export const header = { fillWidth: true, paddingX: 5, height: 42, shrink: 0 };

export function key(key: string, onClick: () => void, props: Props, content: unknown) {
  return h("ButtonBase", { ...keycap, ...center, key, onClick, ...props }, content);
}

export function button(name: string, label: string, onClick: () => void, disabled = false) {
  const size = name === "refresh-line" ? 32 : 39;
  return h(
    "Box",
    { ...well, ...center, width: size + 6, height: size + 6, radius: 32, shrink: 0 },
    key(
      name,
      onClick,
      {
        label,
        tooltip: label,
        width: size,
        height: size,
        radius: 30,
        disabled,
        opacity: disabled ? 0.42 : 1,
      },
      h("Icon", { name: "ri:" + name, width: 19, height: 19, fontSize: 19, textColor: "#FAFAFA" }),
    ),
  );
}

export function lamp(urgent: boolean, idle = "#18181A") {
  return h("Box", {
    width: 9,
    height: 9,
    radius: 5,
    shrink: 0,
    background: urgent ? "#D71921" : idle,
    borderWidth: 1,
    borderColor: urgent ? "#FF484E" : "#080809",
    shadow: urgent ? [0, 0, 9, 1, "#D7192199"] : [0, 1, 0, 0, "#FFFFFF35"],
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
  const label = (m: Message) =>
    m.group ? (s.multiple ? m.boxName + " / " : "") + m.group : m.boxName;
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
  const height = s.selected
    ? 336 + Math.min(3, Math.ceil(s.groups.length / 2)) * 84 + (s.status === "ready" ? 0 : 25)
    : 277;
  const enclosure = {
    theme: "dark",
    height,
    shrink: 0,
    padding: [11, 16, 16, 16],
    gap: 9,
    radius: 33,
    borderWidth: 2,
    borderLinearGradient: gradient("#68686B", "#101011"),
    linearGradient: gradient("#353538", "#1B1B1D", 155),
    insetShadow: [0, 1, 3, 0, "#FFFFFF22"],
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
