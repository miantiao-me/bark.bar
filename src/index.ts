import { closePanel, initialize, reader, refresh } from "./reader.ts";
import { view } from "./views.ts";

export async function scheduled(env: { reason: string }) {
  if (env.reason === "initial") initialize(await $metrix.system("app.locale"));
  await refresh();
}

export async function event(name: string, payload?: { open?: boolean }) {
  if (name === "inboxchange" || name === "subscription") await refresh();
  if (name === "panel" && !payload?.open) closePanel();
}

export function render() {
  return view(reader());
}

export default { scheduled, event, render };
