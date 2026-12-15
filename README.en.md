# Rui · English management workbench

This offline demo lets a clinic team try booking, registration, scheduling and reporting in a browser. All sample records are fictional. Use fictional details only. The demo does not provide clinical advice or apply real staff permissions.

The English workbench keeps the original 56 menu entries and 78 tabs and adds five pages under **Home → Clinic operations**. The separate Chinese patient demo and institutional service are still available. Their data, login sessions and training approvals stay separate.

## Open the English demo

From the repository root, use Node.js 24 to run

```sh
node english/build.mjs
```

Open `delivery/english/rui-workbench.html` in a browser. The build uses the files in this repository. It needs no packages, server, account, credentials or external connection. The output stays local. A copy of the HTML does not carry the records someone has entered.

## Try a visit from start to finish

1. In **Clients & teams**, register a fictional client, choose a referral source and assign a therapist. Only fictional phone numbers beginning with `000` and containing 11 digits are accepted. Height in centimetres and weight in kilograms produce a BMI preview. Select a therapist to preview their group. Return to all teams to reassign a client.
2. In **Rooms & capacity**, choose available therapists and enter the room and machine counts. To reserve one of two rooms for walk-ins, set the total to two and reserve one for a peak period. Leave the date blank for a daily period. The end time is exclusive. A walk-in still needs available staff and equipment.
3. In **Booking desk**, select the client and one or more services on the same date. Give each service a different 30-minute start time. Changing a time replaces that selection. Confirm each request, cancel it or record an arrival. Pending requests do not reserve staff, rooms or machines. Capacity is checked again at confirmation. A booking does not transfer the client's case.
4. Record a walk-in for an elapsed half-hour slot today. Visit **Reports** and filter by the client's source. Open the daily workload and new outpatient assessment views to enter totals. Export the selected report as CSV.
5. In **Education**, preview an article, hide an expert profile and reload. Visibility is saved only in this browser. The expert profiles are fictional and require institutional verification before any real use.

## What the figures mean

- The demo uses Beijing time (UTC+8). Each service uses one room and one therapist. Electrical stimulation, magnetic stimulation and both rectus abdominis services also use one machine. These are provisional scheduling assumptions.
- Service flow groups bookings by scheduled date and includes cancelled and future bookings for the selected month. Walk-ins appear separately. Transitions count consecutive attended services for one client within the filtered period.
- Workload uses arrival dates. For each therapist, date and service, the higher of recorded arrivals and the entered total counts. Do not enter just the difference. The daily average uses distinct working therapists. The monthly average uses staff days. Filtering by source excludes manual totals without a source.
- Monthly assessment categories are returning, new, postnatal care and health check. Unclassified assessments remain visible. Outpatient treatment rate uses treated new clients divided by new assessments, only for dates where both values were reported. Zero and missing entries have different meanings.
- This month is compared with the same elapsed portion of the previous month, bounded by month length. Past months use full calendar months. A dash indicates that the rate cannot be computed. Outpatient comparisons require complete daily values for both periods.

## Data boundaries

The workbench saves records under `rui-english-demo-v1` in browser storage. It checks for stale writes before saving. Storage may be unavailable in private windows or when opening files directly. Use a fresh browser profile for a clean demo. Clearing site data can erase local work.

Clinic operations uses a single simulated clinic. New clinic entries also appear in the existing **Appointments** and **Clients** lists. Original example rows and imports for other modules are kept separate from clinical reports. Use the booking desk and team directory for new operational records. The branch picker in the original workbench does not create separate clinic databases.

Therapist filters preview assignments. Actual role checks, professional review and patient safety controls belong to the separate [institutional service](ops/README.md). The English file does not connect to it. The patient interface, source recordings and videos retain their original language.

## Videos and tests

The compact build includes an English catalogue for four videos. You can select an authorised local MP4 when previewing a video. For a local copy with the original clips embedded, supply the four authorised files named in `src/videos.json` under `media/` and run `node english/build.mjs --with-media`. The resulting `delivery/english/rui-workbench-media.html` contains the media and must stay out of Git.

Run the English tests from a clean checkout with

```sh
node --test test/english*.test.mjs
```

With Python Playwright and Chrome available, run `python3 test/english-browser.py` after building. Add `--with-media` only after generating both variants. The browser tests use disposable profiles with fictional records. The broader Chinese demo and release tests require the existing local media assets.

## Source map

- `english/build.mjs`, `english/bundle.mjs` and `english/terms.tsv` translate the original admin snapshot in `upstream/admin/`.
- `english/connect.mjs` installs clinic navigation and checks integration points at build time. `english/clinic.js` holds shared local state and views for linked records.
- `english/visits.js`, `english/directory.js`, `english/metrics-view.js` and `english/education.js` implement the operations pages. The English version includes local copies of the reviewed registration rules and report calculations. Building it does not change or require the institutional app.

See the [Chinese project guide](README.md) for the original editions.
