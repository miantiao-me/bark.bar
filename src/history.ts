import { priority, type Message } from "./bark.ts";
import * as ui from "./ui.ts";

export function timeline(s: ui.Screen) {
  const { filter, feed, t, enclosure, more, loading } = s;
  const show = (i: number) => {
    if (feed[i]) s.select(feed[i]);
  };
  // Fit whole rows between the header and the inset screen edges.
  const viewport = enclosure.height - 106;
  const rowHeight = viewport / Math.floor(viewport / 69);

  function historyItem(item: Message) {
    const current = item === s.selected;
    const title = item.title || item.subtitle;
    const unread = !s.read.has(item.id);
    // Cover the host's rectangular selection tint behind the rounded highlight.
    return ui.h(
      "Box",
      {
        key: "item-" + item.id,
        fillWidth: true,
        background: ui.well.background,
        paddingY: 1,
        cursor: "pointer",
        onClick: () => s.select(item),
      },
      ui.h(
        "Column",
        {
          fillWidth: true,
          height: rowHeight - 2,
          justify: "center",
          padding: [0, 12, 0, 10],
          gap: 4,
          radius: 12,
          background: current ? "#333336" : ui.well.background,
          hover: { background: current ? "#333336" : "#232325" },
          pressed: { background: "#3D3D41" },
        },
        ui.row(
          { gap: 6, fillWidth: true },
          ui.lamp(unread && priority(item) > 1, unread ? "#FFFFFF" : "#242426"),
          ui.text(s.label(item), { fontSize: 11, textColor: ui.muted, grow: 1 }),
          ui.text(s.clock(item.time), ui.mono),
        ),
        ui.text((title || item.preview).slice(0, 140), {
          fontSize: 14,
          fontWeight: unread ? 600 : 450,
          fillWidth: true,
        }),
        title &&
          ui.text(item.preview, {
            fontSize: 12,
            textColor: ui.muted,
            fillWidth: true,
          }),
      ),
    );
  }
  return ui.h(
    "Themed",
    { ...enclosure, key: "history", width: 348 },
    ui.row(
      ui.header,
      filter &&
        ui.key(
          "show-all",
          s.showAll,
          { paddingX: 13, height: 28, radius: 15 },
          ui.text(t("All", "全部"), { fontSize: 12 }),
        ),
      ui.row(
        { grow: 1, minWidth: 0, height: 36, dragWindow: true },
        ui.text(filter ? s.label(filter.lead) : t("All messages", "全部消息"), {
          fontSize: 16,
          fontWeight: 600,
          grow: 1,
        }),
        ui.text(String(feed.length) + (more && !filter ? "+" : ""), ui.mono),
      ),
      ui.key(
        "close-history",
        s.toggleArchive,
        { width: 32, height: 32, radius: 17, label: s.dialAction, tooltip: s.dialAction },
        ui.h("Icon", { name: "ri:close-line", width: 17, height: 17, textColor: "#FFFFFF" }),
      ),
    ),
    ui.h(
      "Column",
      { ...ui.well, radius: 21, padding: 7, fillWidth: true, grow: 1, minHeight: 0 },
      ui.h(
        "List",
        {
          key: "timeline-" + (filter?.key ?? "all"),
          scrollbarStyle: ui.scrollbarStyle,
          scrollbarInsets: [10, 0],
          fillWidth: true,
          grow: 1,
          minHeight: 0,
          value: s.index,
          onChange: show,
          onSubmit: show,
          ...(more && !loading ? { nearEnd: 3, onEndReached: s.older } : {}),
        },
        feed.map(historyItem),
        more &&
          ui.h(
            "Box",
            { background: ui.well.background, fillWidth: true },
            ui.h(
              "ButtonBase",
              {
                key: "older",
                height: 40,
                fillWidth: true,
                radius: 12,
                borderWidth: 1,
                borderColor: "#00000000",
                ...ui.center,
                label: s.olderLabel,
                disabled: loading,
                ...(loading
                  ? { opacity: 0.45 }
                  : {
                      cursor: "pointer",
                      hover: { background: "#232325" },
                      pressed: { background: "#3D3D41" },
                      focusVisible: { background: "#333336", borderColor: "#FFFFFF" },
                      onClick: s.older,
                    }),
              },
              ui.text(s.olderLabel, { textColor: ui.muted, fontSize: 12 }),
            ),
          ),
      ),
    ),
  );
}
