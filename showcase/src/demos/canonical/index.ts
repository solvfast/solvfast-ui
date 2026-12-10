/**
 * The canonical-page kit: the shared controls of the three recommended pages (List View `#ref-list`, Form View
 * `#ref-form`, Record Page `#ref-record`) and the dashboard. Showcase-only (not part of the package).
 *
 * Typical page:
 *   const [profile, setProfile, p] = useCanonicalProfile();
 *   const [state, setState] = React.useState<DataState>("normal");
 *   const site = React.useMemo(() => siteForDataState((o) => createReferenceSite({ permissions: p.permissions, srMeta: PLAYGROUND_SR, ...o }), state, { doctypes: [SR] }), [profile, state]);
 *   (own handlers? merge them: `handlers: { ...myHandlers, ...o.handlers }` — the failing reads of the Error state win)
 *   <CanonicalControls pageId="ref-list" profile={profile} onProfileChange={setProfile} dataState={state} onDataStateChange={setState}>
 *     {page-specific toggles}
 *   </CanonicalControls>
 *   <PermissionScope profile={profile}>{the demo over `site`}</PermissionScope>
 *   <Recipe importLine=… provider=… minimal=… complete=… />
 *   <AdvancedExamples items={[{ id: "frappe-list-view", title: …, what: … }]} />
 *
 * See README.md in this folder for the DOM contracts.
 */
export { ProfileSwitch, PermissionScope } from "./ProfileSwitch";
export { CanonicalControls, useCanonicalProfile, PROFILE_ORDER, PROFILES, type CanonicalControlsProps, type ProfileId, type PlaygroundProfile } from "./CanonicalControls";
export {
  DATA_STATES, DATA_STATE_LABEL, DOC_METHODS, LIST_METHODS, LOADING_LATENCY, dataStateOptions, emptyDocTypes, siteForDataState, simulateFetch,
  type DataState, type DataStateConfig, type StoreSite,
} from "./dataState";
export { AdvancedExamples, type AdvancedExample } from "./AdvancedExamples";
export { CodeBlock, Recipe, type RecipeProps } from "./Recipe";
export { Scenarios, SCENARIO_STORAGE_PREFIX, type Scenario } from "./Scenarios";
