# AssistantLauncher — the site's assistant on every page

Since 0.11.0-dev.7. A floating button at the bottom-end corner (bottom-right in English, bottom-left in Arabic; above
the mobile bar on phones) opens a side panel showing the assistant's own page in a frame. Ctrl/Cmd+J toggles it.

The assistant app keeps its code, its data and its look: the package only places it. The frame loads on the first open
(no cost on pages where nobody opens it) and stays loaded while the page is open, so a conversation survives closing the
panel.

## Where it comes from

The server decides whether the site has an assistant and writes it into the page boot:

```json
{ "user": "…", "assistant": { "url": "/ai-copilot/panel", "label": { "en": "Senaiy", "ar": "سناي" }, "icon": "/assets/…/mark.svg" } }
```

- `url` (required): a same-origin path. Anything else is refused.
- `label`: the button's tooltip and the panel's name. Default "Open the assistant" / "Assistant".
- `icon`: an image used as a mask, so it takes the button's colour in light and dark. Default a sparkle icon.

`AppShell` reads `window.__sf_boot.assistant` by itself. An app on the shell does nothing more: it gets the launcher
while the assistant is installed and loses it when it is removed. Override with `assistant={…}`, hide with
`assistant={false}`.

A page without `AppShell` mounts it once, from whatever boot it has:

```tsx
import { AssistantLauncher, readShellAssistant } from "@solvfast/ui";

const assistant = readShellAssistant(window.sayr_boot?.assistant);
{assistant && <AssistantLauncher assistant={assistant} />}
```

It needs `ThemeProvider` above it (labels and language).

## The page in the frame

It talks back with `window.parent.postMessage(message, window.location.origin)`:

| message | effect |
|---|---|
| `{ source: "sf-assistant", action: "close" }` | hides the panel; focus returns to the button |
| `{ source: "sf-assistant", action: "navigate", url: "/ai-copilot/assistant/chat/1" }` | opens that same-origin path in the tab |

Messages from another origin, or from any window but the panel's frame, are ignored.

## Props

| prop | type | default | |
|---|---|---|---|
| `assistant` | `ShellAssistant` | — | `{ url, label?, icon? }` |
| `shortcut` | `boolean` | `true` | Ctrl/Cmd+J toggles the panel |
