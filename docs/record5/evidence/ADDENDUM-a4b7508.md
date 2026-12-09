# Addendum after the evidence pass (evidence was taken at fad97b2)

Changes after fad97b2 that close the evidence pass's findings:
- e23af72: one alert per Save / Submit / Cancel (tests/record5-submit.test.tsx R5.alerts).
- a4b7508 (record5-record c54fd89, e180ed1):
  - sidebar atom #6 (load failure with Retry): page state Retry for retryable failures + one rail Retry line
    (tests/record5-retry.test.tsx, 10 tests) → in-rail-verified;
  - the 36 in-rail-unverified atoms now have in-rail outcome tests: tests/record5-inrail-assign.test.tsx (#12–20),
    tests/record5-inrail-attach.test.tsx (#23–34), tests/record5-inrail-social.test.tsx (#35, 36, 38, 39, 41, 42, 44–48, 50–53);
  - CL-r3-16 / CL-r3-17 / CL-r3-32: tests/visual-r5-shell-list.test.tsx (Chromium); CL-r1-11: tests/family.test.tsx FAM.record.1–2;
  - FixtureTransport realtime / fileAt optional again (SimulatedFixtureTransport returned by createFixtureTransport);
  - check:icons 286 (baseline 316).
Sidebar parity after a4b7508: in-rail-verified 57, in-rail-unverified 0, outside-rail-by-design 11, MISSING 0.
Feature preservation: MISSING 0 (801 rows); the 5 affected-unverified CHANGELOG rows now have tests.
