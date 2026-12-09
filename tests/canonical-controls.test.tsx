/**
 * NAV — the canonical-page kit (showcase/src/demos/canonical). ProfileSwitch is extracted from the Permissions Playground:
 * its markup must stay byte-identical (a verbatim copy of the 28c240c implementation is compared below), with the DOM
 * contract the e2e harnesses read. The data-state helpers act on the simulated transport only. SIMULATED.
 */
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider, cn } from "../src";
import { PROFILES, PROFILE_ORDER, type ProfileId } from "../playground/src/demo/permission-profiles";
import { createReferenceSite, SR } from "../playground/src/demo/reference-site";
import { l, useTr } from "../showcase/src/i18n";
import {
  AdvancedExamples, CanonicalControls, LIST_METHODS, LOADING_LATENCY, PermissionScope, ProfileSwitch, Recipe, dataStateOptions,
  siteForDataState, simulateFetch, useCanonicalProfile,
} from "../showcase/src/demos/canonical";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.dir = ""; });

/** VERBATIM copy of `ProfileSwitch` from showcase/src/pages/reference/permissions.tsx at 28c240c (the "before"). */
function BaselineProfileSwitch({ value, onChange }: { value: ProfileId; onChange: (v: ProfileId) => void }) {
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

const wrap = (ui: React.ReactElement, lang: "en" | "ar" = "en") =>
  render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}>{ui}</ThemeProvider>);

/** A controlled switch (the way permissions.tsx uses it). */
function Controlled({ Impl, start = "full" as ProfileId, onPick }: { Impl: typeof ProfileSwitch; start?: ProfileId; onPick?: (v: ProfileId) => void }) {
  const [v, setV] = React.useState<ProfileId>(start);
  return <Impl value={v} onChange={(n) => { setV(n); onPick?.(n); }} />;
}

describe("NAV.kit ProfileSwitch (extracted from the Permissions Playground)", () => {
  // 0.12.0-record.5 (dedup): ProfileSwitch now renders the DS ToggleGroup type="single" (no Showcase-local radios), so the
  // markup is no longer byte-identical (Radix adds data-state / data-orientation / dir); the accessible contract is:
  it("NAV.kit.1 the accessible contract equals the 28c240c implementation for every profile, in English and Arabic (group name, radios, order, names, checked, tab stop)", () => {
    const contract = (c: HTMLElement) => {
      const g = c.querySelector<HTMLElement>("[data-perm-profiles]")!;
      return {
        role: g.getAttribute("role"), label: g.getAttribute("aria-label"),
        radios: [...g.querySelectorAll<HTMLElement>("[role=radio]")].map((r) => [r.getAttribute("data-perm-profile-id"), r.textContent, r.getAttribute("aria-checked"), r.getAttribute("tabindex"), r.tagName, r.getAttribute("type")]),
      };
    };
    for (const lang of ["en", "ar"] as const) for (const id of PROFILE_ORDER) {
      const before = wrap(<BaselineProfileSwitch value={id} onChange={() => {}} />, lang);
      const want = contract(before.container);
      before.unmount();
      const after = wrap(<ProfileSwitch value={id} onChange={() => {}} />, lang);
      expect(contract(after.container), `${lang} ${id}`).toEqual(want);
      after.unmount();
    }
  });

  it("NAV.kit.2 DOM contract: [data-perm-profiles] radiogroup, one [role=radio][data-perm-profile-id] per profile in PROFILE_ORDER, one checked", () => {
    wrap(<Controlled Impl={ProfileSwitch} start="read-only" />);
    const group = document.querySelector("[data-perm-profiles]")!;
    expect(group.getAttribute("role")).toBe("radiogroup");
    const radios = [...group.querySelectorAll("[role=radio][data-perm-profile-id]")];
    expect(radios.map((r) => r.getAttribute("data-perm-profile-id"))).toEqual(PROFILE_ORDER);
    expect(radios.filter((r) => r.getAttribute("aria-checked") === "true").map((r) => r.getAttribute("data-perm-profile-id"))).toEqual(["read-only"]);
  });

  it("NAV.kit.3 arrow keys move and select like the baseline (wrapping; mirrored in RTL)", () => {
    for (const Impl of [BaselineProfileSwitch, ProfileSwitch]) {
      const picks: ProfileId[] = [];
      const { unmount } = wrap(<Controlled Impl={Impl} onPick={(v) => picks.push(v)} />);
      const radio = (id: string) => document.querySelector<HTMLElement>(`[data-perm-profile-id="${id}"]`)!;
      fireEvent.keyDown(radio("full"), { key: "ArrowLeft" });
      fireEvent.keyDown(radio("developer"), { key: "ArrowRight" });
      document.documentElement.dir = "rtl";
      fireEvent.keyDown(radio("full"), { key: "ArrowLeft" });
      document.documentElement.dir = "";
      expect(picks).toEqual(["developer", "full", "read-only"]);
      unmount();
    }
  });

  it("NAV.kit.4 PermissionScope renders the profile wrapper with its absent / present lists", () => {
    const { container } = render(<PermissionScope profile="read-only"><span>demo</span></PermissionScope>);
    const w = container.querySelector("[data-perm-profile]")!;
    expect(w.getAttribute("data-perm-profile")).toBe("read-only");
    expect(w.getAttribute("data-perm-absent")).toBe(PROFILES["read-only"].absent.join("|"));
    expect(w.getAttribute("data-perm-present")).toBe(PROFILES["read-only"].present.join("|"));
    expect(PROFILES["read-only"].absent.length).toBeGreaterThan(0);
  });
});

