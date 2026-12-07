# 0.12 icon sizing and touch-target standard (P0): proofs

Baseline: the Showcase of `ea643c2` (0.12.0-dev.2, the same CSS as 0.11.0), at `/home/frappe/sfui-dev/rc-baseline/showcase-ea643c2`.
"After" is this branch's Showcase (`npx vite build --config e2e/icon-standard/vite.showcase.local.mjs`, which is the
Showcase config with a worktree-local cache dir). Both builds are served by `python3 -m http.server 5190 --bind 127.0.0.1`
from a folder that links `base/`, `cur/`, `head0/` (ea643c2 rebuilt here) and `fixed/` (described below).

## Tools

| file | what it does |
|---|---|
| `scan-button-icons.mjs` | A static (TypeScript AST) scan for icons inside `<Button>` (any depth), `<DropdownMenuSubTrigger>` (any depth) and `<DropdownMenuItem>` (direct children) that have a size class other than 16 px. `--fix` rewrites them to `size-4`, except in the 5 protected files. `results/protected-icon-fixes.json` holds what is left. |
| `glyph-sizes.mjs` | The rendered size of every visible `<svg>` in every Showcase section, compared between two builds in DOM order. |
| `touch-sweep.mjs` | The coarse-pointer sweep of icon-only controls (hasTouch + isMobile) at 390 and 768, en (LTR) and ar (RTL). Details below. |
| `summarize-sweep.mjs` | The before/after table, written to `results/touch-summary.md`. |
| `pixel-diff.mjs` + `compare-shots.py` | Screenshots of sections (and of opened menus, dialogs and sheets) at 1440 × 900 with a fine pointer, compared pixel by pixel. |
| `vitest.local.mts` | vitest with a worktree-local cache dir. |

## Results

### Unit tests, types and checks

- `tests/icon-standard.test.tsx` has 8 tests. jsdom has no cascade, so each test builds the real Tailwind utilities for the rendered markup, adds `styles/theme.css`, and resolves the winning `width` by specificity, then by source order. The tests check that:
  - an icon with no class inside a Button resolves to `1rem`, both a plain `<svg>` and a lucide icon (`lucide-trash-2` carries no size);
  - an explicit `size-3.5`, `h-3.5 w-3.5`, `sf-icon-sm` or `sf-icon-lg` wins;
  - the same holds for DropdownMenuItem and SubTrigger;
  - the `sf-icon-button` hook is present for `icon` / `icon-sm`, also through `asChild`, and absent for text sizes;
  - the coarse-pointer rule exempts the hook from the 44 px growth and gives it a 44 px `::after`;
  - no rule inside a media query sizes an svg.
- Full `vitest run` on the final HEAD (forks, at most 4): **3056 passed, 2 skipped, 11 todo** (the baseline 3048, plus 8 new; the Calendar-day hook test was added to an existing case). `tsc --noEmit` is clean, and `check:boundaries` and `check:icons` pass.
- Two DOM-capture tests (`canon-lib-identical` RP F-8 and `workflow-actions-compact-dom`) now map the deliberate Button/menu class change back with `tests/helpers/icon-standard.ts` before they compare. The snapshots themselves are not updated.

### Desktop pixel identity (1440 × 900, fine pointer)

**33 targets (34 listed; `adv-list` dropped) × {en, ar} × {light, dark} = 132 image pairs.** A pixel counts as changed only when its delta is > 2/255 (see Noise floor). The targets are:
- sections: app shell demo and section, shell parts, navigation menu, breadcrumb, pagination, ref-list, list-view, frappe-list-view, frappe-list, p35-list, record-page-crm, ref-record, ref-sayr, record-p35, frappe-record-actions, frappe-form-sidebar, ref-form, frappe-forms, fields, core-fields, type-config, page-header, button, tabs, menubar, release-010;
- opened overlays: the dropdown menu, the record-page ⋯ menu, the list ⋯ menu, a dialog, a sheet and an alert dialog.

`adv-list` timed out in both builds (the section never scrolls into view), so it was dropped.

**Noise floor.** `results/pixel-diff-1440-control-base-vs-base-rebuild.txt` compares the baseline with ea643c2 rebuilt in this worktree. The builds are byte-identical, yet some pixels differ:
- many images differ by **≤ 2/255** at glass edges;
- some captures shift the whole page at random: `ref-form` differed by 286k px between two identical builds.

