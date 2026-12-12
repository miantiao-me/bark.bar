export const entry = (seq: number, source = "webhook", size = 50) => ({
  seq,
  source,
  size,
  received_at: seq,
});
export const box = { id: "main", name: "Main", paused: false };
