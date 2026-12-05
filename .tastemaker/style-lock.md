# Style lock / RODA V3

Updated: 2026-12-05. Source: approved `design/DESIGN-3D-V3.md`, `design/design-sheet-v3.html`, `design/reference-user.jpg`, `design/v3-art/scene-fullscreen.png`, and the post-`9a430e9` bank/mobile-navigation brief.

## Design read

Portrait mobile game for players operating a rental lot directly, not an administration dashboard. Custom game-art lane using the existing local Three.js stack and native HTML controls.

- Mode: Experience / Operate. Variance 7, motion 4, density 4, art direction 7.
- Thesis: read people, needs, cars, and crew from the world before opening management tools.
- First viewport: blue-tiled open-roof office, queue, work bays, and parked cars fill the screen. The bank brief explicitly adds a compact cash/day/time/pause HUD, actionable next step, and five bottom destinations; it does not authorize a large dashboard or artwork replacement.
- System: articulated chibi people and eight sculpted, unbadged vehicle models. Short icon-and-text needs remain attached to active people.
- Risk: dense needs must stay legible at 320px without becoming detached from their owners. Mobile QA measures clipping, overlap, 12px type, and 44px touch targets.
- Marketing macrostructures, hero copy rotation, stock photography, scroll storytelling, and sidebar app shells are not applicable to this game canvas.

## Palette

- Background / blue tile: `#b9dfe5`.
- Context surface: `#fff9e9`; needs cream: `#fff3d5`.
- Primary: `#a84125`, reserved for actions, selection, and attention.
- Text: `#213e4a`; muted text: `#586e70`.
- Primary-button text: `#fffaf0`.
- Selected/matching warm surface: `#ffe1a1` family; ink stays dark.
- Coral furniture and sage vehicle paint are scene materials, not additional competing UI action colors.
- Dark mode: not provided. The approved artwork fixes a single daylight palette.

## Color contract

Measured with `tastemaker/scripts/check_contrast.py --matrix` on 2026-12-05.

- Ink on tile 7.96:1; ink on surface 10.78:1; ink on cream 10.27:1; ink on selected 8.93:1.
- Muted on surface 5.15:1; muted on cream 4.91:1.
- Button label on primary 5.85:1; primary on cream 5.52:1; primary on selected 4.80:1.
- Text-safe: text/on-primary, text/surface, text/cream, text/selected, text/bg, primary/on-primary, surface/primary, cream/primary, muted/on-primary, surface/muted, cream/muted, primary/selected.
- UI-safe only: bg/primary, muted/selected, bg/muted. Do not use muted text directly on the blue floor.
- Decorative only: text/muted, text/primary, bg/on-primary, bg/surface, bg/cream, on-primary/selected, surface/selected, cream/selected, primary/muted, bg/selected, cream/on-primary, surface/cream, surface/on-primary.
- Pale hairlines are decorative. Selection also uses text, a primary-colored edge, and a world ring; status never depends on a pale edge alone.

## Typography and shape

- UI: local `Avenir Next`, `Trebuchet MS`, Arial, sans-serif. No network fonts.
- Need labels: 12px minimum, 700 weight, up to two lines; compact outline icons accompany words.
- Context headings 17px, body/actions 12-13px, office balance 24px, bank balance 26px, HUD balance 18-19px. Contract terms and document labels are at least 12px. Tabular numerals for money and stat comparisons; large HUD balances are abbreviated, with exact amounts in Bank.
- Radius scale: 2px for meters, 5px for document slips, 9px for buttons/needs, 15px for contextual sheets/status, 18px for pause dialogs.
- Shadow scale: 2px or 4px hard-offset translucent blue-green. No neon or glow.
- Layer scale: world 0, needs normal overlay, HUD 4, context 5, bottom navigation 6, transient announcements 7, graphics error 10, native modal top layer.

## Density and interaction

- Game canvas fills the portrait viewport with no page scroll. Wide screens retain a centered portrait composition.
- Only one contextual sheet is open at a time, above the safe-area-aware bottom navigation. Ordinary sheets stay within 330px / 43dvh. Bank, fleet, journeys, and cash records scroll internally and are capped below the HUD. The tap-open contract may grow to 650px / 76dvh; its reviewed summary moves to the top and the HUD hides throughout customer selection so the parked fleet stays tappable.
- Tap customer, review fictional documents/terms/risk, then tap a suitable car. Risky terms require an explicit native-modal confirmation before dispatch. Tap a car or crew for inspection/care. Bottom destinations are Admin, Bank, Armada, Perjalanan, and Catatan; tapping the current root closes its sheet. World picking updates selection without stacking panels.
- Hit targets are at least 44px even when their visible label is smaller.
- Gaps use 4-12px in compact controls; contextual sheet padding 14px (11px at 320px), modal padding 22px.
- Indonesian interface and `Intl.NumberFormat('id-ID')` currency. Displayed figures derive from game state, not decorative statistics.
- Bank separates operating cash, protected savings, principal debt, active receivables, and daily cash movement. Every bank transaction pauses in a native before/after confirmation; cancellation changes no balance. Transfer and loan principal are not turnover. Migrated-day figures are explicitly partial, never reconstructed from a bounded log.

## Assets

- Visual anchors: existing V3 scene, user reference, and eight V3 three-quarter renders in `design/v3-art/`.
- Runtime models: `vehicles-3d.js`, `characters-3d.js`, and `designs/`. Not a flat image presented as a playable 3D scene.
- Shop uses original V3 renders without stretching or regeneration.
- Icons: Tabler outline, vendored from the official repository with MIT notice; one consistent stroke treatment.
- No stock photos or generated illustrations added. Existing approved game art and procedural 3D geometry are the relevant assets.

## Motion

- Motivated by departure, parking, boarding, walking, inspection, and work. No decorative page loops or scroll hijacking.
- CSS contextual entrance: 180ms, 9px rise, `cubic-bezier(.23,1,.32,1)`. Press feedback is immediate.
- Three.js handles world motion; no React render-state animation or extra GSAP/Motion dependency.
- Reduced motion removes idle gestures and spatial UI transitions and makes transfers near-instant while preserving the simulation.
- Hidden tabs, pause, and lost WebGL contexts stop simulation. Graphics recovery is an explicit error state, not a blank screen.
- The bank iteration's motion and component-coherence scans PASS on the active UI files. Anti-slop has zero HIGH findings; four MEDIUM `unlock` matches are existing code identifiers, not visible copy. Source hashes and commands are in `qa/finance/ui-audits.json`; browser evidence is recorded separately in `qa/finance/report.json`. Mechanical checks are not user approval of visual taste.

## Taste memory

- Decision log: `.tastemaker/decisions.log` (append-only).
- Approved direction: fullscreen V3 scene, character needs, and distinct unbadged models. The bank brief supersedes the earlier prohibition on a compact permanent HUD and bottom navigation, not the world-first art direction.
- Earlier dashboard entry remains historical and is superseded by the V3 direction.
- Implementation review remains pending; automated checks are not user approval.
- Profile promotion: none. These choices remain project-specific.

## Avoid

- No desktop/dashboard conversion, permanent rating panel, WASD controls, or expansion beyond the five requested bottom destinations.
- No generic interchangeable car boxes, fake stats, decorative status dots, emoji-as-icons, Inter default, purple/blue gradients, or glow.
- No replacement of approved artwork or rebrand. No cloud-save claims.