`compare-shots.py` therefore counts a pixel as changed only when its delta is **> 2/255**. That is the same bound `e2e/compare.py` calls imperceptible.

**Result** (`results/pixel-diff-1440-base-vs-after.txt`): 113 of the 132 pairs are identical. The 19 that differ are:

| images | cause |
|---|---|
| `record-page-crm` ×4, `record-page-crm-menu` ×4 | Protected files `src/record/RecordPage.tsx` (quick-action pills) and `src/record/RecordRail.tsx` (Customize sections, Change / Clear). Their `h-3.5` / `h-3` icons now render at their own size. |
| `ref-sayr` ×4 | Protected file `src/sayr/rail.tsx:91` (Customize, 16 → 14). |
| `release-010` ×4 | Protected file `src/frappe/form/FrappeFormView.tsx` (section and record Edit pencils, 16 → 14). |
| `ref-list-ar-light`, `ref-record-en-dark` | Capture flakes. A reshoot is identical (`results/pixel-diff-1440-reshoot-flaky.txt`). |
| `type-config-ar-dark` | 2–3 px of anti-aliasing (max delta 5/255) on the IconColorPicker swatch ring, reproducible in a reshoot and absent from the control run, so caused by this change; the exact cause was not identified (no icon or icon button is at that point). Imperceptible. |

**The protected files are the only cause.** The `fixed/` build is this branch with the protected-file class fixes listed below applied to a *copy* of the tree; the protected files in this worktree were not edited. Comparing it with the baseline over record-page-crm, its menu, ref-sayr, release-010, ref-record, frappe-forms and ref-form gives **28 of 28 images identical** after one flake reshoot (`results/pixel-diff-1440-with-protected-fixes.txt`).

**Glyph sizes** (`results/glyphs-1440.log`, every Showcase section, 106 sections): the only differences are in the protected files.

### Touch (390 and 768; hasTouch + isMobile; en LTR and ar RTL)

See `results/touch-summary.md` for the full table, and `touch-sweep-{baseline,after}.{json,log}` for every control.

- **Glyphs are unchanged**: `results/glyphs-{390,768}-touch.log` (base vs after) differ only at protected-file icons (and, at
  768, header-fact glyphs that reflow beside the protected quick-action pills). Against the `fixed/` build,
  `glyphs-{390,768}-touch-with-protected-fixes.log` report **0 differences**.
- **Visible icon-only buttons** were 44 × 44 everywhere in the baseline. Now they are:

  | control | visible size |
  |---|---|
  | Button `icon` | 40 |
  | Button `icon-sm` | 32 |
  | `h-7 w-7` overrides (list-row Like, link adornments, rail headers) | 28 |
  | attachment remove | 20 |

- **Every hooked control has a 44 × 44 `::after` hit area**: min hit 44 on every target.
- **Sweep result** (the script exits 1 because of the failures below): 98 runs, 900 icon-only controls, 388 hooked (baseline 0).

  | | baseline | after |
  |---|---|---|
  | failing controls | 45 | 50 |

  - **type-config (the form-builder design tool): 45, both before and after.** Its column-count buttons and reorder handles are unhooked native controls that still grow to 44 px and overlap "Add section here" / the field preview. The overlap is the same in the baseline; this change did not touch it.
  - **The 5 extra are DataGrid "Row N actions" (core-fields, frappe-forms 768, LTR only).** One sample point of 49 fails: the outermost bottom-right one, clipped by the grid's `overflow-x-auto rounded-xl` container. The table is 4 px wider than its box in **both** builds (scrollWidth 640 / clientWidth 636).
    - The baseline's 44 px rounded button misses the same point *and* its own corners. Those misses are classified as CORNER, not failures, so the baseline shows 0 for these controls while having the same gap.
    - Probe: `probes/corner-probe.mjs`, base vs cur.

  **All other targets have 0 failures in LTR and RTL**: app shell, lists, record pages, forms, headers, dialog / sheet close, and the phone Details sheet.

