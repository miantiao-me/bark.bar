# Bark for Metrix.Bar

[简体中文](README.zh-CN.md)

Send build results, service alerts and home notifications to [Metrix.Bar](https://metrix.bar/). Check the unread count in your menu bar, open the most urgent unread message first, or click the dial to browse your history alongside the full message.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/en-history-dark.webp"><img src="docs/en-history-light.webp" width="756" alt="A deployment selected in the timeline with a Markdown list of regions and build time on the left"></picture>

## Receive your first notification

You’ll need **Metrix.Bar 0.4.7 or later** with **Plus**.

1. Download [bark.bar](dist/bark.bar?raw=1) and import it into Metrix.Bar.
2. Under **Inbox**, create a dedicated inbox or choose an existing one. Select it in the dashboard settings to grant read access.
3. Copy the inbox's private Webhook URL. Set the `INBOX_WEBHOOK` environment variable on the sending device to that URL. The examples use the default URL authentication.

```sh
curl "$INBOX_WEBHOOK" --json '{
  "group": "Deployments",
  "title": "Web 2.8.4 is live",
  "markdown": "- **4 regions** updated\n- Build `#482` took **43s**",
  "url": "https://deploy.example.com/482"
}'
```

Open the dashboard and press **Deployments** to see the two release details. For a quick text notification, a form works too.

```sh
curl "$INBOX_WEBHOOK" --data-urlencode 'group=Home' --data-urlencode 'body=Front door locked'
```

The inbox accepts [Bark-style POST requests](https://github.com/Finb/Bark/blob/master/docs/en-us/tutorial.md) without a device key. To notify your iPhone as well, send a separate request to Bark. The dashboard has no access to your iPhone's notification history.

## System notifications

On Windows 10 and later, macOS and Linux, Bark shows system notifications by default. Click a notification to open the message and mark it as read. If several messages arrive together, the notification shows their count and the latest one's group, title and preview. Passive messages are excluded. Connecting an inbox or browsing history won't trigger alerts.

Turn off **System notifications** in Bark's dashboard settings to hide previews on your desktop or lock screen. The unread count and notch still work.

## Read your messages

Press **Cmd/Ctrl + R** to refresh. When a message is selected, **Cmd/Ctrl + Y** switches between the pager and history.

| Grouped messages                                                                                                                                                                                                                    | Expanded notch                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/en-panel-dark.webp"><img src="docs/en-panel-light.webp" width="400" alt="Nine unread messages on the dial and a red light beside the Singapore alert"></picture> | <img src="docs/en-notch-dark.webp" width="488" alt="The latest latency reading and a copy button in the notch"> |

- **Find a message.** Click the dial to see the newest messages first. Select a row to read the full message on the left. Scroll within the message for more. Press a group key to filter, **All** to clear the filter, or **×** to close the list. The white key shows the current group.
- **Page through messages.** The left arrow moves to a newer message and the right arrow to an older one. They follow the visible list. With the list closed, they stay in the current group.
- **Manage unread messages.** Automatic previews and opening the list leave messages unread. Selecting, paging to or successfully copying a message marks it as read. The single check marks the current message. The double check marks **all loaded messages, including other groups**.
- **Spot a burst.** Each segment on the dial covers two minutes of the last hour. The newest sits just before twelve. The dots on each key run from oldest to newest. Three dots in a column mean at least three messages in two minutes.
- **Follow new arrivals.** Enable the notch on supported Macs and Windows PCs to see new pushes while keeping your place in the panel. A red light signals an unread urgent or time-sensitive notification.

## Choose what to send

Include a nonempty `body` or `markdown` field. All other fields are optional. JSON and URL-encoded forms use the same names.

| Field               | What it does                                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markdown`          | Displays headings, bold text, lists, quotes, code, tables and links in the panel and expanded notch. Takes precedence over `body`.                  |
| `body`              | Shows plain text with line breaks. Bark also recognizes common Markdown formatting here.                                                            |
| `title`, `subtitle` | Add a plain-text heading and subheading.                                                                                                            |
| `group`             | Groups related pushes. Without it, the key shows the inbox name. Matching names in different inboxes stay separate.                                 |
| `level`             | Priority runs from `critical` to `timeSensitive`, `active` (default) and `passive`. Passive messages won't wake the notch.                          |
| `copy`              | Sets the text the copy button puts on the clipboard, such as an order number. By default it copies the original message, including Markdown syntax. |
| `url`               | Adds a clickable domain below the message for an HTTP or HTTPS address.                                                                             |

## Missing a notification?

- **The unread count changes but no alert appears.** Check **System notifications** in Bark and allow notifications for Metrix.Bar in your system settings. Check Focus assist on Windows 10. Test with a new message without `level=passive`. On Linux, opening a message from a notification requires a desktop that supports notification actions.
- **Nothing arrived.** Check for the delivery in Metrix.Bar's Inbox. Confirm that Bark has access to the right inbox, receiving is active and the message has content. GET push URLs aren't supported.
- **Older messages are missing.** Click the dial, clear the group filter and scroll down. If the dial is inactive, press **Load older messages** when available. Bark checks the latest 30 Webhooks up to 64 KiB across your selected inboxes and loads 30 more at a time. It skips unrelated payloads. Counts and activity reflect loaded messages.

## Privacy and permissions

Keep your Webhook URL private. Bark can read messages in every inbox you select, so a dedicated inbox is recommended. Metrix.Bar stores deliveries. The dashboard stores only read IDs locally, displays Markdown images as links and skips remote notification icons. It writes to the clipboard only when you click copy. Remember that the expanded notch can show message content during screen sharing.

[Apache-2.0 license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt)
