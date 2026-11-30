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
import { availableViews, type CalendarFieldMap } from "./availableViews";
import { getKanbanBoards } from "./kanban";
import { FrappeReportView, type FrappeReportViewProps } from "./FrappeReportView";
import { FrappeImageView, type FrappeImageViewProps } from "./FrappeImageView";
import { FrappeKanbanView, type FrappeKanbanViewProps } from "./FrappeKanbanView";
import { FrappeCalendarView, type FrappeCalendarViewProps } from "./FrappeCalendarView";
import { useAdapterOrBrowser, useNavigationLocation } from "../../navigation/NavigationProvider";
import { listStateToSearch, parseUrlListState } from "../../navigation/urlListState";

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
   *  `list.bulk` / `report.bulk` / `image.bulk` override per view. */
  bulk?: FrappeBulkOptions;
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

function Inner({ doctype, client, view: controlled, defaultView = "list", onViewChange, showUnavailable, calendar, bulk, list, report, image, kanban, calendarView, urlState, views: allow }: FrappeViewsProps) {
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
  const remember = (s: ListQueryState) => { carried.current = s; };
  const change = (v: ListViewType) => {
    setOwn(v); onViewChange?.(v);
    if (urlState && nav && controlled === undefined) {
      const l = nav.getLocation();
      // a new view is a new list: push; the page restarts at 1
      nav.navigate(`${l.pathname}${listStateToSearch({ view: v, page: 0 }, l.search, null)}${l.hash}`);
    }
  };
  const switcher = <ViewSwitcher views={views} value={current} onChange={change} showUnavailable={showUnavailable} />;
  const shared = { initialQuery: carried.current?.query, onQueryStateChange: remember };
  const sort = carried.current?.sort;
  const listUrl = urlState ? { urlState: true } : {};
  switch (current) {
    case "report":
      return <FrappeReportView key="report" doctype={doctype} client={client} defaultSort={sort} bulk={bulk} {...shared} {...report} toolbarActions={<>{switcher}{report?.toolbarActions}</>} />;
    case "image":
      return <FrappeImageView key="image" doctype={doctype} client={client} defaultSort={sort} bulk={bulk} {...shared} {...image} toolbarLeading={<>{switcher}{image?.toolbarLeading}</>} />;
    case "kanban":
      return <FrappeKanbanView key="kanban" doctype={doctype} client={client} defaultSort={sort} {...shared} {...kanban} toolbarLeading={<>{switcher}{kanban?.toolbarLeading}</>} />;
    case "calendar":
      return <FrappeCalendarView key="calendar" doctype={doctype} client={client} fieldMap={calendar || undefined} {...shared} {...calendarView} toolbarLeading={<>{switcher}{calendarView?.toolbarLeading}</>} />;
    default:
      return <FrappeListView<Row> key="list" doctype={doctype} client={client} initialQuery={carried.current?.query} defaultSort={sort} bulk={bulk} {...listUrl} {...list} onQueryStateChange={(st) => { remember(st); list?.onQueryStateChange?.(st); }} toolbarLeading={<>{switcher}{list?.toolbarLeading}</>} />;
  }
}
