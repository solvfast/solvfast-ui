/**
 * 0.12.0-record.3 (A) — the record's Tasks: its ToDos (Frappe's own ToDo, `reference_type` / `reference_name`), open and
 * closed, each with who it is for, its priority and date; Add (a ToDo for this record, with no one allocated — so it is a
 * task, NOT an assignment: Frappe counts only ToDos with an allocated user as the record's assignment, todo.py
 * update_in_reference) and Done / Reopen (the ToDo's status). The list is SayrRecordPage's Tasks card (the same markup,
 * `data-task`, `data-tasks-scroll`), now shared by both bindings.
 *
 * Rows: given (`tasks` — Sayr's `record_page` already carries them) or read here (`frappe.client.get_list` on ToDo).
 * Changes: only with `canWrite` (the record's `write`, known — fail closed); the server decides (ToDo rights). The
 * methods are Frappe's generic ones by default and replaceable (`methods`), for a site that wraps them.
 */
import * as React from "react";
import { Plus } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "../../lib/cn";
import { Badge } from "../../primitives/badge";
import { Button } from "../../primitives/button";
import { Checkbox } from "../../primitives/checkbox";
import { Input } from "../../primitives/input";
import { Skeleton } from "../../primitives/skeleton";
import { htmlToText } from "../../record/sanitize";
import { useLocale } from "../../theme/ThemeProvider";
import { useFrappeApi } from "../FrappeProvider";
import { safeErrorText } from "../feedback/FrappeErrorState";

const TASKS_BEFORE_SCROLL = 5;

export interface RecordTaskRow {
  name: string;
  allocated_to?: string | null;
  allocated_to_name?: string | null;
  status: string;
  priority?: string | null;
  date?: string | null;
  description?: string | null;
}

export interface RecordTaskMethods {
  /** Read the record's ToDos (default `frappe.client.get_list`, doctype ToDo). */
  list?: string;
  /** Create one (default `frappe.client.insert` with `{ doc }`). */
  add?: string;
  /** Change its status (default `frappe.client.set_value`). */
  setStatus?: string;
}

export interface FrappeRecordTasksProps {
  doctype: string;
  name: string;
  /** The rows when the page already has them (e.g. Sayr's `record_page`); omitted → read here. */
  tasks?: readonly RecordTaskRow[];
  /** Add / Done / Reopen offered (the record's `write`, known). Default false (fail closed). */
  canWrite?: boolean;
  /** After a change (e.g. re-read the page's data, the "Saved" toast). */
  onChanged?: (change: { kind: "add" | "status"; task: string; status?: string }) => void;
  methods?: RecordTaskMethods;
  emptyLabel?: string;
}

const tasksKey = (doctype: string, name: string) => ["sf-record-tasks", doctype, name] as const;

/** The record's ToDos, read with `frappe.client.get_list` (Frappe's ToDo). */
export function useRecordTasks(doctype: string, name: string, opts: { enabled?: boolean; method?: string } = {}) {
  const api = useFrappeApi();
  return useQuery({
    queryKey: tasksKey(doctype, name),
    enabled: opts.enabled !== false && !!name,
    queryFn: async () => (await api.call(opts.method ?? "frappe.client.get_list", {
      doctype: "ToDo",
      filters: JSON.stringify([["reference_type", "=", doctype], ["reference_name", "=", name], ["status", "!=", "Cancelled"]]),
      fields: JSON.stringify(["name", "allocated_to", "status", "priority", "date", "description"]),
      order_by: "creation asc", limit_page_length: 100,
    })).message as RecordTaskRow[],
  });
}

export function FrappeRecordTasks({ doctype, name, tasks: given, canWrite = false, onChanged, methods, emptyLabel }: FrappeRecordTasksProps) {
  const { t } = useLocale();
  const api = useFrappeApi();
  const qc = useQueryClient();
  const own = useRecordTasks(doctype, name, { enabled: !given, method: methods?.list });
  const rows = given ?? own.data;
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const changed = (c: Parameters<NonNullable<FrappeRecordTasksProps["onChanged"]>>[0]) => {
    void qc.invalidateQueries({ queryKey: tasksKey(doctype, name) });
    onChanged?.(c);
  };
  const add = async () => {
    const description = text.trim();
    if (!description) return;
    setBusy(true); setError(null);
    try {
      const r = await api.call(methods?.add ?? "frappe.client.insert", { doc: JSON.stringify({ doctype: "ToDo", description, reference_type: doctype, reference_name: name, status: "Open" }) });
      setText("");
      changed({ kind: "add", task: String((r.message as { name?: string } | undefined)?.name ?? "") });
    } catch (e) { setError(safeErrorText(e, t("feErrServer"), false)); } finally { setBusy(false); }
  };
  const setStatus = async (task: string, status: "Open" | "Closed") => {
    setBusy(true); setError(null);
    try {
      await api.call(methods?.setStatus ?? "frappe.client.set_value", { doctype: "ToDo", name: task, fieldname: "status", value: status });
      changed({ kind: "status", task, status });
    } catch (e) { setError(safeErrorText(e, t("feErrServer"), false)); } finally { setBusy(false); }
  };
  if (!rows) return own.isError ? <p role="alert" className="text-xs text-destructive">{safeErrorText(own.error, t("rpLoadFailed"), false)}</p> : <Skeleton className="h-12" />;
  return (
    <div className="space-y-2" data-record-tasks="">
      {!rows.length ? <p className="text-xs text-muted-foreground">{emptyLabel ?? t("rpNoTasks")}</p> : (
        <ul className={cn("space-y-2", rows.length > TASKS_BEFORE_SCROLL && "max-h-80 overflow-y-auto pe-1")} data-tasks-scroll={rows.length > TASKS_BEFORE_SCROLL || undefined}>
          {rows.map((task) => {
            const done = task.status !== "Open";
            return (
              <li key={task.name} className="flex items-start gap-2 rounded-lg border border-border/60 bg-background/40 p-2.5" data-task={task.name} data-task-status={task.status}>
                {canWrite ? (
                  <Checkbox className="mt-0.5" checked={done} disabled={busy} aria-label={done ? t("rpTaskReopen") : t("rpTaskDone")} data-task-toggle=""
                    onCheckedChange={(v) => void setStatus(task.name, v ? "Closed" : "Open")} />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className={cn("line-clamp-2 text-sm", done && canWrite && "text-muted-foreground line-through")}>{htmlToText(task.description || "") || task.name}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    {task.allocated_to_name || task.allocated_to ? <span className="truncate">{task.allocated_to_name || task.allocated_to}</span> : null}
                    <Badge variant={task.status === "Open" ? "info" : "success"} className="h-5 px-1.5 text-[10px]">
                      {task.status === "Open" ? t("rpTaskOpen") : t("rpTaskClosed")}
                    </Badge>
                    {task.priority ? <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{t(`recPriority${task.priority}` as Parameters<typeof t>[0]) || task.priority}</Badge> : null}
                    {task.date ? <span>{task.date}</span> : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {canWrite ? (
        <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); void add(); }} data-task-add="">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("rpTaskNew")} aria-label={t("rpTaskNew")} className="h-8 text-xs" disabled={busy} />
          <Button type="submit" size="sm" variant="outline" className="h-8 shrink-0 gap-1 px-2 text-xs" disabled={busy || !text.trim()}>
            <Plus className="size-3.5" aria-hidden />{t("rpTaskAdd")}
          </Button>
        </form>
      ) : null}
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