**How the sweep tests each control.** For every icon-only control it:
1. scrolls the control to the centre;
2. samples a 7 × 7 lattice over its max(box, 44) square, inset 1 px for sub-pixel layout at an exact 44 px pitch;
3. requires every in-viewport point to resolve (`elementFromPoint`) to the control;
4. requires that no point lies inside another target's visible box.

The sweep makes these exceptions:
- **Not counted as "another target"**: an ancestor of the control (a clickable row) and a box that wholly contains it (a field holding its adornment).
- **CORNER (reported, not failed)**: a rounded control whose own box is its hit area. Chromium honours `border-radius` in hit testing, so its corners miss.
- **Viewport-edge clamps**: allowed.

## Icon fixes the protected files need (not applied here)

Each is `old → new`; the glyph rendered 16 px before 0.12 and renders 16 px again after the change. The list is
`results/protected-icon-fixes.json` (static scan) plus RecordRail 130–131 (a class passed as a string argument, found by
the rendered glyph diff):

- src/frappe/form/FrappeFormView.tsx:1047, :1053, :1144 — `<Pencil className="h-3.5 w-3.5">` → `size-4`
- src/record/RecordPage.tsx:163 (RecordQuickAction), :209 (RecordQuickActionMenu split) — `<Icon className="h-3.5 w-3.5">` → `size-4`
- src/record/RecordPage.tsx:200 — `<Chevron className="h-3.5 w-3.5">` → `size-4`; :211 — `<Chevron className="h-3 w-3 opacity-60">` → `size-4 opacity-60`
- src/record/RecordRail.tsx:130, :131 — `iconButton(…, "h-3.5 w-3.5")` → `"size-4"` (Change / Clear)
- src/record/RecordRail.tsx:235 — `<Icon className="h-3.5 w-3.5">` → `size-4` (Customize sections)
- src/record/RecordRail.tsx:356 — `<Pencil className="h-3 w-3">` → `size-4` (TeamChange)
- src/sayr/SayrTypeFinder.tsx:89 `<Undo2>`, :91 `<RotateCcw>` — `h-3.5 w-3.5` → `size-4`
- src/sayr/rail.tsx:91 — `<Settings2 className="h-3.5 w-3.5">` → `size-4`
- src/frappe/record/FrappeFormSidebar.tsx — none.

The touch hook needs no change in these files: their icon buttons are `size="icon"` / `"icon-sm"` Buttons and get
`sf-icon-button` from the cva (RecordRail section headers `h-7 w-7`: 28 px visible, 44 px hit, 8 px inline reserve).

## Not hooked on purpose (still 44 × 44 on touch)

- Dialog / sheet close (`.sf-dialog-close`): a borderless ×. Its 44 px box is invisible chrome and it passes the sweep.
- Borderless native icon controls in the record sidebar (Add to ToDo, Attach, Add tag, Share, tag / assignee remove,
  attachment open link: 22 of 40 controls on ref-record @390), the List View phone Filters button (`h-11`, approved List
  View design) and the type-config form-builder handles. Their growth is invisible (no border or fill), so they don't
  look oversized; hooking them is a possible follow-up (add `sf-icon-button relative`).

## Requirement 8 (mobile chrome) and the responsive matrix

- `probes/chrome-heights.mjs` → `results/chrome-heights-390.tsv`: at 390 touch, en + ar, the app top bar (72), the
  `[data-sf-header]` rows (44 / 56 / 60), the phone bottom nav (390 × 64) and the sticky bars are **unchanged**. Only
  the record Details-sheet openers changed, from 44 to 32 px visible (hooked icon-sm, 44 px hit area).
- `e2e/responsive-matrix.mjs --widths 390,768 --themes light --langs en,ar --no-routes`: **288 rows, 0 failing** on the
  after build (`results/responsive-matrix-after.log`; 14 warning-only small-text rows). The baseline run was not
  completed (nothing to compare against 0 failures). It checks overflow,
  clipping, one-line headers, ≥ 44 targets (`::after` counted), overlays, and the calendar and date-time fields.
  Calendar day cells (`variant="text" size="icon"`) get no hook: the hook comes from a compound variant that excludes
  `text`.
- `touch-sweep.mjs` still exits 1, on the 50 controls above: 45 type-config controls that also fail in the baseline,
  and 5 DataGrid corners whose same point is also clipped in the baseline.
