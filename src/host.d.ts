declare const $metrix: {
  caniuse(name: string): Promise<boolean>;
  system(command: "app.locale"): Promise<string>;
  subscription?(): "free" | "plus";
  inbox: import("./inbox.ts").Inbox;
  panel: { open(): Promise<unknown> };
  settings: { open(options: { section: "inbox" }): Promise<void> };
  invalidate(): void;
  toast(text: string): void;
  platform: string;
};
declare class Notification {
  constructor(title: string, options: { body: string; tag: string });
  close(): void;
}
declare class ClipboardItem {
  constructor(items: Record<string, Blob>);
}
interface Navigator {
  clipboard: { write(items: ClipboardItem[]): Promise<void> };
}
