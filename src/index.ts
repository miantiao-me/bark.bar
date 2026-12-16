import {
  closePanel,
  initialize,
  openNotification,
  reader,
  refresh,
  setNotifications,
  stop,
} from "./reader.ts";
import { view } from "./views.ts";

async function detectLocale() {
  const fallback =
    typeof navigator === "object" && typeof navigator.language === "string"
      ? navigator.language
      : "";
  const supported = await $metrix.caniuse("app.locale").catch(() => false);
  if (!supported) return fallback;
  return $metrix.system("app.locale").catch(() => fallback);
}

export async function scheduled(env: { reason: string; inputs?: { notify?: boolean } }) {
  if (env.inputs) setNotifications(env.inputs.notify !== false);
  if (env.reason === "initial") initialize(await detectLocale());
  await refresh();
}

export async function event(
  name: string,
  payload?: { open?: boolean; type?: string; tag?: string },
) {
  if (name === "lifecycle" && payload?.type === "stop") {
    stop();
    return;
  }
  if (name === "system" && payload?.type === "notification.click" && payload.tag)
    await openNotification(payload.tag);
  if (name === "inboxchange" || name === "subscription") await refresh();
  if (name === "panel" && !payload?.open) closePanel();
}

export function render() {
  return view(reader());
}

export default { scheduled, event, render };
