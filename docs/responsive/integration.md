# App integration

## 1. Back navigation — the navigation adapter
The header's Back uses `useBackAction` (src/navigation, contract in ROUND3 Addendum B). Mount one provider at the app root
with the app's router (or the History API adapter):

```tsx
import { NavigationProvider, createBrowserNavigationAdapter, createRouterNavigationAdapter } from "@solvfast/ui";
// React Router (basename "/studio"): navigation through the router, Back / canGoBack from the browser history
const navigate = useNavigate();
const adapter = React.useMemo(() => createRouterNavigationAdapter({ navigate: (href, { replace }) => navigate(href, { replace }), basePath: "/studio" }), [navigate]);
// or, router-free: createBrowserNavigationAdapter({ basePath: "/studio" })
// (options: src/navigation/adapter.ts — RouterNavigationAdapterOptions { navigate, getLocation?, subscribe?, basePath?, stripBasePath? })
<NavigationProvider adapter={adapter} basePath="/studio"><App /></NavigationProvider>
```
- Back is shown only when the adapter reports an in-app entry behind the page (`canGoBack`) or the page passes a
  `fallbackHref` (e.g. a record → its list). Without a provider: only with a `fallbackHref`.
- Never hard-code app routes in the package: the app passes `fallbackHref`.
- Back never leaves the app's origin / basePath (the adapter refuses).

## 2. Viewport meta and safe areas
```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```
`viewport-fit=cover` makes `env(safe-area-inset-*)` non-zero on notched phones (bottom sheets, MobileNav pad with it).

## 3. Don'ts
- No app-specific responsive CSS for package components; no `overflow-x: hidden` on page roots to hide a broken layout.
- Don't pass fixed widths to dialogs on phones (`max-w-*` is ignored below 768 px by design; use `phone="dialog"` if a
  dialog must stay centred).
- Pass actions to headers as `primaryAction` / `secondaryActions`, not as a long `actions` node.

## 4. Checklist per page (phone, EN + AR, light + dark)
No sideways page scroll at 360 px · header one line · Back where expected · every control ≥ 44 px · dialogs as sheets
with their buttons reachable above the keyboard · rail reachable (Details) · child tables as cards.
