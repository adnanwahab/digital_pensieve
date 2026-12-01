# Museum infrastructure upgrade

## Integrated slice

Deliver permanent filename-based museum links, an accessible automatically discovered gallery, and a scientifically attributed periodic table through the existing Bun/Fly entry points.

Acceptance criteria:
- Every standalone HTML/image exhibit returned by the recursive catalog has `/?painting=<encoded filename>` identity, including nested paths and special characters.
- Museum links open a viewer and position the 3D hall at the work. Unknown identifiers produce a useful message without loading arbitrary paths.
- Painting frames, the selected painting panel, and gallery cards expose Copy Link and Open Full Screen.
- Gallery search, inferred categories, counts, and thumbnails use the live catalog; no hand-maintained inventory.
- The periodic table includes 118 elements, Three.js exploration, searchable accessible cards, properties, illustrative shells, D3 comparisons, scientific attribution, and explicit unavailable values.

Prerequisites: Bun, Chromium/Playwright for browser checks; GitHub access for PR; successful production workflow for deployment verification.

Decisions and risks:
- Relative visualization file paths are permanent IDs. Preserve filenames when updating exhibits; renaming a file changes its link (maintainers should retain a redirect or compatibility file).
- Only standalone HTML and image formats are paintings. JS, JSON, GLB and other support files are excluded from the catalog.
- Gallery categories and titles are inferred from filenames; HTML thumbnails are labeled illustrations rather than claimed screenshots.
- Deep-link viewer is independent of the WebGL module, allowing exhibit access even if the hall cannot initialize. Existing individual visualizations may still depend on external services.
- Reuse the existing Fly deployment workflow; no new host or production database.

## Status and acceptance evidence

Implementation complete, merged and verified in production.

- `bun test`: 9 passing tests, 690 assertions; integration starts the real Bun server, checks all catalog painting URLs and creates/removes a nested special-character fixture to prove automatic discovery.
- JavaScript syntax checks and `git diff --check` pass. No pre-existing lint or type-check command exists.
- Headless Chromium via Playwright: encoded museum link opens selected iframe and selects the same work after the hall is ready. Local Three.js and CSS3D renderer initialize successfully.
- Gallery browser checks: catalog count, Giza search, clipboard URL round trip, no-results state and 390px viewport overflow pass.
- Periodic browser checks: all 118 cards, WebGL canvas, Oganesson search, unavailable values, illustrative shell populations, seven noble gases, D3 ionization-energy bars, keyboard bar selection, 390px viewport and deliberate no-WebGL fallback pass; no page errors.
- Reviewed desktop and mobile screenshots locally; generated evidence is not committed.
- Scientific review compared `public/periodic-table/SOURCES.md`, `elements.json`, `model.js`, `main.js` and `test/periodic.test.js`: all 118 positions and electron totals verified; nulls stay distinct from zero; source precision and predicted labels retained. This is an explorer of sourced observations, not an agent-based social model.
- Deployment workflow now verifies health and exact gallery, periodic HTML and dataset bytes against its checked-out commit.

Limitations: existing third-party artwork dependencies are unchanged. Filename-derived categories are heuristic; illustrated HTML thumbnails are not screenshots. Open Full Screen opens a full-window standalone tab rather than invoking browser fullscreen. Renamed files require compatibility handling by maintainers.

Final review found the existing external Constitution Neighborhood sidecar opted out of artwork identity. Resolved by adding `public/visualizations/constitution-neighborhood.html` as a stable local compatibility exhibit, discovered by the normal catalog and positioned at the same sidecar location. It now receives the same deep link and controls as every other painting; the external destination remains available through a direct fallback link.

PR: https://github.com/adnanwahab/digital_pensieve/pull/7. Final reviewed head `6dbbcce221cdfbfd4151cb3cdb3b7ae6fce6ca4a` passed CI and was squash-merged as `a10da3e4bf331cdf1eb37c2d445186041e9845a4`.


## Production acceptance (November 30, 2026, America/Chicago)

- [Deployment workflow](https://github.com/adnanwahab/digital_pensieve/actions/runs/46553675626) succeeded on the merged source. Its initial attempt exposed a missing repository Actions secret. Restored `FLY_API_TOKEN` using the existing authorized Fly account and a token scoped to the `digital-pensieve` app, with 8760-hour validity. Token content was passed directly to GitHub secret storage without disk or log exposure. Rotate before November 30, 2027 (America/Chicago).
- Production health and exact gallery HTML, periodic-table HTML and element-snapshot bytes passed workflow checks.
- Independent production byte comparisons passed for gallery HTML/modules, painting-link module, periodic and Constitution Neighborhood exhibit HTML, periodic modules and data.
- Live Chromium acceptance passed: gallery reports 69 visualizations; periodic search and Copy Link; linked museum viewer; all 118 element cards; Three.js canvas; Iron shell populations (2,8,14,2); D3 chart; selected painting and 3D hall position after closing the viewer.
- Browser failure-path checks passed locally: invalid identifiers do not open an iframe; clipboard denial yields a selectable museum URL; every catalog painting has frame controls.

Working URLs:
- https://digital-pensieve.fly.dev/gallery.html
- https://digital-pensieve.fly.dev/?painting=periodic-table-3d.html
- https://digital-pensieve.fly.dev/visualizations/periodic-table-3d.html

No implementation work remains. Maintenance: retain filename compatibility when renaming exhibits; refresh scientific snapshots deliberately using the documented source process; rotate the app-scoped deployment credential before expiry.
