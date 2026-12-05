# Bank, compact HUD, and mobile navigation

## Release gate

- `npm test`: **107/107 PASS**, including unified guidance and Admin progress.
- `npm run check`: **PASS**.
- `git diff --check`: **PASS**.
- Mobile/finance regression: **PASS**, full run from **2026-12-05 07:44:47 to 07:55:24 UTC**, **20 scenarios and 117 screenshots**, recorded in `report.json`. This is not a focused-subset result. The restart continuation reused this completed, source-matched run rather than repeating it.
- `release-verification.json`: **PASS**, pinned to committed/deployed runtime `c34a149`. Runtime/runner hashes match the completed suite; all 117 listed captures were produced during that run. Console, page, network, external-request, and browser-crash arrays are empty. Three real canvas body taps include the recovered 360×780 viewport. Pre-existing V2 design work, `qa/mobile/` changes, historical design-memory additions, failed captures, and new in-progress visual/camera work remain outside this evidence commit. The latter appeared after these passing checks and is not certified by this release.
- `deployment-verification.json`: **PASS** for runtime commit `c34a149` at the public Pages URL. All seven checked runtime files match that commit's SHA-256 bytes. At 390×844 the scene contains 915 distinct sampled colors, touch opens Admin/Bank, cancellation is atomic, one Rp50,000 savings transfer leaves turnover unchanged, and reload retains the balances. `pages-live-390-844.png` is separate from the 117 local regression captures.
- `legacy-comparison.json`: **PASS**, 168 combinations matched the shipped `9a430e9` engine before and after return, excluding only schema version and the new `finance` data. Vehicle/need/care/team/zone tuning is unchanged. The V5 fixture was also reproduced exactly using that shipped engine.

## Scope and interaction

Keep the local native HTML/Three.js game, Indonesian copy, approved V3 art, daylight palette, all eight models, and tap-only world interactions. No desktop conversion, WASD movement, investors, leasing, insurance, multiplayer, open world, or permanent vehicle loss.

The compact HUD exposes operating cash, day/time, pause, actionable next step, and actual queued/active counts. The lower hint and single marked world target follow that same step; automatic guidance skips unverified documents and orders that require risk confirmation. It hides during customer contract selection. Admin, Bank, Armada, Perjalanan, and Catatan share one contextual sheet; Admin shows the current daily turnover goal/closing bonus and the 3-trip expansion and 6-trip premium-fleet milestones. The selected bottom destination follows world picking, and tapping an open root again closes it. Fleet entries open the existing inspection/care controls rather than another simulation system.

Bank has Ringkasan, Simpanan, and Pinjaman sections. Cash records show all 40 retained transactions, exact amounts, transaction categories, and daily movement; journey results remain an independent 20-entry book.

## Economy contract

| Decision | Rule |
| --- | --- |
| Operating cash vs savings | Savings are protected from purchases and automatic care. No interest or fee. Deposit/withdraw Rp50,000, Rp100,000, or Rp250,000; withdrawal may take the entire balance. |
| Internal transfers | Conserve cash + savings. Never increase rental turnover, business expenses, lifetime revenue, or the daily target. |
| Operating reserve | Deposits and manual principal repayments must leave Rp100,000 cash. Existing manual-care rules are unchanged. |
| Emergency credit | Rp250,000, no interest, fee, or due date; remaining debt may not exceed Rp1,500,000. |
| Eligibility | Cash + savings must be below Rp100,000. Parking money in savings cannot manufacture eligibility. Disabled controls explain the applicable balance/reserve/debt rule. |
| Automatic installment | `min(remainingDebt, floor(actualReceipt / 10))` on each received DP and settlement. No payment is taken from an unpaid receivable. |
| Manual installment | Reduces remaining principal and cash once. Never rewrites installment snapshots for an already completed or active journey. |
| Confirmation | Every bank operation pauses in a native modal with exact before/after balances and terms. Cancel, Escape, reload, stale/duplicate confirmation, hidden tabs, and WebGL loss cannot replay a payment. |
| Daily cash movement | In = received rental money + bonus + new principal + savings withdrawn. Out = daily expenses (including principal repayments) + savings deposits. The difference is cash movement, not profit. |
| Day closing | Bonus is recorded on the closing day. Daily finance counters reset with the day, not the savings or outstanding debt. No bonus or target progress is created by transfer/credit loops. |

## Save contract

- Schema **6**, with the same `roda-rental-save-v3` key and previous-valid `-backup` behavior.
- New plain data: `finance.savings`, `finance.day.{bonus,loans,saved,withdrawn,repayments}`, and `finance.partialDay`.
- V1/V3/V4 migrations remain supported. V5 preserves every prior field, including cash, debt, fleet, paid care, locked outcomes, active DP/balance/installment data, and completed snapshots. Nothing is charged or paid retroactively.
- Old savings and finance counters start at zero. A bounded 40-entry log cannot prove the complete prior day, so migration marks it partial instead of inventing history.
- Legacy `dayRevenue` and `dayExpenses` survive. On that partial day the residual cost row says **Biaya lain & cicilan lama**, with an explanation that old installments have not been separated. **Cicilan sejak pembaruan** covers only new recorded repayments. Normal classification resumes on the next day.
- Primary, backup, and touch-confirmed file imports share validation/migration. Invalid/future saves never replace a valid running rental. Export/import/reload preserves the new balances and counters.

## Verification map

