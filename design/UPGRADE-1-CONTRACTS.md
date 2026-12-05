# Upgrade 1: Order mahal, berani ambil?

Baseline: live commit `89abdbb`. This is a gameplay extension of the approved V3 world, not a redesign of its artwork.

## Interaction contract

1. Tap a customer or their need bubble. Read the fictional KTP/contract numbers, non-dialable `08xx` phone, destination, route, return schedule, contact status, total fare, DP and remaining balance.
2. Review the contract. Mismatching KTP remains blocked. The reviewed slip moves above the lot; **Lihat kontrak** reopens the full terms. There is no permanent HUD or new navigation.
3. Tap a suitable car in the world. Suitability checks remain unchanged.
4. For any risky terms, confirm or cancel in a native modal. Time pauses while deciding. Cancel is not acceptance; declining an order never changes cash, rating or the RNG outcome.
5. Dispatch receives the DP once. Return receives only the remaining balance, subtracts any bounded recovery cost and requires the existing free inspection.

## Terms and bounds

- Premium terms are sampled independently of persona, wardrobe and name. Spawned premium fare multiplier: 1.65. DP: approximately 25%, rounded down to Rp5,000. Ordinary orders can also have risky terms.
- Signals: out-of-town route, tight return schedule, unconfirmed return contact. They are facts printed on the contract, not inferred personality traits.
- No signal: normal return, no recovery fee. One signal: 30% late, 8 extra active seconds, fee at most Rp50,000. Two or more: 50% late, 12 extra active seconds, fee at most Rp75,000.
- Recovery is additionally limited to 20% of the fare rounded down to Rp5,000. At least half the fare remains unpaid at dispatch, so even the existing 10% emergency-loan repayment cannot prevent a return's fee from being settled.
- Only `normal` and `late` outcomes exist. Every vehicle returns. No permanent loss, GPS, guarantee deposit, investor, leasing or insurance mechanics are introduced.

## Save and transaction invariants

- Schema 4 retains the existing `roda-rental-save-v3` storage key and backup behavior.
- Acceptance snapshots identity/contract, confirmed risk, DP received, balance due, accepted day, outcome, exact delay, exact recovery cost and all three wear amounts. Review, cancellation and failed vehicle selections draw no outcome RNG.
- Both outcome and wear are resolved before mutating the car/payment state. Return never draws RNG. Reload restores the same trip and payment split.
- Accepted requests leave the queue synchronously. A repeated confirmation/dispatch cannot find them. Settlement clears the rental and changes the car to idle in the same simulation step, so subsequent ticks cannot pay it again.
- DP and balance each increment cash/revenue only when received; existing loan repayments and recovery are separately logged expenses. A day rollover keeps the active rental and does not rebook the DP.
- V3 primary, backup and imported saves retain balances, progress, documents, requests, care and exact remaining rental time. Previously active rentals get a deterministic normal return with zero retroactive DP and their full outstanding fare. V1 migration remains available.

## Verification

- `npm test`: domain, geometry and recovery tests, including controlled RNG, double payments, active and settled reloads, declined orders, day rollover, V3/V1 migration, custom legacy timers, invalid imports and seeded mixed-risk play over multiple days. The complete production controller is also exercised against storage/DOM/WebGL boundaries for cancellation, duplicate confirmations, graphics loss during risk confirmation and blocked storage.
- `npm run qa:mobile`: touch-driven scenarios under the repository subpath, five viewport sizes, exact contract-text/money checks, 12px text, 44px targets, unobstructed matching cars, risky confirmation/cancellation, saved active late trips, settlement, legacy primary/backup migration, blocked storage, pause and three WebGL recovery cycles.
- Evidence: `qa/mobile/report.json` and screenshots in `qa/mobile/`. Software-WebGL QA is not a physical-phone FPS claim or user design approval.
