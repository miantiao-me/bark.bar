import { rhythm, type Message, type Group } from "./bark.ts";
import { timeline } from "./history.ts";
import { wordmark, grille, dial, meter } from "./matrix.ts";
import type { Reader } from "./reader.ts";
import { readout } from "./readout.ts";
import * as ui from "./ui.ts";

const light = ui.gradient("#FCFCFC", "#CFCFD2");
const activeKey = {
  ...ui.keycap,
  linearGradient: light,
  borderColor: "#FFFFFF",
  hover: { linearGradient: light },
  pressed: { linearGradient: ui.gradient("#BDBDC0", "#E4E4E6") },
};

export function view(reader: Reader) {
  const s = ui.screen(reader);
  const { t, count, selected, now, info, enclosure, dialAction, urgent } = s;
  function copy(m: Message, inPanel = true) {
    return ui.button("file-copy-line", t("Copy", "复制"), () => s.copy(m, inPanel));
  }

  const hour = t("Last hour · 2 min per segment", "最近一小时 · 每段 2 分钟");

  const bins = rhythm(s.messages, now);
  const face = ui.row(
    {
      ...ui.well,
      background: "#000000",
      height: 182,
      radius: 26,
      padding: [12, 17, 12, 8],
      gap: 5,
      fillWidth: true,
      shrink: 0,
    },
    ui.h(
      "Column",
      {
        key: "toggle-history",
        alignItems: "center",
        gap: 0,
        shrink: 0,
        ...(selected
          ? {
              role: "button",
              label: dialAction,
              tooltip: dialAction + " · " + hour,
              cursor: "pointer",
              onClick: s.toggleArchive,
              hover: { background: "#161618" },
              radius: 20,
              pressed: { opacity: 0.72 },
            }
          : {}),
      },
      dial("glyph", bins, count),
      ui.text(t("UNREAD", "未读"), { ...ui.mono, letterSpacing: 1.5 }),
    ),
    selected
      ? ui.h(
          "Scroll",
          {
            key: "read-" + selected.id,
            grow: 1,
            minWidth: 0,
            maxHeight: 152,
            scrollbarStyle: ui.scrollbarStyle,
            maskLinearGradient: ui.scrollFade,
          },
          readout(s, selected),
        )
      : ui.h(
          "Column",
          { gap: 10, grow: 1, minWidth: 0 },
          ui.text(info, {
            fontSize: 17,
            fontWeight: 600,
            singleLine: false,
            wrap: true,
          }),
          (s.status === "setup" || s.more) &&
            ui.key(
              s.more ? "browse-older" : "bind",
              s.more ? s.older : () => $metrix.settings.open({ section: "inbox" }),
              { radius: 21, height: 36, disabled: s.loading },
              ui.text(s.more ? s.olderLabel : t("Choose inbox", "选择收件箱")),
            ),
          !s.more &&
            s.status === "ready" &&
            ui.text(
              t("Send a Bark push to your Inbox Webhook.", "向收件箱 Webhook 发送 Bark 推送。"),
              { textColor: ui.muted, singleLine: false, wrap: true },
            ),
        ),
  );

  function controls(m: Message) {
    const { feed, index } = s;
    const length = feed.length;
    return ui.row(
      { fillWidth: true, height: 56, shrink: 0 },
      copy(m),
      ui.button("check-line", t("Mark as read", "标为已读"), () => s.select(m), s.read.has(m.id)),
      ui.button("check-double-line", t("Mark all as read", "全部标为已读"), s.markAll, count === 0),
      ui.spacer(),
      ui.button("arrow-left-s-line", t("Newer", "较新一条"), () => s.page(-1), length === 1),
      ui.text(index + 1 + " / " + length, ui.mono),
      ui.button("arrow-right-s-line", t("Older", "较早一条"), () => s.page(1), length === 1),
    );
  }

  function channel(g: Group) {
    const active = g === s.group;
    const wide = s.groups.length % 2 === 1 && g === s.groups.at(-1);
    const m = g.lead;
    const id = g.items[0].id;
    const name = s.label(m);
    const ink = active ? "#101011" : "#FAFAFA";

    return ui.h(
      "Box",
      {
        ...ui.well,
        key: "channel-" + id,
        height: 78,
        radius: 23,
        padding: 3,
        columnSpan: wide ? 2 : 1,
        // Release the scroll request as soon as the key is visible so the grid stays scrollable.
        ...(active && s.groups.length > 6 && s.archive?.reveal === selected?.id
          ? { scrollIntoView: true, onInView: s.channelVisible }
          : {}),
      },
      ui.h(
        "Column",
        {
          key: "group-" + id,
          radius: 19,
          padding: [9, 12],
          fillWidth: true,
          height: 70,
          gap: 8,
          ...(active ? activeKey : ui.keycap),
          label: name,
          role: "button",
          tooltip: name + " · " + (m.title || m.preview).slice(0, 120) + " · " + hour,
          onClick: () => s.selectGroup(g),
        },
        ui.row(
          { fillWidth: true, gap: 5 },
          ui.text(name, { textColor: ink, grow: 1, fontSize: 14, fontWeight: 600 }),
          ui.text(s.clock(m.time), { ...ui.mono, textColor: active ? "#444447" : ui.muted }),
        ),
        ui.row(
          { fillWidth: true, gap: 3 },
          meter("ticks-" + m.id, g.items, now, active, wide),
          ui.spacer(),
          ui.text(String(g.unread).padStart(2, "0"), {
            ...ui.mono,
            fontWeight: 600,
            textColor: ink,
          }),
        ),
      ),
    );
  }

  const header = ui.row(
    ui.header,
    wordmark,
    ui.spacer(),
    grille,
    ui.spacer(),
    ui.button("refresh-line", t("Refresh", "刷新"), s.refresh),
  );
  const receiver = ui.h(
    "Themed",
    { ...enclosure, width: 400, key: "receiver" },
    header,
    face,
    selected && controls(selected),
    selected && s.status !== "ready" && ui.text(info, { fontSize: 12, textColor: ui.muted }),
    selected &&
      ui.h(
        "Scroll",
        { grow: 1, fillWidth: true, minHeight: 0, scrollbarStyle: ui.scrollbarStyle },
        ui.h("Grid", { columns: 2, gap: 6, fillWidth: true }, s.groups.map(channel)),
      ),
  );

  const panel = s.archive
    ? ui.row(
        { key: "expanded", width: 756, height: enclosure.height, gap: 8 },
        receiver,
        timeline(s),
      )
    : receiver;

  function notch() {
    if ($metrix.platform === "linux") return;
    const m = s.notification;
    const expanded = ui.row(
      { gap: 14, padding: 8, fillWidth: true },
      dial("notch-dial", bins, count, true),
      m
        ? ui.h("Column", { grow: 1, minWidth: 0 }, readout(s, m, true))
        : ui.text(info, { grow: 1 }),
      m && copy(m, false),
    );
    return {
      minimal: ui.lamp(urgent, count ? "#FFFFFF" : "#737378"),
      compact: {
        leading: ui.lamp(urgent, count ? "#FFFFFF" : "#737378"),
        trailing: ui.text(String(count), { ...ui.mono, textColor: count ? "#FFFFFF" : ui.muted }),
      },
      expanded,
      activity: s.activity,
    };
  }
  return {
    tray: {
      icon: "ri:broadcast-line",
      title: count ? String(count) : "",
      tooltip: "Bark",
      error: ["failed", "partial"].includes(s.status) ? info : undefined,
    },
    panel: {
      ...panel,
      props: {
        ...panel.props,
        preferredWidth: s.archive ? 756 : 400,
        preferredHeight: enclosure.height,
        resizable: false,
        shortcuts: {
          "CmdOrCtrl+R": s.refresh,
          ...(selected ? { "CmdOrCtrl+Y": s.toggleArchive } : {}),
        },
      },
    },
    notch: notch(),
  };
}
