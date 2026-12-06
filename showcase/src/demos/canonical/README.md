# Canonical-page kit (`showcase/src/demos/canonical`)

These are the shared controls for the three recommended pages in **Build an Application**: List View `#ref-list`, Form View `#ref-form` and Record Page `#ref-record`. The Dashboard `#dashboard` uses them too. They exist only in the Showcase and are not part of the package. Import everything from `../../demos/canonical` (the `index.ts` barrel).

| Export | File | Props / signature |
|---|---|---|
| `ProfileSwitch` | `ProfileSwitch.tsx` | `{ value: ProfileId; onChange(id) }`: the Permissions Playground's switch, moved here unchanged. |
| `PermissionScope` | `ProfileSwitch.tsx` | `{ profile: ProfileId; className?: string = "space-y-10"; children }`: the `[data-perm-profile]` wrapper. |
| `useCanonicalProfile()` | `CanonicalControls.tsx` | Returns `[id, choose, PROFILES[id]]`. Stored with `readProfile`/`storeProfile` and follows `#perm-<id>`. |
| `CanonicalControls` | `CanonicalControls.tsx` | `{ pageId; profile?; onProfileChange?; dataState?; onDataStateChange?; dataStates?; viewports? = true; appearance? = true; children?; className? }` |
| `DataState`, `DATA_STATES`, `DATA_STATE_LABEL` | `dataState.ts` | `"normal" \| "loading" \| "empty" \| "error"` |
| `dataStateOptions(state, cfg?)` | `dataState.ts` | Returns `{ latency? , handlers? }` to spread into `createReferenceSite` / `createSimSite` / `createSayrSite` options. |
| `siteForDataState(create, state, cfg?)` | `dataState.ts` | Builds the site with those options. In the empty state it also clears `cfg.doctypes`. |
| `emptyDocTypes(site, doctypes)` | `dataState.ts` | Clears the simulated server's tables for those DocTypes. |
| `simulateFetch(state, load, { empty, delayMs?, errorStatus? })` | `dataState.ts` | The same four states for a demo that has no Frappe site, such as the dashboard. |
| `DataStateConfig` | `dataState.ts` | `{ errorStatus?: 403 \| 500 (500); scope?: "list" \| "doc" \| "all" ("list"); message?; doctypes? }` |
| `AdvancedExamples` | `AdvancedExamples.tsx` | `{ items: { id, title: L, what: L }[]; id?; title?; description? }`: links to `#<id>`. |
| `Recipe` | `Recipe.tsx` | `{ importLine; provider?; minimal; complete?; id?; title?; description? }` |
| `CodeBlock` | `Recipe.tsx` | `{ label: L; code }`: one labelled code block with a Copy button. |

## Rules (from the Phase-2 brief)

### Permission profile
- The profile is applied to the simulated site's session and DocPerms, as `pages/reference/permissions.tsx` does: `PROFILES[id].permissions`, plus `srMeta: PLAYGROUND_SR` and `extraUsers: PLAYGROUND_USERS` for Service Request.
- Never hide a control in page JSX.
- Wrap the profile-driven demo in `<PermissionScope profile={id}>`.
- Render **one** switch per section. `e2e/final-perm-responsive.mjs` walks every radio of the `[data-perm-profiles]` it finds in `#<id>-content`, then reads the `[data-perm-profile]` wrapper's `data-perm-absent` / `data-perm-present`. A restricted profile with no wrapper fails its P0 check.

### Data state
- Each state changes how the simulated transport behaves:
  - Loading: a one-hour `latency`.
  - Error: failing handlers (500 or 403).
  - Empty: emptied tables.
- This is the `frappe-list-view` scenario picker's mechanism.
- Handlers replace methods outright, so an error applies to every DocType read through those methods.
- Rebuild the site when the state changes: put the state in the `useMemo` deps.
- If the page passes its own `handlers`, merge them so neither side is lost. Spreading `...o` after your own options would drop your handlers in the Error state; spreading it before would switch Error off. Write `createReferenceSite({ ...mine, ...o, handlers: { ...mine.handlers, ...o.handlers } })`, so the failing reads win.

### Viewport links
- Desktop = `#<id>`, Tablet = `#vp768-<id>`, Phone = `#vp390-<id>`. They open the existing ViewportDemo.
- The links are hidden inside its frame.

### Language and theme
- These set the Showcase ThemeProvider through `setLanguage` / `setTheme`, the same state as the header buttons.

### Layout
- The bar is sticky from 1024 px, below the Showcase header. On phones and tablets it stays in the normal page flow (it wraps to several rows there).
- Every control in the bar is at least 44 px high on phones and on any coarse (touch) pointer.
- Do not give any element an id that ends in `-content`. The smoke test counts `[id$="-content"]` to find open sections.
