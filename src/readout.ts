import { priority, type Message } from "./bark.ts";
import * as ui from "./ui.ts";

function body(m: Message, compact: boolean) {
  if (!m.markdown)
    return ui.text(m.body, {
      fontSize: 14,
      singleLine: false,
      wrap: true,
      textColor: "#D5D5D9",
      selectable: true,
      ...(compact ? { maxLines: 3 } : {}),
    });
  const content = ui.h("Markdown", {
    key: "body-" + m.id,
    content: m.markdown,
    fontSize: 14,
    lineHeight: 1.2,
    wrapCode: true,
    fillWidth: true,
    minWidth: 0,
  });
  return compact
    ? ui.h(
        "Scroll",
        {
          key: "preview-" + m.id,
          fillWidth: true,
          maxHeight: 130,
          scrollbarStyle: ui.scrollbarStyle,
          maskLinearGradient: ui.scrollFade,
        },
        ui.h("Box", { fillWidth: true, padding: [7, 6, 7, 0] }, content),
      )
    : content;
}

export function readout(s: ui.Screen, m: Message, compact = false) {
  const { clock, t } = s;
  const label = s.label(m);
  const urgent = priority(m) > 1;
  const url = compact ? undefined : m.url;
  const title = m.title || m.subtitle;
  return ui.h(
    "Column",
    { key: m.id, gap: 6, padding: [8, compact ? 0 : 6, 8, 6], fillWidth: true },
    ui.row(
      { fillWidth: true, gap: 6 },
      urgent && ui.lamp(!s.read.has(m.id)),
      ui.text(label, {
        fontSize: 12,
        fontWeight: 550,
        textColor: ui.muted,
        grow: 1,
        tooltip: label,
      }),
      ui.text(clock(m.time), ui.mono),
    ),
    title &&
      ui.text(title, {
        fontSize: compact ? 16 : 18,
        fontWeight: 600,
        singleLine: false,
        wrap: true,
        ...(compact ? { maxLines: 2 } : {}),
      }),
    m.title &&
      m.subtitle &&
      ui.text(m.subtitle, {
        fontWeight: 500,
        singleLine: compact,
        wrap: !compact,
        fillWidth: true,
      }),
    body(m, compact),
    (urgent || url) &&
      ui.row(
        { gap: 6, fillWidth: true },
        urgent &&
          ui.text(m.level === "critical" ? t("Urgent", "紧急") : t("Time sensitive", "时效"), {
            fontSize: 11,
            shrink: 0,
          }),
        urgent && url && ui.spacer(),
        url &&
          ui.h("Link", {
            text: url.host,
            url: url.href,
            tooltip: url.href,
            textColor: "#DADADD",
            minWidth: 0,
            singleLine: true,
            ellipsis: "…",
            fontSize: 11,
          }),
      ),
  );
}
