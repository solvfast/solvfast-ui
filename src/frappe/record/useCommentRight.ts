import type { DocInfo, FrappeDoc, MetaBundle } from "../contract";
import { useRecordPermissions } from "../hooks/useRecordPermissions";
import { permitted } from "../services/permissions";

/**
 * 0.12.0-record.5 (SECURITY): the ONE comment-permission rule, for FrappeTimeline and FrappeComments. Commenting needs
 * `read` on the document (add_comment checks read), and rights count as known only once the session's roles are —
 * unknown rights grant nothing (fail closed). `perms` is the same fail-closed result for the caller's other checks.
 */
export function useCommentRight(meta: MetaBundle | undefined, doc: FrappeDoc, info: DocInfo | undefined) {
  const perms = useRecordPermissions(doc.doctype, meta, doc, info);
  return { perms, canComment: permitted(perms, "read") };
}