| Requirement | Evidence |
| --- | --- |
| Conservation and honest turnover | `tests/bank-finance.test.js`: cash + savings invariants, reserve boundaries, 100 transfers beyond the retained log, actual cash/ledger reconciliation, and no transfer/credit target farming. |
| Savings protection | Workers, vehicle purchases, and recruitment cannot silently spend savings; care begins only after cash is explicitly replenished. |
| Safe debt | Exact eligibility edges, hidden savings, debt cap, odd-rupiah rounding, partial remaining debt, manual/automatic repayment, no overpayment, and immutable trip installments. |
| Confirmation atomicity | Production `game.js` controller tests cover before/after amounts, paused time, cancellation, Escape, reload, duplicate acceptance, pause/reset/import replacement, blocked storage, hidden tabs, and WebGL recovery. |
| Migration accuracy | Frozen V3/V4/V5 fixtures, primary/backup/import/reload, preserved old raw backup, exact active fare/payment/history, zero invented flows, partial-day disclosure, and rollover. |
| Mobile shell | Browser checks at 320×690, 360×780, 390×740, 390×844, and 430×932: five touch destinations, selected state, root-tap closing, 44px targets, 12px text, no page/horizontal overflow, and no needs obscured by the shell. |
| Onboarding and Admin progress | Controller tests reject risky/unverified requests as automatic targets and prove the HUD, lower hint, and world marker share one safe step. Browser checks verify one marked target at all mobile sizes and inspect daily target/bonus plus 3/6-trip progress; Admin captures are isolated at 320×690 and 390×844. |
| Bank/fleet/cash panels | Empty and populated balances, touch deposit/withdraw/manual repayment, paused before/after confirmation, exact incoming/outgoing/change, persisted balances, and internally scrollable fields. |
| Edge layouts | Actual CDP safe-area override (24px top, 34px bottom), maximum imported money/day at 320px, debt-cap reason, and touch access to the oldest cash row and migrated partial-day explanation. |
| Live emergency flow | One loan, an actual rental return, 10% automatic repayment, refreshed cash/debt/HUD, WebGL loss during confirmation, and actual JSON download/import/reload. |
| Existing game regression | Contracts and risk confirmation at all five sizes; all eight models; body raycast; dispatch, return, inspection/care; purchase/staff; 20-result touch scrolling; persistence, blocked storage, hidden-tab pause, and repeated graphics recovery. |

## Evidence and limits

Run the complete suite with:

```sh
env RODA_CHROMIUM=/path/to/chromium npm run qa:mobile
```

The runner serves the repository subpath used by Pages and records timestamps, source SHA-256 hashes, assertions, canvas pixel measurements, errors, and screenshot names. It rejects a concurrent runner through a checkout-specific PID lock, and rejects evidence if runtime/runner sources change during execution. Static layout/scroll fixtures use a controlled browser clock; rental gameplay, migration, and recovery retain real time.

Live DOM actions use `locator.tap()` so Playwright waits for stable geometry, remeasures the touch position, and checks hit testing. Frozen-clock layout fixtures retain measured real touchscreen taps with explicit clock steps. The premium regression explicitly asserts that the remaining customer is selected after declining the first one. `touch-stability.json` records the five-attempt reproduction: four canvas misses before the helper fix, zero misses afterward. No gameplay assertion, timer, or production world position was weakened to pass the test.

The earlier 05:49 UTC run failed when that reindexed customer moved between measurement and touch; its report and capture are archived in `/tmp/opencode/roda-qa-failed-2026-12-05T054932/`. Earlier interrupted runs and the retained, unstaged `failure.png` are not release evidence.

The subsequent 06:05 UTC run passed 19 scenarios, including the premium flow and V3/V4/V5 migration, then stopped at its last recovery raycast: the resumed Admin sheet still covered the projected car point. That failed run is archived in `/tmp/opencode/roda-qa-failed-2026-12-05T060529/`. The recovery flow now dismisses the retained sheet through its ordinary close button. The focused reproduction also exposed the car need's 44px target over the projected center at the resized viewport. Body-raycast checks therefore choose an exposed point that geometrically intersects the visible vehicle and whose DOM hit target is the canvas, then send an actual touchscreen tap. `raycastChecks` records those points. No overlay, production state, or picking logic is bypassed or changed.

The final full run passed this exact recovery path while retaining both assertions, `view.kind === 'car'` and `view.id === 1`, alongside all pause, shadow, nonblank-pixel, hidden-tab, resize, and simulation-resume assertions. The production runtime was unchanged during these QA corrections.

This is headless Chromium with software WebGL, not physical-phone performance or Safari certification. No build step is required for the static native stack. The existing screenshot/touch harness is retained rather than introducing another visual-regression dependency; seeded engine tests exercise the rental loop, with no new whole-game bot or broad balance-certification claim.

The restart continuation read `taste-skill`/`tastemaker` and repeated only the mechanical scans affected by the onboarding changes. `ui-audits.json` records current source hashes: motion and component coherence PASS; anti-slop has zero HIGH findings and four MEDIUM matches for existing `unlock` code identifiers, not visible copy. The established V3 style is retained, not redesigned; no new palette or artwork is introduced. These checks do not constitute user approval of visual taste or a physical-device test. No style-lock or decision-log change was made in this verification continuation, and no personal profile was promoted.

Direct Chromium CONNECT authentication failed against this environment's egress proxy. For the deployment smoke check, Node fetched the live HTTPS bytes and fulfilled browser requests at their original public URLs/origin; no local runtime files were served. The failed transport-only attempt is archived at `/tmp/opencode/roda-native-browser-transport-failure.json`, not counted as game regression evidence. The local full regression continues to use its ordinary static server.

Only this task's runtime, tests, documentation, design-memory additions, and new `qa/finance/` evidence belong in its commit. Pre-existing V2 design work, `qa/mobile/` changes, and the earlier journey-book design-memory entry/bullet remain outside it.
