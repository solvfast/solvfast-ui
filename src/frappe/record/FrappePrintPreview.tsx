/**
 * FrappePrintPreview — the server's print HTML of one document (`frappe.www.printview.get_html_and_style`, see
 * formPrint.ts) in the Core sandboxed `PrintPreviewFrame`. Re-requested when the document, format or letterhead
 * changes, or on `refreshKey`. A refusal (no read, draft / cancelled not allowed by Print Settings, missing format) is
 * shown as `FrappeErrorState` with Retry.
 *
 * 0.12.0-record.5 (dedup #10): the ONE print preview — also the list's print dialog's. Additive modes: `doctype` + `name`
 * without `doc` asks for the STORED document by name; `api` makes it work without FrappeProvider / a QueryClient (a
 * plain request per change, as the list's dialog did); `title` names the frame; `retry={false}` hides Retry.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { PrintPreviewFrame } from "../../record/PrintPreviewFrame";
import { fmt } from "../../record/format";
import { useLocale } from "../../theme/ThemeProvider";
import { frappeKeys, type FrappeDoc } from "../contract";
import type { FrappeClient } from "../client";
import { useFrappeApi } from "../FrappeProvider";
import { FrappeErrorState } from "../feedback/FrappeErrorState";
import { PRINT_PREVIEW_METHOD, parsePrintPreview, printPreviewArgs, printPreviewArgsByName, type FormPrintChoice } from "./formPrint";

export interface FrappePrintPreviewProps extends FormPrintChoice {
  /** The document as held (sent whole: unsaved changes print as shown). */
  doc?: FrappeDoc;
  /** 0.12.0-record.5: without `doc`, the stored document `doctype` / `name` (the server loads it). */
  doctype?: string;
  name?: string;
  /** 0.12.0-record.5: the client to ask (no FrappeProvider / QueryClient needed). Default: the provider's. */
  api?: Pick<FrappeClient, "call">;
  /** 0.12.0-record.5: the frame's accessible title. Default "Print preview of <DocType> <name>". */
  title?: string;
  /** 0.12.0-record.5: false → no Retry button on a refusal. Default true. */
  retry?: boolean;
  /** Direction of the printed document. */
  dir?: "ltr" | "rtl";
  height?: string;
  className?: string;
}

type Shown = { loading: boolean; html?: string | null; style?: string; error?: unknown; refetch: () => void };

export function FrappePrintPreview(props: FrappePrintPreviewProps) {
  return props.api ? <WithApi {...props} api={props.api} /> : <WithProvider {...props} />;
}

const argsOf = (p: FrappePrintPreviewProps) => (p.doc ? printPreviewArgs(p.doc, { format: p.format, letterhead: p.letterhead })
  : printPreviewArgsByName(p.doctype ?? "", p.name ?? "", { format: p.format, letterhead: p.letterhead }));

function WithProvider(p: FrappePrintPreviewProps) {
  const api = useFrappeApi();
  const doctype = p.doc?.doctype ?? p.doctype ?? "";
  const name = p.doc?.name ?? p.name ?? "";
  const q = useQuery({
    queryKey: [...frappeKeys.all, "print-preview", doctype, name, String(p.doc?.modified ?? ""), p.format, p.letterhead, p.doc ? JSON.stringify(p.doc) : ""],
    queryFn: async () => parsePrintPreview(await api.call(PRINT_PREVIEW_METHOD, argsOf(p))),
    retry: false,
    staleTime: 0,
  });
  return <View p={p} shown={{ loading: q.isLoading, html: q.data?.html, style: q.data?.style, error: q.error, refetch: () => void q.refetch() }} />;
}

function WithApi(p: FrappePrintPreviewProps & { api: Pick<FrappeClient, "call"> }) {
  const [shown, setShown] = React.useState<Omit<Shown, "refetch">>({ loading: true, html: null, style: "" });
  const [tick, setTick] = React.useState(0);
  const key = JSON.stringify(argsOf(p));
  React.useEffect(() => {
    let live = true;
    setShown((x) => ({ ...x, loading: true, error: undefined }));
    Promise.resolve().then(() => p.api.call(PRINT_PREVIEW_METHOD, argsOf(p)))
      .then((res) => { if (live) setShown({ loading: false, ...parsePrintPreview((res ?? {}) as { message?: unknown }) }); })
      .catch((e: unknown) => { if (live) setShown({ loading: false, html: null, style: "", error: e }); });
    return () => { live = false; };
  }, [key, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return <View p={p} shown={{ ...shown, refetch: () => setTick((n) => n + 1) }} />;
}

function View({ p, shown }: { p: FrappePrintPreviewProps; shown: Shown }) {
  const { t } = useLocale();
  const doctype = p.doc?.doctype ?? p.doctype ?? "";
  const name = p.doc?.name ?? p.name ?? "";
  return (
    <PrintPreviewFrame
      title={p.title ?? fmt(t("r35PreviewFrame"), `${doctype} ${name}`)}
      html={shown.html ?? undefined} style={shown.style} loading={shown.loading}
      error={shown.error ? <FrappeErrorState error={shown.error} compact /> : undefined}
      onRetry={p.retry === false ? undefined : shown.refetch} dir={p.dir} height={p.height} className={p.className}
    />
  );
}
