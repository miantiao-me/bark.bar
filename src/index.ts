import {
  closePanel,
  initialize,
  openNotification,
  reader,
  refresh,
  setNotifications,
} from "./reader.ts";
import { view } from "./views.ts";

export async function scheduled(env: { reason: string; inputs?: { notify?: boolean } }) {
  if (env.inputs) setNotifications(env.inputs.notify !== false);
  if (env.reason === "initial") initialize(await $metrix.system("app.locale"));
  await refresh();
}

export async function event(
  name: string,
  payload?: { open?: boolean; type?: string; tag?: string },
) {
  if (name === "system" && payload?.type === "notification.click" && payload.tag)
    await openNotification(payload.tag);
  if (name === "inboxchange" || name === "subscription") await refresh();
  if (name === "panel" && !payload?.open) closePanel();
}

export function render() {
  return view(reader());
}

export default { scheduled, event, render };
