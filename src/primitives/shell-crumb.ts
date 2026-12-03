/**
 * The record's step at the end of the shell's breadcrumb trail (`AppShell breadcrumbs`): a record page publishes its
 * title here and the top bar reads `Tickets › Login does nothing`. Same stack as the shell's page title (the most
 * recently mounted page wins). Nothing happens outside an AppShell, or in one without `breadcrumbs`.
 */
import * as React from "react";
import type { Localized } from "../lib/localized";
import { useShellTitleHost, type ShellTitleApi } from "./page-header";

type CrumbApi = ShellTitleApi;

/** Provided by AppShell when `breadcrumbs` is on. Internal. */
export const ShellCrumbContext = React.createContext<CrumbApi | null>(null);

/** For AppShell: the last crumb a page published, and the API. */
export const useShellCrumbHost = useShellTitleHost;

/** A page's own last crumb (e.g. a record's title); `undefined` publishes nothing yet. */
export function useShellCrumb(label: Localized | undefined) {
  const host = React.useContext(ShellCrumbContext);
  const id = React.useId();
  React.useEffect(() => {
    if (!host || !label) return;
    host.publish(id, label);
    return () => host.unpublish(id);
  }, [host, id, typeof label === "string" ? label : label ? `${label.en}\u0000${label.ar}` : ""]); // eslint-disable-line react-hooks/exhaustive-deps
}
