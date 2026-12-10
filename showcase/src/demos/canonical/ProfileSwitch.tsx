/**
 * The simulated-profile switch and its scope wrapper — extracted unchanged from `pages/reference/permissions.tsx`
 * (the Permissions Playground imports it from here).
 *
 * DOM contract (e2e/showcase-smoke.mjs, e2e/final-perm-responsive.mjs, e2e/responsive-list-e.mjs):
 *  - the switcher is `[data-perm-profiles]` (role radiogroup) with one `[role=radio][data-perm-profile-id=<id>]` per
 *    profile, in `PROFILE_ORDER`; arrow keys move and select (mirrored in RTL), as a native radio group does — the DS
 *    ToggleGroup `type="single"` provides all of it (0.12.0-record.5);
 *  - the demo of the active profile is wrapped in `[data-perm-profile=<id>]` carrying `data-perm-absent` /
 *    `data-perm-present` (pipe-separated EN|AR accessible names) — `PermissionScope` renders exactly that.
 * final-perm-responsive walks every radio of a `[data-perm-profiles]` it finds inside `#<section>-content` and then reads
 * the `[data-perm-profile]` wrapper: use ONE switch per section, and always wrap the profile-driven demo in a
 * `PermissionScope`, or restricted profiles fail its P0 check ("declares no absent actions").
 */
import * as React from "react";
import { ToggleGroup, ToggleGroupItem, cn } from "@ui";
import { PROFILES, PROFILE_ORDER, type ProfileId } from "../../../../playground/src/demo/permission-profiles";
import { l, useTr } from "../../i18n";

/** The profile switcher: the DS ToggleGroup `type="single"` (record.5: a radiogroup whose arrow keys move AND select,
 *  mirrored in RTL, with the checked radio as the tab stop) — no longer a Showcase-local radio implementation. */
export function ProfileSwitch({ value, onChange }: { value: ProfileId; onChange: (v: ProfileId) => void }) {
  const tr = useTr();
  return (
    <ToggleGroup type="single" value={value} onValueChange={(v) => { if (v) onChange(v as ProfileId); }}
      aria-label={tr(l("Simulated user profile", "ملف المستخدم المحاكى"))} data-perm-profiles="" className="flex flex-wrap justify-start gap-1.5">
      {PROFILE_ORDER.map((id) => (
        <ToggleGroupItem key={id} value={id} data-perm-profile-id={id}
          className={cn("h-auto min-h-9 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2",
            "data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground")}>
          {tr(PROFILES[id].label)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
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
