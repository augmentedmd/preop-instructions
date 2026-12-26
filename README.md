# preop-instructions

A pre-op packet builder for clinic staff, part of
[AugmentedMD](https://augmentedmd.tools/) by Michael Gorin, M.D.

Staff choose the procedure and the details of the patient's case. The page
builds a printable packet of instructions that is handed to the patient. The
packet covers what to expect, a personal medicine plan (which medicines to
stop, when to take the last dose, and when to restart), eating and drinking before
anesthesia with clock times, bowel prep (only where it applies and is ordered),
what to bring, a day-of checklist, after-surgery basics, and when to call or go
to the ER.

This site is for staff only. Patients never use it; they get the printed packet.

> **These are general instructions.** Every packet says that the patient's own
> care team's instructions take precedence. Items that still need physician
> review are marked in the code with `TODO(physician-review)` (see below).

## Procedures included

Only procedures done with sedation or general anesthesia are included.
Procedures done under local anesthesia are left out on purpose.

| Category | Procedure | Id (`slug`) |
| --- | --- | --- |
| Bladder | Cystoscopy in the operating room | `cystoscopy-or` |
| Bladder | TURBT (bladder tumor removal) | `turbt` |
| Prostate | TURP or HoLEP | `turp-holep` |
| Prostate | Prostate biopsy (with sedation or anesthesia) | `prostate-biopsy` |
| Prostate | Robotic prostatectomy | `robotic-prostatectomy` |
| Kidney | Ureteroscopy with stent | `ureteroscopy` |
| Kidney | PCNL | `pcnl` |
| Kidney | Robotic or laparoscopic nephrectomy / partial nephrectomy | `nephrectomy` |

## Using the builder

1. Pick the procedure. If it can have a bowel prep, a checkbox appears to
   include or leave out those instructions.
2. Fill in the patient's name (optional), surgery date, arrival time, and where
   to go. With an arrival time, the packet prints clock times for when to stop
   eating and drinking. Without one, it prints blank lines to write them in.
3. Paste the patient's medication list, one medicine per line, brand or
   generic names (for example `Eliquis 5 mg twice a day`). Each line gets a
   suggested plan: **Stop**, **Skip surgery morning**, **Lower dose**,
   **Keep taking**, or **Ask**, with the last-dose date worked out from the
   surgery date and when to restart. Check the reduced kidney function box
   when it applies (it changes dabigatran timing).
4. Review every suggestion and edit anything that does not fit the patient.
   Staff notes (for example "If a heart stent was placed in the past 12
   months, do not stop without the cardiologist") show in the builder and are
   never printed. Then check **I checked this medicine plan**. Printing stays
   off until this box is checked, and it unchecks itself when the list,
   procedure, surgery date, kidney box, or GLP-1 setting changes.
5. Add any special instructions from the surgeon.
6. Check the clinic details, then press **Print packet**. Only the packet prints.
7. Press **Start next patient** to clear the patient fields and keep the clinic.

Medicine sections in the packet (blood thinners, GLP-1, diabetes, and so on)
turn on by themselves when a medicine of that kind is in the list. Staff can
also turn them on by hand.

The preview on the right shows exactly what will print. Anything left empty
prints as a blank line to fill in by hand.

## Privacy

- Everything runs in the browser. Nothing is sent to a server.
- Patient fields (name, date, arrival time, location, medication list and
  plan, special instructions) are never saved. They are gone when the page is closed or
  **Start next patient** is pressed.
- When **Remember clinic details** is checked, only the clinic fields (clinic
  name, surgeon, phone numbers, location, fasting hours, GLP-1 setting) are kept in this
  browser's `localStorage` under `preop-builder-clinic`. Uncheck it to remove
  them.
- The page title shows the procedure, never the patient's name, so it does not
  end up in browser history or print headers.

## Structure

Static HTML, CSS, and vanilla JavaScript. No build step and no dependencies. It
works from any static host (Cloudflare Pages/Workers, GitHub Pages, Netlify) and
also when opened directly from disk.

```
preop-instructions/
├── index.html               # The builder: form on the left, packet preview on the right
├── assets/
│   ├── augmentedmd-logo.svg
│   ├── css/styles.css       # AugmentedMD tokens, layout, and print styles
│   └── js/
│       ├── clinic-config.js # Clinic defaults that prefill the form
│       ├── procedures.js    # Packet content for each procedure
│       ├── medications.js   # Drug names and hold rules for the medicine plan
│       └── app.js           # Form handling and packet rendering
└── README.md
```

To preview locally:

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

The look follows the AugmentedMD style guide (`augmentedmd` repo,
`.cursor/skills/augmentedmd-style-guide`). The one addition is a dark red used
only for the "When to go to the ER" section.

## Editing procedures

All packet text is in `assets/js/procedures.js`. It is written to the patient,
since the patient reads the printed packet.

- **`shared`** holds sections every packet uses: what to expect, fasting rules,
  the medicine blocks (`bloodThinners`, `glp1`, `diabetes`, `supplements`,
  `painRelievers`, `everyday`), what to bring, the day-of checklist,
  after-anesthesia basics, and when to call or go to the ER. Change something
  here and it changes in every packet.
- **`procedures`** is a list with one object per procedure. Each one adds its own
  items to the shared lists. Fields:
  - `slug`: the procedure id.
  - `category`: `bladder`, `prostate`, or `kidney` (see `categories`). Sets the
    group in the procedure menu.
  - `name`, `aka`, `summary`: the packet title and opening lines.
  - `facts`: short lines under "What to expect" (where, anesthesia, how long,
    going home).
  - `before`, `day`: items under "What to expect".
  - `bleedingRisk`: `"low"` or `"high"`. Sets blood thinner timing in the
    medicine plan (for example, apixaban is held 1 day for low risk and 2 days
    for high risk, and aspirin is continued for low risk).
  - `bloodThinnersNote`: a procedure-specific line under Blood thinners.
  - `bowelPrep`: `null`, or `{ intro, steps }`. When set, the builder shows the
    bowel prep checkbox.
  - `bring`, `dayOf`, `after`, `callAfter`, `er`: extra items for this procedure.

**To add a procedure,** copy an existing object in `procedures`, give it a new
`slug`, and edit the text. It appears in the procedure menu automatically. Only
add procedures done with sedation or general anesthesia.

Writing rules:

- Plain text only. No HTML in strings; everything is inserted as text.
- Aim for a 6th to 8th grade reading level: short sentences and common words.
  Explain medical words the first time, like "catheter (a soft tube in your
  bladder to drain urine)".
- You can use these tokens in any string:
  `{clinicName}` `{clinicPhone}` `{afterHoursPhone}` `{surgeonName}`
  `{arrivalTime}` `{fever}` `{clearHours}` `{lightHours}` `{heavyHours}`, and
  `{blank}` for a fill-in line. If a value is not filled in, the packet prints a
  blank line or a plain fallback like "your surgeon's office".

## Medication rules

`assets/js/medications.js` holds the medicine knowledge. It has two parts:

- **`drugs`**: generic names, brand names, and common abbreviations, each
  mapped to a rule. Lines are matched on whole words, in any case. A name
  inside a longer matched name is ignored, so "oral semaglutide" uses the
  daily rule, not the weekly one. When a line names more than one drug (for
  example a combination pill), the rule listed first in `rules` wins.
- **`rules`**: what to do for each kind of medicine. `kind` is one of `stop`
  (with `days`), `skipMorning`, `dayBefore`, `reduce`, `take`, or `ask`.
  `days` can depend on the procedure's bleeding risk and on kidney function.
  `byRisk` and `byGlp1` change a rule for low or high bleeding risk and for
  the clinic's GLP-1 setting. `staff` notes show only in the builder.

`days` counts the days with no dose before surgery. For example, "stop 2 days
before" on a Thursday surgery means the last dose is on Monday.

Anything not in `drugs` shows as **Not recognized** with the action **Ask**,
so staff set the plan by hand. To add a medicine, add its names to an existing
entry in `drugs`, or add a new entry and rule.

The suggestions are a starting point for staff, not medical advice. A
physician must review every rule before the tool is used with patients.

### Physician review

Clinical specifics that need a physician to confirm are marked with
`TODO(physician-review)` comments. To list them:

```bash
grep -rn "TODO(physician-review)" assets/js
```

After review, set `lastReviewed` at the top of `procedures.js`. The date then
prints in the packet footer.

## Clinic settings

`assets/js/clinic-config.js` sets the defaults that prefill the clinic fields:
clinic name, phone, after-hours phone, surgeon, location, fasting hours, and the
fever threshold, and the GLP-1 policy (`glp1Policy`: `"continue"` per the 2024
multisociety guidance, or `"hold"` to skip the weekly dose in the 7 days before
surgery and the daily dose on the day of surgery). Leave a value as `""` to
start the field empty. Never put
patient information in this file.

Fasting defaults follow current ASA guidance for healthy adults: clear liquids
until 2 hours before, a light meal (or milk) until 6 hours before, and fried or
fatty food or meat until 8 hours before. Staff can make the clear-liquid and
light-meal times longer in the form. Values shorter than the minimums are
raised to the minimum. Clock times are counted back from the arrival time
(`countFrom: "arrival"`). Because arrival is earlier than anesthesia, this errs
toward a longer fast.

## Printing

**Print packet** prints only the packet, in black on white. It
includes the case details at the top, numbered sections, checkboxes
for the day-of checklist, the "My medicine plan" table, and blank lines for
anything not filled in. The emergency section is kept on one page.

## Accessibility

- Semantic headings and landmarks, a skip link, labeled form fields, and visible
  focus outlines.
- Colors meet WCAG AA contrast.
- Tap targets are at least 44 px.
- Works from 320 px wide. Respects reduced-motion settings.

## License

Free to use.
