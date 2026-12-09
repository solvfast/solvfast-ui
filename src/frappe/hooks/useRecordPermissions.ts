import * as React from "react";
import type { DocInfo, FrappeDoc, MetaBundle } from "../contract";
import { useCan } from "./useCan";
import { failClosedPermissions, usePermissions, type PermissionsResult } from "./usePermissions";

/**
 * 0.12.0 final: the record's permission frame — ONE implementation of `usePermissions` → `useCan(doctype).known` →
 * `failClosedPermissions` (the record page, its rail sections, the sidebar adapter and the comment right all use it):
 * the server's rights for the document, and while the session's roles are unknown nothing beyond reading
 * (`requireKnownRoles`, default true; `false`: the server's answer alone).
 */
export function useRecordPermissions(doctype: string, bundle: MetaBundle | undefined, doc: FrappeDoc | undefined, docinfo: DocInfo | undefined, requireKnownRoles = true): PermissionsResult {
  const server = usePermissions(bundle, doc, docinfo);
  const rolesKnown = useCan(doctype).known;
  return React.useMemo(() => (requireKnownRoles && !rolesKnown ? failClosedPermissions(server) : server), [requireKnownRoles, rolesKnown, server]);
}
