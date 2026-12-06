// Shared page checks of the responsive harness (responsive-matrix.mjs, final-perm-responsive.mjs): A overflow, B beyond /
// masked, C one-line headers, D 44 px touch targets, M permission placeholders / empty menus, T small text, O overlays.
export const PKG_ROOTS = "[data-sf-header], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-record-page], [data-sayr-record-page], [data-grid-cards], [data-testid^=resp-], [data-doctype]";

export async function check(page, scope, coarse, all, phone) {
  return page.evaluate(({ scope, coarse, PKG_ROOTS, all, phone }) => {
    const vw = document.documentElement.clientWidth;
    const root = scope ? (document.getElementById(scope + "-content") || document.getElementById(scope)) : document.body;
    if (!root) return { missing: true };
    const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && !el.closest(".sr-only"); };
    const label = (el) => (el.tagName.toLowerCase() + (el.getAttribute("aria-label") ? `[${el.getAttribute("aria-label")}]` : "") + " " + (el.textContent || "").trim().slice(0, 30)).replace(/\s+/g, " ");
    const holder = (el) => {
      for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === "visible") continue;
        const r = p.getBoundingClientRect();
        if (r.left < -1 || r.right > vw + 1) continue;
        return /auto|scroll/.test(ox) ? "scroll" : "masked";
      }
      return null;
    };
    const fails = [];
    if (document.documentElement.scrollWidth > vw) fails.push(`A document ${document.documentElement.scrollWidth} > ${vw}`);
    const scopes = [root, ...document.querySelectorAll("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]")];
    const seen = new Set();
    for (const s of scopes) for (const el of [s, ...s.querySelectorAll("*")]) {
      if (seen.has(el) || !visible(el)) continue;
      // a progress indicator is translated inside its own clipped track by design (Radix Progress): not content
      if (el.parentElement?.closest("[role=progressbar]")) continue;
      // map tiles are clipped by the map's own viewport by design (Leaflet)
      if (el.closest(".leaflet-pane")) continue;
      seen.add(el);
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) {
        const h = holder(el);
        if (h === null) fails.push(`B beyond: ${label(el)} [${Math.round(r.left)}, ${Math.round(r.right)}]`);
        else if (h === "masked") fails.push(`B masked: ${label(el)} [${Math.round(r.left)}, ${Math.round(r.right)}]`);
      }
    }
    for (const row of document.querySelectorAll("[data-sf-header]")) {
      if (!visible(row) || !(root.contains(row) || row.closest("[data-sf-header=shell]"))) continue;
      const kids = [...row.children].filter(visible).map((k) => k.getBoundingClientRect());
      const hr = row.getBoundingClientRect();
      if (kids.some((k) => k.top >= kids[0].bottom - 2) || hr.height > 72) fails.push(`C header ${row.getAttribute("data-sf-header")} wraps (h ${Math.round(hr.height)})`);
    }
    // M: no "No actions available" placeholder, no opened menu without items (0.11.0 final, owner task §5.2)
    for (const el of document.querySelectorAll("[data-no-actions]")) if (visible(el)) fails.push(`M placeholder: ${label(el)}`);
    for (const m of document.querySelectorAll("[role=menu]")) if (visible(m) && !m.querySelector("[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]")) fails.push("M empty menu");
    const warns = [];
    if (phone) for (const el of root.querySelectorAll("*")) {
      if (!el.closest(PKG_ROOTS + (all ? ", .p-6" : "")) || !visible(el) || el.closest("pre, code, [aria-hidden=true]")) continue;
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 12) warns.push(`T ${Math.round(fs * 10) / 10}px: ${label(el)}`);
    }
    if (coarse) {
      for (const el of document.querySelectorAll("button, a[href], [role=button], [role=tab], [role=menuitem], [role=option], [role=checkbox], [role=switch], [role=radio], [role=combobox], input:not([type=hidden]), select, textarea")) {
        if (!visible(el) || !(el.closest(PKG_ROOTS) || (all && root.contains(el) && el.closest(".p-6"))) || !(root.contains(el) || el.closest("[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-sf-header=shell]"))) continue;
        if (el.closest("[aria-hidden=true]") || el.closest(".rdp-weekdays")) continue;
        const r = el.getBoundingClientRect();
        if (r.right < 0 || r.left > vw || r.bottom < 0) continue;
        if (el.tagName === "A" && !el.getAttribute("aria-label") && getComputedStyle(el).display === "inline") continue; // inline text links (WCAG 2.5.8 exception)
        // an input inside a <label data-sf-hit> is hit through the label's ::after (a label click activates its control)
        const host = el.matches("input") && el.closest("label[data-sf-hit]") ? el.closest("label[data-sf-hit]") : el;
        const a = getComputedStyle(host, "::after");
        // a ::after hit area counts only when the control does not clip it itself (overflow hidden ⇒ not hit-testable)
        const abs = a.content && a.content !== "none" && a.position === "absolute" && getComputedStyle(host).overflowX === "visible" && getComputedStyle(host).overflowY === "visible";
        const w = Math.max(r.width, abs ? parseFloat(a.width) || 0 : 0), h = Math.max(r.height, abs ? parseFloat(a.height) || 0 : 0);
        if (w < 44 - 0.5 || h < 44 - 0.5) fails.push(`D target ${label(el)} ${Math.round(w)}×${Math.round(h)}`);
      }
    }
    // D2 (coarse): an enlarged hit area (data-sf-hit / indicator ::after) must not cover a neighbouring target (§6.11)
    if (coarse) {
      const ctl = "button, a[href], [role=button], [role=checkbox], [role=switch], [role=radio], [role=tab], input:not([type=hidden]), select, textarea";
      // while a modal is open the page behind it is inert: compare only controls inside the topmost modal
      // (aria-modal, or Radix's modal mode: the body scroll-locked; a popover's role=dialog does not lock the page)
      const locked = document.body.hasAttribute("data-scroll-locked");
      const modal = [...document.querySelectorAll("[role=dialog], [role=alertdialog]")].filter((d) => visible(d) && !d.closest("[id$=-content]") && (d.getAttribute("aria-modal") === "true" || locked)).pop();
      const inScope = (el) => visible(el) && (modal ? modal.contains(el) : (root.contains(el) || el.closest("[role=dialog], [role=alertdialog]"))) && (el.closest(PKG_ROOTS) || (all && el.closest(".p-6")));
      const hitOf = (el) => {
        const r = el.getBoundingClientRect(); const a = getComputedStyle(el, "::after");
        const cs = getComputedStyle(el);
        if (!(a.content && a.content !== "none" && a.position === "absolute" && cs.overflowX === "visible" && cs.overflowY === "visible")) return null;
        const w = Math.max(r.width, parseFloat(a.width) || 0), h = Math.max(r.height, parseFloat(a.height) || 0);
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
      };
      const hosts = [...document.querySelectorAll("[data-sf-hit], button[role=checkbox], button[role=radio], button[role=switch]")].filter(inScope);
      const others = [...document.querySelectorAll(ctl)].filter(inScope);
      for (const h of hosts) {
        const hr = hitOf(h); if (!hr) continue;
        for (const o of others) {
          if (o === h || h.contains(o) || o.contains(h) || (o.matches("input") && o.closest("label") === h) || (h.tagName === "LABEL" && h.contains(o))) continue;
          const orc = o.getBoundingClientRect();
          const ox = Math.min(hr.right, orc.right) - Math.max(hr.left, orc.left), oy = Math.min(hr.bottom, orc.bottom) - Math.max(hr.top, orc.top);
          // the other control painted above wins the overlap only if it is later in the DOM AND positioned; report any overlap ≥ 4 px
          if (ox >= 4 && oy >= 4) { fails.push(`D2 hit area of ${label(h)} covers ${label(o)} (${Math.round(ox)}×${Math.round(oy)})`); break; }
        }
      }
    }
    return { vw, fails, warns: [...new Set(warns)].slice(0, 20) };
  }, { scope, coarse, PKG_ROOTS, all: !!all, phone: !!phone });
}

export async function overlay(page, sheet, phone) {
  return page.evaluate(({ sheet, phone }) => {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const el = [...document.querySelectorAll("[role=dialog],[role=alertdialog],[role=menu],[role=listbox]")].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest("[id$=-content]")).pop();
    if (!el) return ["O nothing opened"];
    const r = el.getBoundingClientRect();
    const f = [];
    if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) f.push(`O overlay outside the viewport [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    if (sheet && phone && (Math.abs(r.left) > 1 || Math.abs(r.right - vw) > 1 || Math.abs(r.bottom - vh) > 1)) f.push(`O not a bottom sheet [${Math.round(r.left)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    if (el.scrollHeight > el.clientHeight + 1 && !/auto|scroll/.test(getComputedStyle(el).overflowY)) f.push("O content cut off (no internal scroll)");
    return f;
  }, { sheet, phone });
}

