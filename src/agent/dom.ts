/** DOM helpers of the guidance tools: find an element by its `data-agent-id`, wait for it, flash it. */

const esc = (id: string) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/["\\]/g, "\\$&"));

/** The element the id names (`[data-agent-id]`). An element with no box of its own (`display: contents`) gives its first
 *  child with one. */
export function findAgentElement(id: string, root: ParentNode = document): HTMLElement | null {
  const el = root.querySelector<HTMLElement>(`[data-agent-id="${esc(id)}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width || r.height) return el;
  for (const c of Array.from(el.children) as HTMLElement[]) {
    const cr = c.getBoundingClientRect();
    if (cr.width || cr.height) return c;
  }
  return el;
}

export function isShown(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return false;
  const st = getComputedStyle(el);
  return st.visibility !== "hidden" && st.display !== "none";
}

/** FR-GUI-02: resolves with the element once it is on screen, or null after `timeout` ms. */
export function waitForAgentElement(id: string, timeout = 5000): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const now = findAgentElement(id);
    if (now && isShown(now)) return resolve(now);
    const started = Date.now();
    const tick = () => {
      const el = findAgentElement(id);
      if (el && isShown(el)) return resolve(el);
      if (Date.now() - started >= timeout) return resolve(null);
      setTimeout(tick, 100);
    };
    setTimeout(tick, 100);
  });
}

/** FR-ACT-02: a short Sky Blue ring on an element the agent changed (inline styles: works before any overlay loads). */
export function flashElement(el: HTMLElement, ms = 1600): void {
  const prev = { outline: el.style.outline, offset: el.style.outlineOffset, transition: el.style.transition, radius: el.style.borderRadius };
  el.setAttribute("data-agent-flash", "");
  el.style.transition = "outline-color 300ms ease";
  el.style.outline = "2px solid hsl(var(--brand-sky, 193 99% 57%))";
  el.style.outlineOffset = "3px";
  if (!prev.radius) el.style.borderRadius = "6px";
  window.setTimeout(() => {
    el.removeAttribute("data-agent-flash");
    el.style.outline = prev.outline; el.style.outlineOffset = prev.offset; el.style.transition = prev.transition; el.style.borderRadius = prev.radius;
  }, ms);
}

/** Scroll the element to the middle of its scroller, respecting reduced motion. */
export function scrollIntoViewSoft(el: HTMLElement): void {
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
}

/** Short visible text of an element (custom screens; `get_element_text`). */
export function elementText(el: HTMLElement, max = 500): string {
  const t = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
