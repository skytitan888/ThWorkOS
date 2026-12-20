# CI test baseline

Established 2026-12-19 for the ThWork OS first-run fixes; refreshed 2026-12-20 for
the first-run provider-localization release candidate and the following desktop E2E
and mobile PWA work.

## Trusted revision

- Source: `ad28192b3f52dc0ae3f8e465f3edf02bd7bc9540`
- Version: `0.5.65-thwork.8`
- CI: [Actions run 50617079259](https://github.com/skytitan888/ThWorkOS/actions/runs/50617079259)
- Overall conclusion: `success`

The run covers the full Vitest shards, static checks, the First-run Electron E2E,
and the Windows/macOS builds on the exact release commit. Prior trusted revision
`509135c20` (run 50478167203) is retained as history.

| Area | Result |
| --- | --- |
| Vitest | Linux shards 1/4 through 4/4 and macOS tests passed. |
| Static checks | Lint & Type Check and Documentation Version Policy passed. |
| Other tests | Skills Check & Node Tests, Registry publication recovery tests, and Tests (macOS) scope passed. |
| First-run desktop journey | First-run Electron E2E passed. |
| Builds | Build (windows-latest) and Build (macos-latest) passed. |
| Repository checks | Secret Scan passed. |

The first-run Electron E2E covers a fresh Chinese profile, the ThWork wordmark on
the empty home, the visible language toggle, switching to English and retaining it
across a restart, switching back to Chinese, and continuing without an AI provider.
It does not visit every Settings or AI provider page, and it is not an
installed-package acceptance test on a different computer.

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
