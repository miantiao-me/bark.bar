import { rhythm, type Message } from "./bark.ts";

const dots: Record<string, number[]> = {
  B: [30, 17, 17, 30, 17, 17, 30],
  A: [14, 17, 17, 31, 17, 17, 17],
  R: [30, 17, 17, 30, 20, 18, 17],
  K: [17, 18, 20, 24, 20, 18, 17],
  0: [14, 17, 17, 17, 17, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [14, 16, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 14],
};

function dot(x: number, y: number, radius: number, color: string) {
  return { op: "circle", x, y, radius, color };
}
function matrix(value: string, pitch: number, x: number, y: number, color: string) {
  return Array.from(value).flatMap((c, i) =>
    dots[c].flatMap((bits, row) =>
      Array.from({ length: 5 }, (_, col) =>
        dot(
          x + (6 * i + col) * pitch,
          y + row * pitch,
          pitch * 0.4,
          bits & (16 >> col) ? color : "#FFFFFF0A",
        ),
      ),
    ),
  );
}

function art(key: string, width: number, height: number, commands: unknown[], label?: string) {
  return {
    type: "Canvas",
    props: {
      key,
      width,
      height,
      shrink: 0,
      ignoreInput: true,
      commands,
      ...(label ? { label } : {}),
    },
  };
}

export const wordmark = art("wordmark", 76, 24, matrix("BARK", 3.25, 2, 2, "#FAFAFA"), "Bark");

const holes = Array.from({ length: 45 }, (_, i) =>
  dot((i % 15) * 4 + 2, Math.floor(i / 15) * 4 + 2, 1.2, "#000000"),
);
export const grille = art("speaker", 60, 12, holes);

export function meter(key: string, items: Message[], now: number, active: boolean) {
  const commands = rhythm(items, now).flatMap((n, i) => {
    const length = Math.max(1, Math.min(3, n));
    const ink = n ? (active ? "#101011" : "#FFFFFF") : active ? "#00000048" : "#FFFFFF45";
    return Array.from({ length }, (_, j) =>
      dot(i * 5 + 2, 6 + (length - 1) * 2 - j * 4, 1.15, ink),
    );
  });
  return art(key, 150, 12, commands);
}

export function dial(key: string, bins: number[], unread: number, small = false) {
  const size = small ? 74 : 108;
  const r = size / 2;
  const digits = String(unread).padStart(2, "0");
  const pitch = Math.min(small ? 3 : 5, (size * 0.59) / (digits.length * 6 - 1));
  const commands: unknown[] = [];
  // One segment per two minutes, clockwise with the newest just left of twelve.
  for (const [i, n] of bins.entries()) {
    const angle = ((i + 0.5) * Math.PI) / 15;
    const point = (offset: number, radius: number) => {
      const a = angle + offset;
      return [r + Math.sin(a) * r * radius, r - Math.cos(a) * r * radius];
    };
    const edge = (d: number) => [point(-0.078, d), point(0.078, d)];
    const [a, b] = edge(0.98);
    const [c, d] = edge(0.88);
    commands.push({
      op: "path",
      path: [["M", ...a], ["L", ...b], ["L", ...d], ["L", ...c], ["Z"]],
      width: 0,
      color: n > 1 ? "#FFFFFF" : n ? "#E6E6E8" : "#414145",
    });
  }
  commands.push(
    ...matrix(
      digits,
      pitch,
      r - (3 * digits.length - 1) * pitch,
      r - 3 * pitch - (small ? 0 : 10),
      unread ? "#FFFFFF" : "#929295",
    ),
  );
  return art(key, size, size, commands, digits);
}
