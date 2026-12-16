import { priority, type Message } from "./bark.ts";
import * as ui from "./ui.ts";

const codeLabel =
  /(?:验证码|校验码|verification code|one[- ]time (?:code|password)|\bOTP\b)[:：\s]*(?:is\s+)?(\d{4,8})(?!\d)/i;

export function verificationCode(m: Message) {
  if (m.markdown) return;
  const first = m.body.trimStart().split("\n", 1)[0].trim();
  if (/^\d{4,8}$/.test(first)) return first;
  return (
    codeLabel.exec(m.body)?.[1] ?? codeLabel.exec(m.title)?.[1] ?? codeLabel.exec(m.subtitle)?.[1]
  );
}

function body(m: Message, compact: boolean, code?: string) {
  let value = m.body;
  if (code) {
    const lines = value.trimStart().split("\n");
    const first = lines[0].trim();
    if (first === code || first === codeLabel.exec(first)?.[0]) value = lines.slice(1).join("\n");
    const prefix = codeLabel.exec(first);
    if (prefix && prefix[1] === code && prefix.index === 0 && first !== prefix[0]) {
      const rest = first.slice(prefix[0].length).replace(/^[\s,，。.:：-]+/, "");
      value = [rest, ...lines.slice(1)].join("\n").trimStart();
    }
    if (!value) return;
  }

  if (!m.markdown)
    return ui.text(value, {
      fontSize: code ? 12 : 14,
      lineHeight: 1.4,
      singleLine: false,
      wrap: true,
      textColor: code ? ui.muted : "#D5D5D9",
      selectable: true,
      ...(compact ? { maxLines: 3 } : {}),
    });
  const content = ui.h("Markdown", {
    key: "body-" + m.id,
    content: m.markdown,
    fontSize: 14,
    lineHeight: 1.35,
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
  const code = verificationCode(m);
  return ui.h(
    "Column",
    { key: m.id, gap: 6, padding: [8, compact ? 0 : 6, 8, 0], fillWidth: true },
    ui.row(
      { fillWidth: true, gap: 6 },
      compact && urgent && ui.lamp(!s.read.has(m.id)),
      ui.text(label, {
        fontSize: 12,
        fontWeight: 550,
        textColor: ui.muted,
        grow: 1,
        tooltip: label,
      }),
      compact && ui.text(clock(m.time), ui.mono),
    ),
    title &&
      title !== label &&
      title !== code &&
      ui.text(title, {
        fontSize: compact ? 16 : 19,
        fontWeight: 600,
        singleLine: false,
        wrap: true,
        ...(compact ? { maxLines: 2 } : {}),
      }),
    m.title &&
      m.subtitle &&
      m.subtitle !== label &&
      m.subtitle !== m.title &&
      m.subtitle !== code &&
      ui.text(m.subtitle, {
        fontWeight: 500,
        singleLine: compact,
        wrap: !compact,
        fillWidth: true,
      }),
    code &&
      ui.h(
        "ButtonBase",
        {
          key: "code-" + m.id,
          label: t("Copy code", "复制验证码") + " " + code,
          tooltip: t("Copy code", "复制验证码"),
          cursor: "pointer",
          radius: 6,
          borderWidth: 1,
          borderColor: "#00000000",
          hover: { background: "#242426" },
          focusVisible: { background: "#333336", borderColor: "#FFFFFF" },
          pressed: { opacity: 0.7 },
          onClick: () => s.copy({ ...m, copy: code }, !compact),
        },
        ui.text(code, {
          font: "monospace",
          fontSize: compact ? 20 : 25,
          fontWeight: 550,
          letterSpacing: 1,
        }),
      ),
    body(m, compact, code),
    ((compact && urgent) || url) &&
      ui.row(
        { gap: 6, fillWidth: true },
        compact &&
          urgent &&
          ui.text(m.level === "critical" ? t("Urgent", "紧急") : t("Time sensitive", "时效"), {
            fontSize: 11,
            shrink: 0,
          }),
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
