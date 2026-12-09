/**
 * FrappeViews — one DocType in the view the user picks: the `ViewSwitcher` (only views this package implements AND the
 * DocType allows, `availableViews`) and the matching view — FrappeListView, FrappeReportView, FrappeImageView,
 * FrappeKanbanView or FrappeCalendarView. The filters and sort of the view being left are carried into the next one
 * (`initialQuery` / `defaultSort`), as Desk keeps the filter area when switching (list_view_select.js:40-49).
 *
 * Carried from every view: Report, Image, Kanban, Calendar and (P35 integration) the List view, through
 * `FrappeListView`'s `onQueryStateChange`.
 *
 * P36b bulk — `bulk`: Desk's Actions on the checked rows in the views that have them in Desk: List, Report (ReportView
 * extends ListView, report_view.js:9) and, P36c, Image (ImageView extends ListView, image_view.js:6, with a checkbox per
 * card, :113). Kanban has no row checkboxes in Desk (kanban_board.js); Calendar gets nothing here (see
 * docs/components/views.md).
 */
import * as React from "react";
import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { ViewSwitcher } from "../../list/views/ViewSwitcher";
import type { ListViewType, ViewOption } from "../../list/views/types";
import type { ListQueryState } from "../../list/useListState";
import { FrappeListView, type FrappeListViewProps } from "../FrappeListView";
import { FrappeProvider, useFrappeClient } from "../FrappeProvider";
import type { FrappeBulkOptions } from "../list/FrappeBulkActions";
import type { FrappeClient } from "../client";
import type { DocTypeMeta } from "../contract";
import { useFrappeMeta } from "../useFrappeList";
import type { SelectColoursOption } from "../list/cells";
import { usePermissions } from "../hooks/usePermissions";
import { FrappeListNotPermitted, isSelectOnly } from "../list/notPermitted";
import { availableViews, type CalendarFieldMap } from "./availableViews";
import { getKanbanBoards } from "./kanban";
import { FrappeReportView, type FrappeReportViewProps } from "./FrappeReportView";
import { FrappeImageView, type FrappeImageViewProps } from "./FrappeImageView";
import { FrappeKanbanView, type FrappeKanbanViewProps } from "./FrappeKanbanView";
import { FrappeCalendarView, type FrappeCalendarViewProps } from "./FrappeCalendarView";
import { useAdapterOrBrowser, useNavigationLocation } from "../../navigation/NavigationProvider";
import { listStateToSearch, parseUrlListState } from "../../navigation/urlListState";
import { useFrappeUrlListState } from "../list/urlListState";

type Row = Record<string, unknown>;

/** The views a DocType offers here: its meta + its Kanban Boards (`get_kanban_boards`), through `availableViews`. */
export function useFrappeAvailableViews(doctype: string, opts: { client?: FrappeClient; calendar?: CalendarFieldMap | false } = {}): { views: ViewOption[]; loading: boolean } {
  const fallback = useFrappeClient();
  const client = opts.client ?? fallback;
  const m = useFrappeMeta(doctype, { client });
  const boards = useQuery({ queryKey: ["sf-frappe", "kanban-boards", doctype], queryFn: () => getKanbanBoards(client, doctype).catch(() => []), staleTime: 60_000 });
  const views = React.useMemo(() => (m.doc ? availableViews(m.doc as unknown as DocTypeMeta, { kanbanBoards: boards.data, calendar: opts.calendar }) : [{ view: "list" as const, available: true }]), [m.doc, boards.data, opts.calendar]);
  return { views, loading: m.loading || boards.isPending };
}

export interface FrappeViewsProps {
  doctype: string;
  client?: FrappeClient;
  /** Controlled view. */
  view?: ListViewType;
  /** Uncontrolled first view. Default "list". */
  defaultView?: ListViewType;
  onViewChange?: (view: ListViewType) => void;
  /** List the views that are not available, disabled, with their reason. */
  showUnavailable?: boolean;
  /** Calendar field map (Desk's `<doctype>_calendar.js`); default: guessed from the meta; `false`: no calendar. */
  calendar?: CalendarFieldMap | false;
  /** P36b — Desk's Actions (incl. Submit / Cancel) on the checked rows of the List, Report and (P36c) Image views;
   *  `list.bulk` / `report.bulk` / `image.bulk` override per view. **0.12.0-record.3: on by default in every one of
   *  them** (before, only the List view had them unless `bulk` was given); `false` turns them off in all three. */
  bulk?: FrappeBulkOptions | false;
  /** 0.12.0-record.4: Select / `status` / `priority` values in Desk's coloured pill in the List, Report and Kanban views
   *  (default true); `false` restores the neutral badge everywhere. `list` / `report` / `kanban` props override. */
  selectColours?: SelectColoursOption;
  /** Extra props per view. */
  list?: Partial<FrappeListViewProps<Row>>;
  report?: Partial<FrappeReportViewProps>;
  image?: Partial<FrappeImageViewProps>;
  kanban?: Partial<FrappeKanbanViewProps>;
  calendarView?: Partial<FrappeCalendarViewProps>;
  /**
   * 0.11.0-rc.4 (R3): the view in the URL (`_view=report`, …) and the List view's whole state (`FrappeListView urlState`).
   * Switching views PUSHES a history entry (a new list: Back returns to the previous view); refinements replace. A
   * controlled `view` wins. Default off.
   */
  urlState?: boolean;
  /** 0.11.0-rc.4 (COMPAT request): the views this app offers (e.g. no Kanban). Absent: every view the DocType supports.
   *  "list" is always available as the fallback. */
  views?: readonly ListViewType[];
}

