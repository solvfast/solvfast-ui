/**
 * 0.12.0 final ("Showcase timeout"): one wait budget for asynchronous UI state in every test file.
 *
 * Root cause of the reported timeout (tests/views-showcase.test.tsx, same in tests/frappe-views-host.test.tsx and
 * tests/round2-list.test.tsx): a findBy* / waitFor without its own timeout uses Testing Library's DEFAULT of 1000 ms.
 * A simulated page renders its first rows only after getdoctype → render → reportview.get → render, which measured
 * 740–1000 ms for the FrappeViews demo in jsdom on this machine even with the file run alone (load ≈ 30; no latency is
 * simulated, no debounce is involved — it is CPU), so under the parallel full run it crossed 1 s and failed at random
 * (reproduced: full run 2 of 2 under load; 2 of 3 isolated runs at the base commit). 29 files already raised the
 * budget to 3–8 s by hand; this makes 5 s the default for every file (a file's own `configure` still wins). It only
 * waits longer for a state that does appear — no assertion changes, and a state that never appears still fails.
 */
import { configure } from "@testing-library/react";

configure({ asyncUtilTimeout: 5000 });
