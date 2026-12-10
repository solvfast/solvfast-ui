# O-3 root cause — "Actions not found right after closing the ⋯ Menu" (0.12.0 final, stream C1)

**Verdict: test timing, not a DS defect.** The record's lifecycle **Actions** button is never missing, disabled, inert
or blocked. For the ~150 ms close animation of the ⋯ Menu (plus scheduling slack under load) it is still
`aria-hidden` — Radix DropdownMenu's standard modal layer — so a role query taken in that window
(`getByRole("button", { name: "Actions" })`) counts 0. The s24/s11 script takes that one role query 200 ms after
Escape, which sometimes lands inside the window.

## Evidence

Diagnostic run (same sequence as `rc-artifacts/acceptance-final/scripts/s24_s11_sequence.mjs`, candidate :5184, 16
repeats, taken while a vitest run was also loading the machine — so the timings are under load), sampling every ~40 ms for 2.5 s after Escape: the role count, and the Actions button's state (nearest
`aria-hidden` ancestor, `inert`, `disabled`, `aria-disabled`, the menu's `data-state`, `body.style.pointerEvents`).

| | observed |
|---|---|
| Before opening the Menu | button present, no `aria-hidden` ancestor, enabled, role count 1 |
| Menu open | the header row (`div.flex.items-center.justify-between.mb-4`) is `aria-hidden="true"` (Radix `hideOthers`), `body` `pointer-events: none` — expected for a modal menu |
| Right after Escape | menu `data-state="closed"` (exit animation running), `body` pointer-events already restored, button enabled, **ancestor still `aria-hidden`** → role count 0 |
| `aria-hidden` cleared after Escape | 102–296 ms (median ≈ 170 ms); 6 of 16 repeats still hidden at the 200 ms mark |
| End of every repeat (2.5 s) | role count 1 in 16/16 — never stuck |

Never seen in any sample: `inert`, `disabled` / `aria-disabled` on Actions, a lingering `pointer-events: none`, a
second open menu, or the button absent from the DOM. This matches the recorded failure signature exactly
(`afterEsc:1` from the `innerText` probe — which ignores `aria-hidden` — yet `roleCount=0`, then every later poll 1),
and explains why the baseline (record.5, :5185) shows it at the same rate: the behaviour predates the RC.

## Mechanism

`DropdownMenuContent` (src/primitives/dropdown-menu.tsx) is a Radix modal menu with
`data-[state=closed]:animate-out` (tailwindcss-animate, 150 ms). Radix applies `hideOthers()` while the content is
mounted and removes it when the content unmounts, i.e. when `Presence` sees the exit animation end. So
`aria-hidden` on the rest of the page outlives the visible close by the animation length (+ main-thread latency,
which is what pushes it past 200 ms in a busy headless run).

## Why not changed in the DS

Clearing `aria-hidden` sooner means either `modal={false}` (changes outside-click / focus-trap behaviour of every
menu) or dropping the exit animation (a visual change) — both are frozen for 0.12.0, and the transient is Radix's
Radix's behaviour, not a lost control: in every sample the button stayed in the DOM, enabled, not `inert`, with
`body` pointer-events already restored (focus return and real pointer / keyboard use during the window were not
measured separately).

## Test fix (for the acceptance harness, not in this repo)

Wait for the condition instead of a fixed 200 ms, e.g.
`await expect(page.locator("main").getByRole("button", { name: "Actions", exact: true })).toBeVisible()` or wait
until `!document.querySelector("[role=menu]")` before the role query.
