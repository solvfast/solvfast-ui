# Breakpoints (0.11.0-rc.4)

| Name | Width | Tailwind | Query |
|---|---|---|---|
| phone | < 768 px | below `md:` | `not all and (min-width: 768px)` (`PHONE_QUERY`) |
| tablet | 768–1023 px | `md:` … below `lg:` | `(min-width: 768px)` |
| desktop | ≥ 1024 px | `lg:` | `(min-width: 1024px)` |

Queries are `min-width` queries like Tailwind's, so JS (`useIsPhone()`) and CSS (`md:`) flip at the same pixel.

```tsx
import { useBreakpoint, useIsPhone, useMediaQuery, MEDIA_QUERIES } from "@solvfast/ui";
const bp = useBreakpoint();            // "phone" | "tablet" | "desktop" (server: "desktop")
const phone = useIsPhone();            // server: false
const touch = useMediaQuery(MEDIA_QUERIES.coarsePointer);
```
Each query has one `matchMedia` listener for the whole page however many components use it.
Framework-free access (no React): `matchesMedia(q)`, `subscribeMedia(q, fn)`, `currentBreakpoint()`.

## Dialogs and sheets on phones
- `DialogContent` / `AlertDialogContent` `phone="sheet"` (default) · `"fullscreen"` · `"dialog"` (centred, rc.3).
- `SheetContent side="bottom"` = bottom sheet; `side="right" phoneSide="bottom"` = side panel on desktop, bottom sheet on phones.
- Keyboard: while a phone sheet is open `--sf-vvh` / `--sf-kb` are set on `<html>` from `visualViewport`.
- Safe areas: add `viewport-fit=cover` to the app's viewport meta.