describe("NAV.kit CanonicalControls", () => {
  function Page() {
    const [profile, setProfile] = useCanonicalProfile();
    const [state, setState] = React.useState<"normal" | "loading" | "empty" | "error">("normal");
    return (
      <CanonicalControls pageId="ref-list" profile={profile} onProfileChange={setProfile} dataState={state} onDataStateChange={setState}>
        <span data-testid="toggle">page toggle</span>
        <output data-testid="state">{profile}/{state}</output>
      </CanonicalControls>
    );
  }

  it("NAV.kit.5 profile (stored like the Playground), data state, viewport links, language and theme, and the children slot", async () => {
    wrap(<Page />);
    expect(screen.getByTestId("toggle")).toBeTruthy();
    // the profile is stored in the Playground's key (shared with #ref-permissions / #perm-<id>)
    fireEvent.click(document.querySelector<HTMLElement>('[data-perm-profile-id="limited-fields"]')!);
    expect(localStorage.getItem("sfui-showcase-perm-profile")).toBe("limited-fields");
    fireEvent.click(screen.getByRole("radio", { name: "Empty" }));
    expect(screen.getByTestId("state").textContent).toBe("limited-fields/empty");
    // viewport links
    const links = [...document.querySelectorAll<HTMLAnchorElement>("[data-testid=canonical-viewports] a")].map((a) => a.getAttribute("href"));
    expect(links).toEqual(["#ref-list", "#vp768-ref-list", "#vp390-ref-list"]);
    // language and theme drive the ThemeProvider
    fireEvent.click(screen.getByRole("radio", { name: "العربية" }));
    await waitFor(() => expect(document.documentElement.dir).toBe("rtl"));
    expect(screen.getByRole("region", { name: "عناصر التحكم في الصفحة" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "داكن" }));
    await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(true));
    fireEvent.click(screen.getByRole("radio", { name: "English" }));
    await waitFor(() => expect(document.documentElement.dir).toBe("ltr"));
  });

  it("NAV.kit.6 a #perm-<profile> address (stored by the alias) reaches the page's switch", () => {
    wrap(<Page />);
    act(() => { localStorage.setItem("sfui-showcase-perm-profile", "admin"); window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(document.querySelector('[data-perm-profile-id="admin"]')!.getAttribute("aria-checked")).toBe("true");
  });

  it("NAV.kit.7 without profile / data-state props those controls are absent (the dashboard's bar)", () => {
    wrap(<CanonicalControls pageId="dashboard" />);
    expect(document.querySelector("[data-perm-profiles]")).toBeNull();
    expect(screen.queryByTestId("canonical-data-state")).toBeNull();
    expect(screen.getByTestId("canonical-viewports")).toBeTruthy();
  });
});

describe("NAV.kit data state = transport behaviour", () => {
  it("NAV.kit.8 options: loading = latency, error = failing list reads (500 default, 403 on request), normal / empty = none", async () => {
    expect(dataStateOptions("normal")).toEqual({});
    expect(dataStateOptions("empty")).toEqual({});
    expect(dataStateOptions("loading")).toEqual({ latency: LOADING_LATENCY });
    const err = dataStateOptions("error").handlers!;
    expect(Object.keys(err)).toEqual([...LIST_METHODS]);
    expect(() => err["frappe.desk.reportview.get"]({}, {} as never)).toThrow();
    try { err["frappe.desk.reportview.get"]({}, {} as never); } catch (e) { expect((e as { status?: number }).status).toBe(500); }
    const doc = dataStateOptions("error", { errorStatus: 403, scope: "doc" }).handlers!;
    expect(Object.keys(doc)).toEqual(["frappe.desk.form.load.getdoc"]);
    try { doc["frappe.desk.form.load.getdoc"]({}, {} as never); } catch (e) { expect((e as { status?: number }).status).toBe(403); }
  });

  it("NAV.kit.9 the simulated server answers: empty → no rows of the DocType; error → the list read fails; normal → rows", async () => {
    const read = async (s: ReturnType<typeof createReferenceSite>) => (await s.client.call("frappe.client.get_count", { doctype: SR })).message;
    const normal = siteForDataState((o) => createReferenceSite(o), "normal", { doctypes: [SR] });
    expect(Number(await read(normal))).toBeGreaterThan(0);
    const empty = siteForDataState((o) => createReferenceSite(o), "empty", { doctypes: [SR] });
    expect(Number(await read(empty))).toBe(0);
    const error = siteForDataState((o) => createReferenceSite(o), "error", { doctypes: [SR] });
    await expect(read(error)).rejects.toBeTruthy();
  });

  it("NAV.kit.10 simulateFetch: normal resolves the data, empty the empty value, error rejects, loading stays pending", async () => {
    await expect(simulateFetch("normal", () => [1, 2], { empty: [], delayMs: 0 })).resolves.toEqual([1, 2]);
    await expect(simulateFetch("empty", () => [1, 2], { empty: [], delayMs: 0 })).resolves.toEqual([]);
    await expect(simulateFetch("error", () => [1], { empty: [], delayMs: 0, errorStatus: 403 })).rejects.toMatchObject({ status: 403 });
    const pending = await Promise.race([simulateFetch("loading", () => 1, { empty: 0 }).then(() => "settled"), new Promise((r) => setTimeout(() => r("pending"), 20))]);
    expect(pending).toBe("pending");
  });
});

describe("NAV.kit AdvancedExamples and Recipe", () => {
  it("NAV.kit.11 advanced links are #<id> addresses with title and what; the recipe shows import, provider, minimal and complete", () => {
    wrap(<>
      <AdvancedExamples id="ref-list-advanced" items={[{ id: "frappe-list-view", title: l("FrappeListView scenarios", "x"), what: l("bar mode", "y") }]} />
      <Recipe importLine={'import { FrappeViews } from "@solvfast/ui/frappe";'} provider="<FrappeProvider client={client} />" minimal={'<FrappeViews doctype="ToDo" />'} complete="// all of it" />
    </>);
    expect(screen.getByRole("heading", { name: "Scenarios that need their own setup" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /FrappeListView scenarios/ }).getAttribute("href")).toBe("#frappe-list-view");
    expect(document.getElementById("ref-list-advanced")).toBeTruthy();
    const recipe = screen.getByTestId("recipe").parentElement!;
    for (const label of ["Import", "Provider", "Minimal example"]) expect(recipe.textContent).toContain(label);
    expect(recipe.textContent).toContain('import { FrappeViews } from "@solvfast/ui/frappe";');
    fireEvent.click(screen.getByRole("button", { name: "Show code" }));
    expect(recipe.textContent).toContain("// all of it");
  });
});
