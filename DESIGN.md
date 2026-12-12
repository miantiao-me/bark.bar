# Bark

Keep the pager on a transparent flyout with a frameless window option. Preserve the dark enclosure and fixed key sizes. The dial opens history. Cmd/Ctrl+Y toggles the same view and Cmd/Ctrl+R refreshes the inbox.

## What needs attention?

Opening the pager shows the highest-priority unread message. Within each level, newer messages come first. A preview stays unread until the reader selects the message, marks it or copies it. The tray shows an icon and the unread count. The notch follows arrivals independently of the open message. Connecting an inbox never announces its existing messages. Passive pushes stay quiet.

The [Nothing OS reference](https://artifact.cafe/a/nothing-os-dot-matrix-tasteboard-pyb87i) informs the black display, matte #1B1B1D case, white LEDs and [Bark red](https://github.com/Finb/Bark/blob/master/Bark/Assets.xcassets/AppIcon.appiconset/bark.png) (#FF3B30) priority lamp in both themes. The wordmark and count use a 5 × 7 dot grid. The red lamp signals an urgent or time-sensitive unread message. Keep the priority and time above the scrolling text. The unread count and caption sit inside the activity ring. Keep 36 DIP keys stationary. Use gray fills for hover and press, a contrasting focus border and reduced opacity for disabled keys. Reserve a fixed width for the page counter and ignore repeated refresh clicks while one is pending.

System notifications default to on and use the same new arrivals as the notch. Send one notification per refresh with the number of eligible messages and the newest eligible message's plain-text preview. Use its inbox and sequence as the tag. A click opens the panel and selects that message, clearing a conflicting filter. Retire notifications on read, removal, loss of access or opt-out. Keep at most 30 pending notifications because the host retains dismissed notifications against its limit of 64.

## Was it a single alert or a burst?

The dial divides the past hour into thirty two-minute segments. Time advances clockwise, ending just before twelve. Up to three 46 DIP group keys are visible at once. Each key shows the same hour from left to right, with up to three dots per interval. Reading a message changes the count without erasing its activity. The white key identifies the current group.

## Where did I leave off?

Clicking the dial opens a 348 DIP timeline beside the 400 DIP pager. The virtual list uses stable message IDs. Keep the selected row darker than a pressed row and brighter than hover. Reserve the lamp slot after reading. Selecting a row reveals the matching group key once, then releases the list for manual scrolling. The message, timeline and group list scroll independently.

Group keys filter by inbox and group together. All restores chronological order. The arrows follow the open list or the current group when the list is closed. Keep the selected ID and group positions stable while reading. Closing the host panel releases the selection, filter and ordering so the next visit starts with the most urgent unread message.

## What can I send?

Accept JSON and URL-encoded form submissions. Prefer nonblank `markdown` over `body`. Recognize common Markdown in `body` and preserve line breaks for plain text. Use the native Markdown reader in the panel and expanded notch. Keep titles, subtitles and history summaries plain. Show image destinations as links without fetching them. The optional `url` field adds an HTTP(S) link below the message.

A four- to eight-digit first line or a labeled plain-text verification code gets a large monospace button. Tapping it copies just the digits, including leading zeros. Keep the sender’s original copy action separate. Copy uses `copy` or the original selected source, including formatting. Give feedback through a single host toast. A failed copy leaves the message unread. Ignore `autoCopy` and remote icons. Keep message contents in memory. Persist only read IDs locally. Above 500 IDs, retain only those in the loaded window.

## How far back can I read?

Read the newest 30 Webhooks up to 64 KiB across the selected Plus inboxes. Load another 30 near the end of the list or on request. A page with no matching messages must still offer access to older deliveries when available.

Merge by delivery time on startup, inbox or subscription changes and refresh. Read metadata in pages of 100 per inbox with its exclusive sequence cursor. Track the newest sequence per inbox to prevent older messages from triggering alerts. Read two payloads at a time and cache matches and non-matches in the current window. Retry failed reads and discard superseded refreshes.

## Verification

Use Metrix.Bar isolated checks with synthetic inboxes, a frozen clock and local Remix icon fixtures. Cover plain text, Markdown, image links, long code, tables, empty states, form data, filtering, paging, read-all and refresh. Capture both panel widths in light and dark themes and the expanded notch on a transparent background at 2× in English and Simplified Chinese.
