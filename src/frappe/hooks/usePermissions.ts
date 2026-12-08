/**
 * usePermissions(bundle, doc, docinfo) — Desk's `frm.perm` and field display status (docs 10 §C6, 11 §2.5).
 * Roles and user come from FrappeProvider `session`; without roles nothing is granted beyond what the server said about
 * a saved doc (rule 9, `buildDocPermissions`) and `known` is false so the UI can say "permissions unknown".
 */
import * as React from "react";
import type { DocInfo, DocPermissions, FieldDisplayStatus, FrappeDoc, FrappeDocField, MetaBundle, PermType, WorkflowInfo } from "../contract";
import { workflowFromMeta } from "../client";
import { useFrappeSettings } from "../FrappeProvider";
import { buildDocPermissions, controlDisplayStatus, fieldDisplayStatus, isAdministrator, isWorkflowReadOnly, permissionsKnown, readOnlyPermissions } from "../services/permissions";

export interface PermissionsResult {
  /** Rights per permlevel, as Desk's `frm.perm` (shrunk to read / cancel / share / print / email when the workflow
   *  state does not allow the user to edit). */
  levels: DocPermissions;
  can(ptype: PermType, permlevel?: number): boolean;
  /**
   * `frappe.perm.get_field_display_status` — exactly the ladder of docs 11 §2.5 (perm.js:191-267), with `levels`.
   * `doc`: the document the field belongs to (a child row for a table field's columns); `parent`: the form's doc when
   * `doc` is a row (used for the row's docstatus when the row has none). `df.hidden_due_to_dependency` is read from
   * the df: whoever evaluates `depends_on` (the form) sets it.
   */
  fieldStatus(df: FrappeDocField, doc: FrappeDoc, parent?: FrappeDoc): FieldDisplayStatus;
  /** `fieldStatus` + the form control's rules (BaseControl.get_status): a Write cell of a Read table becomes Read, a
   *  Read field with a blank value is hidden (None) except HTML / Image / Button / Geolocation. */
  displayStatus(df: FrappeDocField, doc: FrappeDoc, parent?: FrappeDoc, opts?: { gridCell?: boolean; onlyInput?: boolean }): FieldDisplayStatus;
  /** The DocType's active workflow (from the bundle's `__workflow_docs`), or null. */
  workflow: WorkflowInfo | null;
  /** True when the workflow state makes the doc read-only for this user (needs `session.roles`; without them a saved
   *  doc in a workflow is read-only — rule 9). */
  workflowReadOnly: boolean;
  /** False when the rights are the rule-9 denial for MISSING information (no `session.roles`, not Administrator, and no
   *  server-evaluated `docinfo.permissions` for a saved doc; or a saved doc in a workflow without roles, whose read-only
   *  state comes from the state's `allow_edit` roles that cannot be checked) — show "permissions unknown", not "forbidden". */
  known: boolean;
  /** 0.11.0 (owner task §5.5): fail closed — `known && can(ptype, permlevel)`. Use it to decide whether a MUTATION
   *  control is drawn: unknown / loading rights never show one. (`can` alone answers the rights as computed.)
   *  Always set by `usePermissions`; optional only so hand-built results keep compiling — `perms.permitted?.(p)` is
   *  then falsy (fail closed), and `permitted(perms, p)` (services) works on either. */
  permitted?(ptype: PermType, permlevel?: number): boolean;
}

/**
 * 0.12.0-record.4: the same rights with every right but `read` taken away and `known: false` — what a record page uses
 * while the session's roles are not known (`useCan(doctype).known` false), even when getdoc sent `docinfo.permissions`:
 * the fields still read (read is kept, level by level), nothing is offered that changes the record (`can` answers
 * false for write / create / submit / cancel / share …, `permitted` answers false for everything). The server stays the
 * authority; this only decides what the page OFFERS.
 */
export function failClosedPermissions(p: PermissionsResult): PermissionsResult {
  const levels: DocPermissions = p.levels.map((rights) => (rights?.read ? { read: true } : {}));
  const fieldStatus = (df: FrappeDocField, d: FrappeDoc, parent?: FrappeDoc) =>
    fieldDisplayStatus(df, parent && d !== parent && d.docstatus === undefined ? { ...d, docstatus: parent.docstatus } : d, levels);
  return {
    ...p,
    levels,
    can: (ptype, permlevel = 0) => !!levels[permlevel]?.[ptype],
    permitted: () => false,
    known: false,
    fieldStatus,
    displayStatus: (df, d, parent, opts = {}) => {
      const st = fieldStatus(df, d, parent);
      return controlDisplayStatus(st === "Write" ? "Read" : st, df, d[df.fieldname], opts);
    },
  };
}

export function usePermissions(bundle?: MetaBundle, doc?: FrappeDoc, docinfo?: DocInfo): PermissionsResult {
  const { session } = useFrappeSettings();
  return React.useMemo(() => {
    const workflow = workflowFromMeta(bundle?.meta);
    const base = buildDocPermissions({ meta: bundle?.meta, children: bundle?.children, doc, docinfo, session });
    const workflowReadOnly = isWorkflowReadOnly(workflow, doc, session?.roles, session?.user);
    // a saved workflow doc without roles is read-only for LACK of information (model/workflow.js:53-70 needs
    // frappe.user_roles) — unknown, not forbidden (P2-3; the Administrator's roles are every Role, permissions.py:506-507)
    const workflowUnknown = !!workflow && !!doc && !doc.__islocal && !session?.roles && !isAdministrator(session);
    // 0.11.0 (owner task §5.5): while the DocType's meta is not loaded (or failed) nothing is known — not even with
    // roles (the DocPerm rows are in the meta); before, `known` was true with roles and an empty `levels`.
    const metaMissing = !bundle?.meta && !isAdministrator(session);
    const known = permissionsKnown({ doc, docinfo, session }) && !workflowUnknown && !metaMissing;
    const levels = workflowReadOnly ? readOnlyPermissions(base) : base;
    const withRowDocstatus = (row: FrappeDoc, parent?: FrappeDoc): FrappeDoc =>
      parent && row !== parent && row.docstatus === undefined ? { ...row, docstatus: parent.docstatus } : row;
    const fieldStatus = (df: FrappeDocField, d: FrappeDoc, parent?: FrappeDoc) => fieldDisplayStatus(df, withRowDocstatus(d, parent), levels);
    const displayStatus: PermissionsResult["displayStatus"] = (df, d, parent, opts = {}) => {
      let gridStatus: FieldDisplayStatus | undefined;
      if (parent && d !== parent && typeof d.parentfield === "string") {
        const table = bundle?.meta.fields.find((f) => f.fieldname === d.parentfield);
        if (table) gridStatus = fieldDisplayStatus(table, parent, levels);
      }
      return controlDisplayStatus(fieldStatus(df, d, parent), df, d[df.fieldname], { gridStatus, ...opts });
    };
    const can = (ptype: PermType, permlevel = 0) => !!levels[permlevel]?.[ptype];
    return {
      levels,
      can,
      permitted: (ptype, permlevel = 0) => known && can(ptype, permlevel),
      fieldStatus,
      displayStatus,
      workflow,
      workflowReadOnly,
      known,
    };
  }, [bundle, doc, docinfo, session]);
}
