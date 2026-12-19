# CI test baseline

Established on 2026-12-19 for the ThWork OS first-run fixes and the following
desktop E2E and mobile PWA work.

## Trusted revision

- Source: `509135c2019289be8c6013dd161b35112cab051c`
- CI: [Actions run 50478167203](https://github.com/skytitan888/ThWorkOS/actions/runs/50478167203)
- Overall conclusion: `success`
- Fourteen executed jobs passed; the regression-policy and targeted-eval jobs
  were skipped because their change conditions did not apply.

| Area | Result |
| --- | --- |
| Vitest | Linux shards 1/4 through 4/4 and macOS tests passed. |
| Static checks | Lint & Type Check and Documentation Version Policy passed. |
| Other tests | Skills Check & Node Tests, Registry publication recovery tests, and Tests (macOS) scope passed. |
| First-run desktop journey | First-run Electron E2E passed. |
| Builds | Build (windows-latest) and Build (macos-latest) passed. |
| Repository checks | Secret Scan passed. |

The first-run Electron E2E covers a fresh Chinese profile, the ThWork wordmark
on the empty home, switching to English, retaining that choice across restart,
and continuing without an AI provider. It does not visit every Settings or AI
provider page, and it is not an installed-package acceptance test for a
different computer.

## Local-run caveat

A separate local, full Vitest attempt was stopped after it produced no final
summary. It has no pass/fail conclusion and is not counted as either a pass or a
known-failure baseline. Earlier focused reruns of previously failing files and
local type/lint checks were useful during diagnosis, but the CI run above is the
release baseline because it completed on the exact revision.

## Use for later changes

Run the focused tests for changed behavior first, then obtain a successful CI
run on the exact commit before treating a release candidate as qualified. Do not
weaken assertions or skip platform coverage to make a change appear green.
Mobile PWA work starts only after this baseline and the generalized desktop
smoke CI are stable.
