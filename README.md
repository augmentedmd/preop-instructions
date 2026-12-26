# preop-instructions

Patient-facing pre-operative instructions for common urology procedures, part of
[AugmentedMD](https://augmentedmd.tools/) by Michael Gorin, M.D.

Patients pick their procedure and get one clear, printable page that covers what
to expect, medicines (blood thinners, GLP-1 medicines, diabetes medicines,
supplements), eating and drinking before anesthesia, bowel prep (only where it
applies), what to bring, a day-of checklist, after-surgery basics, and when to
call or go to the ER. Clinics can send a personalized link that fills in their
name, phone numbers, surgeon, arrival time, and fasting times.

> **These are general instructions.** Each page says that the patient's own care
> team's instructions take precedence. Items that still need physician review are
> marked in the code with `TODO(physician-review)` (see below).

## Procedures included

| Category | Procedure | URL id (`?p=`) |
| --- | --- | --- |
| Bladder | Cystoscopy in the office | `cystoscopy-office` |
| Bladder | Cystoscopy in the operating room | `cystoscopy-or` |
| Bladder | TURBT (bladder tumor removal) | `turbt` |
| Prostate | TURP or HoLEP | `turp-holep` |
| Prostate | Prostate biopsy | `prostate-biopsy` |
| Prostate | Robotic prostatectomy | `robotic-prostatectomy` |
| Kidney | Ureteroscopy with stent | `ureteroscopy` |
| Kidney | PCNL | `pcnl` |
| Kidney | Robotic or laparoscopic nephrectomy / partial nephrectomy | `nephrectomy` |

## Structure

Static HTML, CSS, and vanilla JavaScript. No build step and no dependencies. It
works from any static host (Cloudflare Pages/Workers, GitHub Pages, Netlify) and
also when opened directly from disk.

```
preop-instructions/
├── index.html               # Landing page: patient picks a procedure
├── procedure.html           # Instructions page, rendered from data (?p=<id>)
├── clinic-link.html         # "For clinics": builds a personalized patient link
├── assets/
│   ├── augmentedmd-logo.svg
│   ├── css/styles.css       # AugmentedMD tokens + layout + print styles
│   └── js/
│       ├── clinic-config.js # Clinic defaults (name, phone, fasting hours, ...)
│       ├── procedures.js    # ALL procedure content lives here
│       └── app.js           # Rendering, URL prefill, link builder
└── README.md
```

To preview locally:

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

The look follows the AugmentedMD style guide (`augmentedmd` repo,
`.cursor/skills/augmentedmd-style-guide`). The one addition is a dark red used
only for the "When to go to the ER" box.

## Editing procedures

All patient-facing content is in `assets/js/procedures.js`.

- **`shared`** holds sections every procedure uses: fasting rules, medicine
  guidance, what to bring, the day-of checklist, after-anesthesia basics, and
  when to call or go to the ER. Change something here and it changes on every page.
- **`procedures`** is a list with one object per procedure. Each one adds its own
  items to the shared lists. Key fields:
  - `slug`: the id used in the URL (`procedure.html?p=<slug>`).
  - `category`: `bladder`, `prostate`, or `kidney` (see `categories`).
  - `type`: `"anesthesia"` uses the anesthesia lists (fasting, ride home, GLP-1
    and diabetes guidance). `"office"` uses the shorter office lists.
  - `facts`: the four "at a glance" boxes (where, anesthesia, how long, going home).
  - `before`, `day`: items under "What to expect".
  - `fasting`: `"standard"`, `"none"`, or `"biopsy"` (depends on sedation).
  - `meds.show`: which shared medicine blocks to show. `meds.bloodThinnersNote`
    adds a procedure-specific line under Blood thinners.
  - `bowelPrep`: `null`, or `{ intro, steps }` to add a Bowel prep section.
  - `bring`, `dayOf`, `after`, `callAfter`, `er`: extra items for this procedure.

**To add a procedure,** copy an existing object in `procedures`, give it a new
`slug`, and edit the text. It appears on the landing page automatically.

Writing rules:

- Plain text only. No HTML in strings; everything is inserted as text.
- Aim for a 6th to 8th grade reading level: short sentences and common words.
  Explain medical words the first time, like "catheter (a soft tube in your
  bladder to drain urine)".
