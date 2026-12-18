# v0.16 — Getting started

v0.16.0 adds the **Cockpit**, a view first in the extension's side bar: six warning lamps that stay dark while all is well, two lines of readouts (Python, xarray, engines), the common commands as icon buttons, and the Python runs in progress with Stop. The status bar item now opens it. Design and decisions: [COCKPIT.md](../design/COCKPIT.md). This page is the entry point: what to read, what to review closely, what to test.

It is built on `eschalk/v0.15.0` (remote Zarr stores), not released yet when this branch started.

---

## Where to start

| Time you have | Do this                                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **15 min**    | Read the TL;DR and **Upgrade notes** of the [release notes](../RELEASE_NOTES_0.16.0.md), and [§ What could break users](#what-could-break-users). Run the [automated checks](#automated-checks). |
| **45 min**    | Add the [manual test plan](./MANUAL_TEST_PLAN_0.16.0.md) (about 30 min) and a review of [the high-risk code](#review).                                                                           |
| **More**      | The [design](../design/COCKPIT.md): commands and state inventoried, the layout tried in slides, the protocol, the phases.                                                                        |

---

## Map of the v0.16 documents

| Document                                                   | What it is                                                                                                                                                       |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [RELEASE_NOTES_0.16.0.md](../RELEASE_NOTES_0.16.0.md)      | For users: what changes, why, upgrade notes, limitations                                                                                                         |
| [PR_SUMMARY_0.16.0.md](./PR_SUMMARY_0.16.0.md)             | For reviewers: each change and its files, how it was tested, the commits                                                                                         |
| [MANUAL_TEST_PLAN_0.16.0.md](./MANUAL_TEST_PLAN_0.16.0.md) | M1-M11: first show, buttons, each kind of lit lamp, Running, diagnostics, narrow or short side bar, back to the uv environment, Install on a uv-installed Python |
| [Cockpit (user guide)](../user/cockpit.md)                 | How to use the cockpit                                                                                                                                           |

---

## What could break users

- **The status bar click** no longer runs the healthcheck: users who relied on it find **Run Healthcheck** on the **Health** button, in the cockpit's `...` menu and in the command palette.
- **A new view on top of the side bar** pushes **Remote Data (Zarr)** and **Scientific Data Structure** down. Users can fold, move or hide it.
- **The package check** also reads the versions from the package metadata (`importlib.metadata`, nothing more is imported): a package without metadata of its name shows no version, never an error.

---

## Review

The places most worth a slow read:

1. [`src/cockpit/CockpitView.ts`](../../src/cockpit/CockpitView.ts) `handleMessage`: what the page may make the host do (commands of `CONTROLS` only, lamp actions from the host's state, Stop limited to listed runs, Install behind a modal confirmation).
2. [`src/cockpit/state.ts`](../../src/cockpit/state.ts) `redact` and `diagnosticsText`: what leaves the machine in a bug report.
3. [`src/panel/webview/cockpit.ts`](../../src/panel/webview/cockpit.ts): host text drawn with `textContent` only; `innerHTML` takes the static icons of `ICONS`.

---

## Automated checks

See [PR_SUMMARY_0.16.0.md § Testing](./PR_SUMMARY_0.16.0.md#testing). `./paranoia.sh --full` runs them all, with the step `cockpit` (the view in a real VS Code).
