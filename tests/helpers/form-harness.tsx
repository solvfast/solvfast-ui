/** Shared harness for the 0.11.0-rc.1 parity tests: a FrappeFormView / any node over the SIMULATED backend
 *  (`createFixtureTransport`). Nothing here talks to a Frappe site. */
import * as React from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { createFrappeClient, type FrappeApi, type FrappeTransport } from "../../src/frappe/client";
import { FrappeProvider } from "../../src/frappe/FrappeProvider";
import type { DocTypeMeta, FixtureBackend, FrappeDoc, MetaBundle } from "../../src/frappe/contract";
import { createFixtureTransport, type FixtureHandler } from "../../src/frappe/testing";

export const ALL = { read: true, write: true, create: true, submit: true, cancel: true, amend: true, delete: true, email: true, share: true, print: true };
export const allRights = { levels: [ALL], can: (p: string) => !!(ALL as Record<string, boolean>)[p], known: true };
export const bundleOf = (meta: DocTypeMeta, children: Record<string, DocTypeMeta> = {}): MetaBundle => ({ doctype: meta.name, meta, children });

export function polyfills() {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
}

export interface HarnessOpts {
  meta?: Record<string, DocTypeMeta[]>;
  docs?: FixtureBackend["docs"];
  handlers?: Record<string, FixtureHandler>;
  wrap?: (t: FrappeTransport) => FrappeTransport;
  lang?: "en" | "ar";
  user?: string;
  roles?: string[];
  realtime?: import("../../src/frappe/contract").RealtimePort;
}

export function harness(ui: React.ReactElement | ((client: FrappeApi) => React.ReactElement), o: HarnessOpts = {}) {
  const transport = createFixtureTransport({ meta: o.meta ?? {}, docs: o.docs ?? {}, user: o.user }, { handlers: o.handlers });
  const client = createFrappeClient({ transport: o.wrap ? o.wrap(transport) : transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (node: React.ReactElement) => (
    <ThemeProvider defaultTheme="light" defaultLanguage={o.lang ?? "en"} storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={client} realtime={o.realtime} session={{ user: o.user ?? "Administrator", roles: o.roles ?? ["System Manager"] }}>{node}</FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
  const utils = render(wrap(typeof ui === "function" ? ui(client) : ui));
  const calls = (method?: string) => transport.store.calls.filter((c) => !method || c.method === method);
  return { transport, client, qc, calls, rerender: (n: React.ReactElement) => utils.rerender(wrap(n)) };
}

export type { FrappeDoc };