- You can use these tokens in any string:
  `{clinicName}` `{clinicPhone}` `{afterHoursPhone}` `{surgeonName}`
  `{arrivalTime}` `{fever}` `{clearHours}` `{lightHours}` `{heavyHours}`, and
  `{blank}` for a fill-in line on the printed page. If a clinic value is not set,
  a friendly fallback is shown, like "your surgeon's office".

### Physician review

Clinical specifics that need a physician to confirm are marked with
`TODO(physician-review)` comments. To list them:

```bash
grep -rn "TODO(physician-review)" assets/js
```

After review, set `lastReviewed` at the top of `procedures.js`. The date then
shows in the page footer.

## Clinic settings

`assets/js/clinic-config.js` sets the defaults for one clinic: name, phone,
after-hours phone, surgeon, location, date, arrival time, fasting hours, and the
fever threshold. Leave a value as `""` to show a fallback on screen and a blank
line on the printed page.

Fasting defaults follow current ASA guidance for healthy adults: clear liquids
until 2 hours before, a light meal (or milk) until 6 hours before, and fried or
fatty food or meat until 8 hours before. A clinic can make these longer. Values
shorter than these minimums are ignored.

## Personalized links (URL prefill)

Any clinic setting can be filled in for one patient through the link. Values in
the link override `clinic-config.js`. The **For clinics** page
(`clinic-link.html`) builds these links and a ready-to-send text message.

| Parameter | Meaning | Example |
| --- | --- | --- |
| `p` | Procedure id (see table above). Leave out to open the procedure list. | `ureteroscopy` |
| `clinic` | Clinic name | `Downtown Urology` |
| `phone` | Office phone (becomes a tap-to-call link) | `(555) 123-4567` |
| `afterhours` | After-hours phone (defaults to `phone`) | `(555) 765-4321` |
| `surgeon` | Surgeon's name | `Dr. Jane Smith` |
| `date` | Surgery date (free text) | `Tuesday, March 3` |
| `arrive` | Arrival time. If it can be read as a time, the page shows clock times to stop eating and drinking. | `6:30 AM` |
| `location` | Where to go | `Main Hospital, 2nd floor` |
| `clear` | Hours before arrival to stop clear liquids (minimum 2) | `3` |
| `food` | Hours before arrival to stop a light meal (minimum 6) | `8` |

Example:

```
procedure.html?p=ureteroscopy&clinic=Downtown%20Urology&phone=(555)%20123-4567&surgeon=Dr.%20Jane%20Smith&date=Tuesday%2C%20March%203&arrive=6%3A30%20AM
```

Notes:

- **Do not put patient names, dates of birth, record numbers, or other
  identifiers in links.** Links can end up in browser history, message previews,
  and server logs. Only clinic and appointment-logistics fields are supported.
- The clinic fields carry over as the patient moves between pages.
- Values are trimmed to 120 characters and always shown as plain text.
- Clock times are counted back from the arrival time (`countFrom: "arrival"` in
  `clinic-config.js`). Because arrival is earlier than anesthesia, this errs
  toward a longer fast.

## Printing

Each procedure page has a **Print these instructions** button. The print layout
hides navigation, uses black text on white, keeps the clinic details at the top,
leaves blank lines for any details not filled in, includes a "My medicine plan"
table to fill in, and keeps the emergency box on one page.

## Accessibility

- Semantic headings and landmarks, a skip link, and visible focus outlines.
- Colors meet WCAG AA contrast.
- Tap targets are at least 44 px. Checklists use real checkboxes.
- Mobile-first layout that works from 320 px wide. Respects reduced-motion settings.

## License

Free to use.
