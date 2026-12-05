# Buku Perjalanan: acceptance evidence

## Scope

Continue the fullscreen V3 game. Admin opens one contextual panel with active rentals and the latest 20 results. No permanent HUD, new economy system, dependency, or renderer/art revision is part of this change.

## Verification map

| Requirement | Evidence |
| --- | --- |
| Exact fare, DP, balance, recovery, and debt installments | `tests/journey-book.test.js`: 168 fare/DP/debt/outcome combinations, including zero DP, Rp1, odd fares, partial debt, and large values. |
| Keep only the last 20 actual completions | 25 dispatch/return/inspection/care cycles; results remain intact after the 40-row cash log loses their transactions. |
| Completion order and independent snapshots | Different return times, immutable model/plate/customer/payment values, repeated JSON reloads, and shared partial debt allocated per booking for overlapping normal/late rentals. |
| No V4 reset or retroactive payment | Frozen `save-v4.cjs` reproduced byte-for-data from the shipped `18c891c` engine, including already-paid DP and installment; pure migration, primary/backup, and imports. |
| Missing legacy evidence is explicit | Truncated V4 cash logs preserve only provable installments and mark totals incomplete. No fabricated history or repayment. |
| Exact day boundary | ETA, completion day, and settlement cash row agree before/at/after rollover; 70 fractional-tick/reload combinations supplement exact-boundary cases. |
| Import cancellation and invalid data are atomic | Production-controller tests and browser file chooser; invalid history/future schema never replace the running state. |
| Touch access at 320, 360, 390, 430 px | Browser empty/active/results panels, 12px minimum text, 44px minimum controls, horizontal bounds, and every history field brought fully into the panel by real touch gestures. |
| Live status | Countdown changes without reopening; late status updates; a completed rental disappears from the open active list. |
| Active/settled persistence | Actual JSON downloads, touch-confirmed file imports, reloads, and one DP/settlement/recovery with exact repayments across the day. |
| Existing game behavior | Full unit suite plus mobile regression flow, body raycast, inspection/care, purchases/staff, pause/background, blocked storage, and three WebGL recovery cycles. |

## Accounting and migration decisions

- Save version is 5; localStorage key stays `roda-rental-save-v3`.
- `tripHistory` contains at most 20 newest-first completion snapshots, separate from the 40-row cash ledger.
- Active installment totals contain only repayments from DP already received. Settlement repayments are added only on return.
- DP plus settlement equals the full fare. Recovery and loan repayments remain separate expenses, with no profit/net label.
- V1/V3 rentals preserve outstanding fare/time, with no retroactive DP. V4 also preserves the previously locked normal/late outcome and split payments.
- Old completed trips are not reconstructed. V4 DP repayments are recovered only from provable cash rows; missing evidence is displayed as incomplete.
- A return exactly at rollover belongs to 08.00 of the new day. Tick steps stop at return timers so a slightly earlier completion does not drift into the next day.

## Evidence limits

`report.json` records run timestamps, source SHA-256 hashes, assertions, errors, and screenshots. It must be generated from unchanged runtime/runner sources.

This is Chromium headless with software WebGL, not physical-phone performance or Safari/device certification. The existing browser harness is retained rather than adding a parallel visual-regression dependency. Engine simulations exercise the affected loop; no new full-game bot or balance claim is made.

The selective commit includes the journey screenshots and full JSON report. Refreshed non-journey regression screenshots remain local to avoid unrelated binary churn. Motion and component-coherence scans pass. The anti-slop scan has no HIGH finding; its MEDIUM `unlock` hits are existing CSS/action identifiers, not displayed marketing copy. The 320px long-identity/large-money and oldest-result captures were also inspected visually.

The continuation read the required `taste-skill` and `tastemaker` instructions and retained the existing V3 style. No redesign or new aesthetic approval is claimed. Screenshot captures and mechanical bounds/text checks are not a substitute for user approval. Unrelated V2 art work and existing `.tastemaker` edits remain outside the commit.

## QA isolation

- Empty-book checks use a fresh saved-game context, not the live contract scenario. Extra navigation and screenshots must not consume a customer's patience before testing risk confirmation.
- Wait for the open native risk dialog before measuring it or tapping its cancellation action. A closed dialog must never count as a successful confirmation-layout check.
- When a native modal is open, action helpers search only inside that modal. A background button may still be DOM-visible but is not touchable through the backdrop. This was reproduced during import cancellation: the shared `pause` action selected the office's `Jeda & simpan` instead of the modal's `Batal`.
- Run only one mobile QA process against this checkout at a time. A surviving prior-session runner was found and stopped before final verification; concurrent runs contend for software WebGL and overwrite the same evidence paths.
- The runner now acquires a checkout-specific PID lock in `/tmp/opencode` before launching a browser. A duplicate invocation was verified to fail without overwriting the report. Normal exit removes the lock; after an interrupted run, verify the recorded PID has stopped before removing a stale lock.
- Static layout and scrolling fixtures use Playwright's paused browser clock, with small explicit frame/input advances. Live rental, migration, persistence, pause, and recovery scenarios retain real time. The reproduced failure showed a 16-second active fixture reaching its return during screenshot latency (elapsed 47.13 instead of 28; two results instead of one). Layout screenshots must not race real rental completion. No production timer or game-state mutation is used to freeze these checks.
- The rate/risk/model/care/progression constants were compared with `18c891c`. A separate 168-case comparison matched the shipped engine's pre/post-return state after removing only the new journey-book fields and schema version. The frozen V4 fixture also matched a real dispatch from that shipped engine exactly.