export function FrappeViews(props: FrappeViewsProps) {
  const hasQueryClient = React.useContext(QueryClientContext);
  return hasQueryClient ? <Inner {...props} /> : <FrappeProvider client={props.client}><Inner {...props} /></FrappeProvider>;
}

function Inner({ doctype, client, view: controlled, defaultView = "list", onViewChange, showUnavailable, calendar, bulk, list, report, image, kanban, calendarView, urlState, views: allow, selectColours }: FrappeViewsProps) {
  const { views: all } = useFrappeAvailableViews(doctype, { client, calendar });
  const allowKey = allow?.join(",");
  const views = React.useMemo(() => (allow ? all.filter((v) => v.view === "list" || allow.includes(v.view)) : all), [all, allowKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [own, setOwn] = React.useState<ListViewType>(defaultView);
  const loc = useNavigationLocation();
  const nav = useAdapterOrBrowser().adapter;
  const urlView = urlState ? (parseUrlListState(loc.search, null, undefined, { views: views.map((v) => v.view) }).view as ListViewType | null) : null;
  const wanted = controlled ?? urlView ?? own;
  // never render a view that is not available (e.g. a stored choice the DocType no longer allows)
  const current: ListViewType = views.find((v) => v.view === wanted)?.available ? wanted : "list";
  const carried = React.useRef<ListQueryState | null>(null);
  // rc.4 (COMPAT, real bundles): with `urlState` EVERY view starts from the URL's list state (filters, `_q`, `_sort`,
  // `_page` where a view pages) and writes it back (replace) — before, only the List view read it, so after List → Report
  // `_q` stayed in the URL while the Report's search box was empty and its rows unfiltered. The List view keeps its own
  // reader / writer (FrappeListView urlState).
  const metaQ = useFrappeMeta(doctype, { client });
  const perms = usePermissions(metaQ.bundle);
  const urlApi = useFrappeUrlListState(urlState ? metaQ.meta : undefined, { enabled: !!urlState });
  const fromUrl = urlState ? urlApi.state : undefined;
  const remember = (s: ListQueryState) => {
    carried.current = s;
    if (urlState && current !== "list" && metaQ.meta) {
      const pages = current === "report" || current === "image";
      urlApi.write({ query: s.query, search: s.search, sort: current === "calendar" ? undefined : (s.sort.key ? s.sort : null), page: pages ? s.page : 0 });
    }
  };
  const change = (v: ListViewType) => {
    setOwn(v); onViewChange?.(v);
    if (urlState && nav && controlled === undefined) {
      const l = nav.getLocation();
      // a new view is a new list: push; the page restarts at 1
      nav.navigate(`${l.pathname}${listStateToSearch({ view: v, page: 0 }, l.search, null)}${l.hash}`);
    }
  };
  const switcher = <ViewSwitcher views={views} value={current} onChange={change} showUnavailable={showUnavailable} />;
  // the state a view starts with: the URL's (urlState), else what the previous view had (filters, search, sort)
  const start = fromUrl
    ? { query: fromUrl.query.conditions.length ? fromUrl.query : undefined, search: fromUrl.search || undefined, sort: fromUrl.sort ?? undefined, page: fromUrl.page || undefined }
    : { query: carried.current?.query, search: carried.current?.search || undefined, sort: carried.current?.sort, page: undefined };
  const shared = { initialQuery: start.query, initialSearch: start.search, onQueryStateChange: remember };
  const colours = selectColours === undefined ? {} : { selectColours };
  const sort = start.sort;
  // with urlState a view (re)starts once the meta is known (to read the URL's filters) and after Back / Forward
  const vkey = urlState ? `${metaQ.meta ? "m" : "-"}${urlApi.generation}` : "";
  const listUrl = urlState ? { urlState: true } : {};
  // record.3: Desk's Actions on by default in the Report and Image views too (as in the List view)
  const viewBulk = bulk === false ? undefined : bulk ?? {};
  // record.5: known rights with select but not read — every view would get names only (Frappe); one "Not permitted" state
  if (isSelectOnly(perms)) return <FrappeListNotPermitted doctypeLabel={metaQ.translate(doctype, null)} />;
  switch (current) {
    case "report":
      return <FrappeReportView key={`report${vkey}`} doctype={doctype} client={client} defaultSort={sort} bulk={viewBulk} {...shared} {...colours} initialPage={start.page} {...report} toolbarActions={<>{switcher}{report?.toolbarActions}</>} />;
    case "image":
      return <FrappeImageView key={`image${vkey}`} doctype={doctype} client={client} defaultSort={sort} bulk={viewBulk} {...shared} initialPage={start.page} {...image} toolbarLeading={<>{switcher}{image?.toolbarLeading}</>} />;
    case "kanban":
      return <FrappeKanbanView key={`kanban${vkey}`} doctype={doctype} client={client} defaultSort={sort} {...shared} {...colours} {...kanban} toolbarLeading={<>{switcher}{kanban?.toolbarLeading}</>} />;
    case "calendar":
      return <FrappeCalendarView key={`calendar${vkey}`} doctype={doctype} client={client} fieldMap={calendar || undefined} {...shared} {...calendarView} toolbarLeading={<>{switcher}{calendarView?.toolbarLeading}</>} />;
    default:
      return <FrappeListView<Row> key="list" doctype={doctype} client={client} initialQuery={urlState ? undefined : start.query} initialSearch={urlState ? undefined : start.search} defaultSort={sort} bulk={bulk} {...colours} {...listUrl} {...list} onQueryStateChange={(st) => { remember(st); list?.onQueryStateChange?.(st); }} toolbarLeading={<>{switcher}{list?.toolbarLeading}</>} />;
  }
}
