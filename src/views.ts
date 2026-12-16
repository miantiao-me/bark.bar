import { priority, rhythm, type Message, type Group } from "./bark.ts";
import { timeline } from "./history.ts";
import { wordmark, grille, dial, meter } from "./matrix.ts";
import type { Reader } from "./reader.ts";
import { readout, verificationCode } from "./readout.ts";
import * as ui from "./ui.ts";

const activeKey = {
  ...ui.keycap,
  background: "#FFFFFF",
  hover: { background: "#EDEDEF" },
  pressed: { background: "#D2D2D5" },
  focusVisible: { borderColor: "#77777D" },
};

let refreshing = false;

export function view(reader: Reader) {
  const s = ui.screen(reader);
  const { t, count, selected, now, info, enclosure, dialAction, urgent } = s;
  function copy(m: Message, inPanel = true) {
    const label = verificationCode(m) === m.copy ? t("Copy code", "复制验证码") : t("Copy", "复制");
    return ui.button("file-copy-line", label, () => s.copy(m, inPanel));
  }

  const hour = t("Last hour · 2 min per segment", "最近一小时 · 每段 2 分钟");

  const bins = rhythm(s.messages, now);
  const unread = selected && !s.read.has(selected.id);
  const level =
    selected?.level === "critical"
      ? t("Urgent", "紧急通知")
      : selected?.level === "timeSensitive"
        ? t("Time sensitive", "时效通知")
        : selected?.level === "passive"
          ? t("Passive", "静默通知")
          : t("Notification", "通知");
  const face = ui.h(
    "Column",
    {
      ...ui.well,
      height: 212,
      radius: 21,
      padding: [18, 20],
      gap: 8,
      fillWidth: true,
      shrink: 0,
    },
    selected &&
      ui.row(
        { fillWidth: true, height: 18, shrink: 0, gap: 10 },
        ui.lamp(!!unread && priority(selected) > 1, unread ? "#FFFFFF" : "#444448"),
        ui.text(level, { fontSize: 12, fontWeight: 550, textColor: unread ? "#FFFFFF" : ui.muted }),
        ui.spacer(),
        ui.text(s.clock(selected.time), ui.mono),
      ),
    ui.row(
      { fillWidth: true, gap: 20, grow: 1, minHeight: 0 },
      ui.h(
        "ButtonBase",
        {
          key: "toggle-history",
          width: 108,
          height: 108,
          radius: 54,
          borderWidth: 1,
          borderColor: "#00000000",
          shrink: 0,
          disabled: !selected,
          ...(selected
            ? {
                label: dialAction,
                tooltip: dialAction + " · " + hour,
                cursor: "pointer",
                onClick: s.toggleArchive,
                hover: { background: "#161618" },
                focusVisible: { background: "#242426", borderColor: "#FFFFFF" },
                pressed: { opacity: 0.72 },
              }
            : { opacity: 0.45 }),
        },
        dial("glyph", bins, count),
        ui.text(t("UNREAD", "未读"), {
          ...ui.mono,
          absolute: true,
          top: 69,
          left: 0,
          width: 108,
          textAlign: "center",
          letterSpacing: 1,
        }),
      ),
      selected
        ? ui.h(
            "Scroll",
            {
              key: "read-" + selected.id,
              grow: 1,
              minWidth: 0,
              maxHeight: 150,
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
            (s.status === "setup" || s.status === "failed" || s.more) &&
              ui.key(
                s.more ? "browse-older" : s.status === "failed" ? "retry" : "bind",
                s.more
                  ? s.older
                  : s.status === "failed"
                    ? refresh
                    : () => $metrix.settings.open({ section: "inbox" }),
                {
                  radius: 21,
                  height: 36,
                  paddingX: 14,
                  disabled: s.status === "failed" ? refreshing : s.loading,
                },
                ui.text(
                  s.more
                    ? s.olderLabel
                    : s.status === "failed"
                      ? t("Retry", "重试")
                      : t("Choose inbox", "选择收件箱"),
                ),
              ),
            !s.more &&
              s.status === "ready" &&
              ui.text(
                t("Send a Bark push to your Inbox Webhook.", "向收件箱 Webhook 发送 Bark 推送。"),
                { textColor: ui.muted, singleLine: false, wrap: true },
              ),
          ),
    ),
  );

  function controls(m: Message) {
    const { feed, index } = s;
    const length = feed.length;
    return ui.row(
      { fillWidth: true, height: 36, shrink: 0, gap: 8 },
      copy(m),
      ui.button("check-line", t("Mark as read", "标为已读"), () => s.select(m), s.read.has(m.id)),
      ui.button("check-double-line", t("Mark all as read", "全部标为已读"), s.markAll, count === 0),
      ui.spacer(),
      ui.button(
        "arrow-left-s-line",
        t("Newer", "较新一条"),
        () => s.page(-1),
        length === 1,
        "skip-back-fill",
      ),
      ui.text(String(index + 1).padStart(2, "0") + " / " + String(length).padStart(2, "0"), {
        ...ui.mono,
        width: 92,
        textAlign: "center",
      }),
      ui.button(
        "arrow-right-s-line",
        t("Older", "较早一条"),
        () => s.page(1),
        length === 1,
        "skip-forward-fill",
      ),
    );
  }

  function channel(g: Group) {
    const active = g === s.group;
    const m = g.lead;
    const id = g.items[0].id;
    const name = s.label(m);
    const ink = active ? "#101011" : "#FAFAFA";

    return ui.h(
      "Box",
      {
        fillWidth: true,
        key: "channel-" + id,
        height: 46,
        shrink: 0,
        // Release the scroll request as soon as the key is visible so the list stays scrollable.
        ...(active && s.groups.length > 3 && s.archive?.reveal === selected?.id
          ? { scrollIntoView: true, onInView: s.channelVisible }
          : {}),
      },
      ui.h(
        "ButtonBase",
        {
          key: "group-" + id,
          radius: 23,
          paddingX: 16,
          fillWidth: true,
          height: 46,
          gap: 12,
          ...(active ? activeKey : ui.keycap),
          label: name,
          tooltip:
            name +
            " · " +
            s.clock(m.time) +
            " · " +
            (m.title || m.preview).slice(0, 120) +
            " · " +
            hour,
          onClick: () => s.selectGroup(g),
        },
        ui.text(name, { textColor: ink, grow: 1, fontSize: 14, fontWeight: 550 }),
        meter("ticks-" + m.id, g.items, now, active),
        ui.text(String(g.unread).padStart(2, "0"), {
          ...ui.mono,
          width: 40,
          textAlign: "end",
          fontSize: 13,
          fontWeight: 600,
          textColor: ink,
        }),
      ),
    );
  }

  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    $metrix.invalidate();
    try {
      await s.refresh();
    } finally {
      refreshing = false;
      $metrix.invalidate();
    }
  }

  const header = ui.row(
    ui.header,
    ui.row(
      { grow: 1, minWidth: 0, height: 36, dragWindow: true },
      wordmark,
      ui.spacer(),
      grille,
      ui.spacer(),
    ),
    ui.button("refresh-line", t("Refresh", "刷新"), refresh, refreshing),
  );
  const receiver = ui.h(
    "Themed",
    { ...enclosure, width: 400, key: "receiver" },
    header,
    face,
    selected && controls(selected),
    selected &&
      s.status !== "ready" &&
      ui.text(info, { height: 18, fontSize: 12, textColor: ui.muted }),
    selected &&
      ui.h(
        "Scroll",
        { grow: 1, fillWidth: true, minHeight: 0, scrollbarStyle: ui.scrollbarStyle },
        ui.h("Column", { gap: 6, fillWidth: true }, s.groups.map(channel)),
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
    const expanded = ui.h(
      "Themed",
      {
        theme: "vantablack",
        background: "transparent",
        fillWidth: true,
      },
      ui.row(
        { gap: 14, padding: 8, fillWidth: true },
        dial("notch-dial", bins, count, true),
        m
          ? ui.h("Column", { grow: 1, minWidth: 0 }, readout(s, m, true))
          : ui.text(info, { grow: 1 }),
        m && copy(m, false),
      ),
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
          "CmdOrCtrl+R": refresh,
          ...(selected ? { "CmdOrCtrl+Y": s.toggleArchive } : {}),
          ...(s.archive ? { Escape: s.toggleArchive } : {}),
        },
      },
    },
    notch: notch(),
  };
}
