# Configuration

```tsx
// Page header: one line on phones
<PageHeader title="Contacts" back={{ fallbackHref: "/app/home" }}
  primaryAction={{ label: "New", icon: Plus, onSelect: create }}
  secondaryActions={[{ label: "Export", onSelect: exportAll }, { label: "Delete", destructive: true, separatorBefore: true, onSelect: remove }]} />

// App shell: Back on phones (navigation contract), page actions in the bar
<AppShell … back={{ fallbackHref: "/app/home" }} primaryAction={…} overflowActions={[…]} />

// Dialogs
<DialogContent phone="fullscreen">…</DialogContent>   // or "dialog" to keep the centred dialog
<SheetContent side="right" phoneSide="bottom">…</SheetContent>

// Record page: the Details sheet is the default in every binding ("sheet"); "stack" keeps the rail under the page
<RecordPage aside={<RecordRail … />} phoneAside="sheet" asideLabel="Details" … />
<FrappeRecordPage doctype="Ticket" name={name} phoneAside="sheet" … />      // SayrRecordPage takes the same prop
// The Desk-style form alone: opt in to the sheet (default "stack")
<FrappeForm doctype="Ticket" name={name} aside={<FrappeFormSidebar … />} phoneAside="sheet" />

// Own layouts
const phone = useIsPhone();             const bp = useBreakpoint();
<HeaderOverflowMenu actions={…} />      <BackButton onClick={…} />      const back = useHeaderBack({ back: { fallbackHref } });
```

`HeaderAction`: `{ id?, label, onSelect, icon?, disabled?, destructive?, separatorBefore? }` — the host decides what an
action does (routing, permissions); the header only lays them out.
