/**
 * The simulated-profile switch and its scope wrapper — extracted unchanged from `pages/reference/permissions.tsx`
 * (the Permissions Playground imports it from here).
 *
 * DOM contract (e2e/showcase-smoke.mjs, e2e/final-perm-responsive.mjs, e2e/responsive-list-e.mjs):
 *  - the switcher is `[data-perm-profiles]` (role radiogroup) with one `[role=radio][data-perm-profile-id=<id>]` per
 *    profile, in `PROFILE_ORDER`; arrow keys move and select (mirrored in RTL), as a native radio group does;
 *  - the demo of the active profile is wrapped in `[data-perm-profile=<id>]` carrying `data-perm-absent` /
 *    `data-perm-present` (pipe-separated EN|AR accessible names) — `PermissionScope` renders exactly that.
 * final-perm-responsive walks every radio of a `[data-perm-profiles]` it finds inside `#<section>-content` and then reads
 * the `[data-perm-profile]` wrapper: use ONE switch per section, and always wrap the profile-driven demo in a
 * `PermissionScope`, or restricted profiles fail its P0 check ("declares no absent actions").
 */
import * as React from "react";
import { cn } from "@ui";
import { PROFILES, PROFILE_ORDER, type ProfileId } from "../../../../playground/src/demo/permission-profiles";
import { l, useTr } from "../../i18n";

/** The profile switcher: a radiogroup (arrow keys move and select, as a native radio group does). */
export function ProfileSwitch({ value, onChange }: { value: ProfileId; onChange: (v: ProfileId) => void }) {
  const tr = useTr();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const rtl = document.documentElement.dir === "rtl";
    const step = e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight") ? 1 : e.key === "ArrowUp" || e.key === (rtl ? "ArrowRight" : "ArrowLeft") ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = (i + step + PROFILE_ORDER.length) % PROFILE_ORDER.length;
    onChange(PROFILE_ORDER[n]);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={tr(l("Simulated user profile", "ملف المستخدم المحاكى"))} data-perm-profiles="" className="flex flex-wrap gap-1.5">
      {PROFILE_ORDER.map((id, i) => {
        const on = id === value;
        return (
          <button key={id} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
            data-perm-profile-id={id} onClick={() => onChange(id)} onKeyDown={(e) => onKey(e, i)}
            className={cn("min-h-9 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:bg-accent")}>
            {tr(PROFILES[id].label)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The wrapper around a profile-driven demo: `[data-perm-profile=<id>]` with the profile's `data-perm-absent` /
 * `data-perm-present` lists (from `PROFILES[id]`). It is keyed by the profile, so the demo below remounts on a switch
 * (fresh simulated site, no stale state). Markup identical to the Permissions Playground's own wrapper.
 *
 * `present` (optional): the accessible names this *surface* must show for the profile, when the page renders only part
 * of the Playground (e.g. a list has no form Duplicate / Add Row). It replaces only `data-perm-present`. The `absent`
 * list always stays the profile's full list — names a surface cannot render are trivially absent, so the
 * "unauthorized action is not rendered" check is never narrowed.
 */
export function PermissionScope({ profile, present, className = "space-y-10", children }: {
  profile: ProfileId; present?: readonly string[]; className?: string; children: React.ReactNode;
}) {
  const p = PROFILES[profile];
  return (
    <div key={profile} data-perm-profile={profile} data-perm-absent={p.absent.join("|")} data-perm-present={(present ?? p.present).join("|")} className={className}>
      {children}
    </div>
  );
}
