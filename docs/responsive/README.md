# Responsive and mobile (0.11.0-rc.4)

The package lays itself out for phones; apps add no responsive CSS of their own. One breakpoint set, one header model,
one overlay model, the same in English and Arabic, light and dark.

| Topic | File |
|---|---|
| Breakpoints, hooks, media queries | [breakpoints.md](breakpoints.md) |
| What changes on a phone by default (and how to opt out) | [defaults.md](defaults.md) |
| Props to configure per page / component | [configuration.md](configuration.md) |
| App integration: navigation adapter (Back), viewport meta, safe areas, checklist | [integration.md](integration.md) |
| Testing: the responsive matrix | [testing.md](testing.md) |

Evidence level of the package's own checks: L3 (Showcase, Playwright with touch emulation, jsdom). Real-device acceptance
is a separate step.
