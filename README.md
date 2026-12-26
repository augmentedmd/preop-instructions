# preop-instructions

A pre-op packet builder for clinic staff, part of
[AugmentedMD](https://augmentedmd.tools/) by Michael Gorin, M.D.

Staff choose the procedure and the details of the patient's case, and paste the
patient's medication list. The page builds a printable packet of instructions
that is handed to the patient. The packet covers what to expect, a dated
medicine plan (what to stop or change, and when), eating and drinking before
anesthesia with clock times, bowel prep (only where it applies and is ordered),
the clearances and tests staff select, new prescriptions for after surgery,
pelvic floor (Kegel) exercises and catheter or stent removal when selected,
what to bring, a day-of checklist, and when to call before surgery.

The packet has no post-operative instructions and no emergency room section.
It tells the patient that detailed instructions will be given at discharge.
For robotic prostatectomy it says the post-operative instructions are in a
separate document attached to the packet, and the builder reminds staff to
print and attach it.

This site is for staff only. Patients never use it; they get the printed packet.

> **These are general instructions.** Every packet says that the patient's own
> care team's instructions take precedence. The medication rules library is a
> **draft that requires clinical validation** (its `status` field says so, and
> the builder shows it). Items that still need physician review are marked in
> the code with `TODO(physician-review)` (see below).

## Procedures included

> **Pending:** this list is a placeholder. It will be replaced with the
> practice's own procedure list.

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
2. Fill in the patient's name (optional), where to report (Mount Sinai South
   Nassau or Peakpoint Central Nassau Surgery Center), surgery date, time to
   report, time of procedure, and the patient's time zone. Either time can be
   marked **TBD**; the packet then says the office will call with the time.
   Medication dates and hour-based holds count back from the time of procedure
   in the patient's time zone (with the time TBD, those holds are flagged).
   Fasting clock times count back from the report time, or print as blank
   lines when it is TBD.
3. Paste the medication list, one medicine per line (brand or generic, with
   strength, route, and frequency where known, for example
   `Eliquis 5 mg tablet twice a day`). An RxCUI or NDC can be given instead:
   `RXCUI: 1364447` or `NDC: 00003-0894-21`. Check **Known renal impairment**
   or **Complex cardiovascular or thrombotic condition** when they apply; both
   send every matched medicine to individualized review, because those
   patients are outside the scope of the rules.
4. Press **Check medications** (it also runs shortly after typing stops). Each
   line is identified and the rules are applied. The review panel below the
   form groups the results:
   - **Temporarily stop**, **Change the dose**, **Labs or fasting changes**,
     **Needs individualized review**, and **Not recognized or ambiguous**.
   - **Reconciliation** (collapsed): medicines with no rule in the library, or
     whose rule needs no change. They are not printed. "No rule" is not a
     statement that the medicine is safe to continue.

   Each row shows the original text, the generic name, the class, the action,
   the interval or adjustment, the last-dose date, other instructions, and the
   review status. Open a row for details: how it was identified, the rule's
   source and page, questions to answer (for example the aspirin dose, the
   enoxaparin regimen, or the basal insulin percentage), and actions:
   - **Approve recommendation**, or for review and unrecognized lines,
     **Acknowledge: patient asks the prescriber** (prints a line telling the
     patient to ask the prescriber before surgery).
   - **Override the recommendation** with a required reason: keep taking it,
     or print custom text.
   - **Correct the identification** with a required reason: choose the rule,
     mark it as having no rule, or enter an RxCUI. Corrections are saved in
     this browser's cache and reused for the same text.

   Automated items, clinician-approved items, and overrides are labeled
   differently. Lines that look like they contain a patient identifier (the
   patient's name, a date, an MRN or DOB label, an email address, or a long
   number) are not sent for lookup; edit the line to continue.
5. Enter the reviewing clinician and press **Finalize medication plan**. It
   stays off until every item needing review is approved, overridden, or
   acknowledged, every unrecognized line is resolved or acknowledged, the
   basal insulin percentage is chosen, and a surgery date is set. Printing
   stays off until the plan is finalized; any change to the list or the
   patient details un-finalizes it. **Download audit record** saves the
   decisions as JSON (no patient name) with the rules version and hash.
6. Select the clearances and tests the patient needs (with an optional
   complete-by date), whether preoperative Kegel exercises are indicated, and
   whether a catheter or stent is expected, with where and when it will be
   removed.
7. Select any new medications for after surgery: an antibiotic, phenazopyridine
   (Pyridium) 100 mg, tamsulosin (Flomax) 0.4 mg daily until stent removal,
   and pain medications. Edit the name and directions as needed and type the
   patient's pharmacy. The packet tells the patient the office will send the
   prescriptions there to pick up before surgery. Printing stays off until each
   selected medication has a name.
8. Add any special instructions from the surgeon, check the clinic details
   (the surgeon defaults to Michael A. Gorin, M.D.; office address and phones
   are editable), and press **Print packet**. Only the packet prints.
9. Press **Start next patient** to clear the patient fields and keep the clinic.

The preview on the right shows exactly what will print. Anything left empty
prints as a blank line to fill in by hand.

### The printed medicine plan

The plan is chronological ("14 days before surgery", "8 days before surgery",
..., "Morning of surgery"), with the date for each step. Names print as
generic (Brand), for example "apixaban (Eliquis)". Separate sections cover
insulin, GLP-1 fasting (clear liquids only and nothing by mouth, with clock
times), blood tests (for example INR within 24 hours before surgery, below
1.5), and special instructions. Supplements are combined into one line. Medicines
that need no change are left out. The footer shows the rules library version,
the first characters of its SHA-256 hash, the RxNorm version, and the
reviewing clinician.

## Privacy

- Patient fields (name, facility, dates, times, clearances, catheter and stent,
  prescriptions, pharmacy, medication list and plan, special instructions) are
  never saved. They are gone when the page is closed
  or **Start next patient** is pressed.
- **Medication text is sent to the U.S. National Library of Medicine's RxNav
  API** (`rxnav.nlm.nih.gov`) to identify medicines. Only the medication line
  (or an RxCUI or NDC) is sent, never the patient's name, MRN, date of birth,
  or surgery details. Lines that look like they contain identifiers are held
  back (see above).
- RxNav results are cached in this browser's IndexedDB (`preop-medications`),
  keyed by medication text, with no patient information. Clinician
  corrections are kept there too. **Clear cached RxNorm lookups** in the panel
  removes them. With no network, cached results are used, and everything else
  falls back to the rules library's own name matching, flagged for review.
- When **Remember clinic details** is checked, only the clinic fields are kept
  in `localStorage` under `preop-builder-clinic`. Uncheck it to remove them.
- The page title shows the procedure, never the patient's name, so it does not
  end up in browser history or print headers.

## Structure

Static HTML, CSS, and vanilla JavaScript. No build step and no runtime
dependencies. It works from any static host (Cloudflare Pages/Workers, GitHub
Pages, Netlify). It must be served over HTTP; opened from disk, the browser
blocks the modules and the rules file.

```
preop-instructions/
├── index.html                  # Form, medication review panel, packet preview
├── rules/                      # Medication rules library (see rules/preoperative_medication_rules_README.md)
│   ├── preoperative_medication_rules.json         # The rules. Authoritative; edit here.
│   ├── preoperative_medication_rules.schema.json  # Its structure
│   ├── preoperative_medication_matcher.py         # Python reference matcher
│   └── test_preoperative_medication_matcher.py
├── assets/
│   ├── css/styles.css          # AugmentedMD tokens, layout, and print styles
│   └── js/
│       ├── clinic-config.js    # Clinic defaults that prefill the form
│       ├── procedures.js       # Packet content for each procedure
│       ├── app.js              # Form handling and packet rendering
│       └── meds/               # Medication module (ES modules)
│           ├── normalize.js       # Text normalization and parsing (strength, route, frequency)
│           ├── regex-matcher.js   # Port of the Python matcher; tested for parity
│           ├── rxnorm-client.js   # RxNav calls: timeouts, retries, rate limit
│           ├── rxnorm-cache.js    # IndexedDB cache with in-memory fallback
│           ├── ingredients.js     # Product -> ingredients, brands, dose forms
│           ├── identify.js        # Identification pipeline and reconciliation
│           ├── rules-engine.js    # Applies rules; combinations; conditionals
│           ├── schedule.js        # Dates and times in the patient's time zone
│           ├── instructions.js    # Patient-facing plan
│           ├── privacy.js         # Identifier check before any lookup
│           ├── rules-validate.js  # Library validation
│           └── ui.js              # Review panel
├── tests/                      # node --test; recorded RxNav responses in tests/fixtures
├── tools/                      # Rules validation and fixture recorders
├── wrangler.jsonc              # Cloudflare Workers static-assets deploy
├── .assetsignore               # Files kept off the deployed site (tests, tools, Python, ...)
└── .github/workflows/tests.yml
```

Cloudflare Workers Builds deploys the repository root as static assets using
`wrangler.jsonc`. Without that file, Workers Builds would try to
auto-configure the project from `package.json`, which only holds test scripts.

To preview locally:

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

The look follows the AugmentedMD style guide (`augmentedmd` repo,
`.cursor/skills/augmentedmd-style-guide`). The one addition is a dark red used
for errors and warnings in the builder.

## Medication module

### Identification

Each line goes through these steps, in order, and the method used is recorded:

1. A supplied RxCUI is validated, or an NDC is mapped to an RxCUI.
2. The text is normalized (Unicode, case, trademark symbols, dashes,
   abbreviations such as HCTZ) and parsed for strength, route, frequency, and
   release (ER, XR, and so on).
3. RxNav exact and normalized name search. If that fails, approximate search,
   accepted only when the candidate is close in spelling and agrees on route
   and strength; the top candidate is never accepted automatically, and a
   spelling correction is flagged for confirmation.
4. The product's ingredients, brand, dose forms, and route are retrieved
   (IN, PIN, MIN, SCD, SBD, BN, GPCK, BPCK).
5. Each ingredient and formulation is mapped to a rule. When a brand has
   several formulations with different rules (for example a brand with both
   an injection and a tablet), the clinician chooses the formulation.
6. The rules library's own name patterns run on the original text as a
   fallback and as a cross-check. If they disagree with RxNorm, the line is
   flagged as ambiguous rather than either answer being used.

Results: **identified** (with rules), **identified, no rule**,
**name-matched only** (RxNorm unavailable or no match; library pattern
matched; needs review), **ambiguous**, and **unrecognized**.

### Rules

The JSON library is authoritative. The code never creates, changes, or infers
a hold interval; it only reads them from the library. Combination products
take the most restrictive ingredient rule when every ingredient is a hold. A
combination with an essential medicine (for example a beta blocker), an
ingredient that needs a dose change (for example basal insulin), or a
library review flag goes to individualized review. Conditional rules (aspirin
dose, enoxaparin regimen, ibandronate route, opioid schedule, supplement
indication) need the clinician's answer; values found in the text are shown
only as hints.

### Dates

Elapsed hours, calendar days, doses omitted, and whether the surgery day counts
are kept separate:

- **Hours** (for example 24 hours): counted back from the surgery start time
  in the patient's time zone, including across daylight saving changes.
- **Days, rule-specific**: the GLP-1 rule "more than 8 days, including the
  day of surgery" gives a last dose 9 days before surgery.
- **Daily doses** (warfarin, 5 daily doses): the last dose is 6 days before.
- **Days, practice convention**: most day-based rules in the library do not
  say whether the surgery day counts. The library's
  `timing_conventions.hold_days_includes_procedure_day` is set to `false`
  (practice decision, library 1.1.0): "hold 2 days" means no dose on the 2
  days before the day of surgery, so for a Thursday surgery the last dose is
  Monday. Setting it to `null` would print "Stop X 2 days before surgery"
  without a date and flag it for staff; `true` would count the surgery day.

When RxNorm lists several formulations for a brand that follow different
rules, the library's own brand mapping decides when it names exactly one of
them. For example, "Ozempic" is the weekly injection even though RxNorm also
lists an oral tablet under that brand. The other formulations are shown to
staff as a note. If the entered name does not pick one (for example plain
"semaglutide"), staff choose the formulation.

## Editing the medication rules

Edit `rules/preoperative_medication_rules.json`; no code changes are needed.
Then:

```bash
npm run validate-rules      # invalid, contradictory, or duplicate rules
npm run parity-fixtures     # refresh the Python/JavaScript parity cases
npm test
```

The builder also validates the file when it loads and refuses to run on
errors.

- Bump `library_version` for any clinical change and add a `change_log` entry
  for it at the top (the validator checks they match). The version and the
  file's SHA-256 are shown in the panel, printed on the packet, and saved in
  the audit record, so each patient's plan records which rules produced it.
- Every rule needs a `source` from `source_definitions`, with `source_pages`
  where they apply. These show in the panel.
- `rules/preoperative_medication_rules.schema.json` documents every field.
  Add only optional fields, so older versions of the builder keep working.
- After changing aliases or adding medicines, re-record the RxNav fixtures
  (`node tools/record-rxnav-fixtures.mjs`, needs network) if tests depend on
  the new names.

## Editing procedures

All packet text is in `assets/js/procedures.js`. It is written to the patient,
since the patient reads the printed packet.

- **`shared`** holds sections every packet uses: what to expect, fasting rules,
  the medicine plan wording (`meds`: intro, general points, the line used when
  no list is entered, and diabetes tips), what to bring, the day-of checklist,
  after-anesthesia basics, and when to call or go to the ER. Change something
  here and it changes in every packet. Medicine-specific instructions are not
  written here; they come from the rules library.
- **`procedures`** is a list with one object per procedure. Each one adds its own
  items to the shared lists. Fields:
  - `slug`: the procedure id.
  - `category`: `bladder`, `prostate`, or `kidney` (see `categories`). Sets the
    group in the procedure menu.
  - `name`, `aka`, `summary`: the packet title and opening lines.
  - `facts`: short lines under "What to expect" (where, anesthesia, how long,
    going home).
  - `before`, `day`: items under "What to expect".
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

### Physician review

Clinical specifics in the packet text that need a physician to confirm are
marked with `TODO(physician-review)` comments. To list them:

```bash
grep -rn "TODO(physician-review)" assets/js
```

After review, set `lastReviewed` at the top of `procedures.js`. The date then
prints in the packet footer.

## Clinic settings

`assets/js/clinic-config.js` sets the defaults that prefill the clinic fields:
clinic name, surgeon (Michael A. Gorin, M.D.), office address, phone,
after-hours phone, fasting hours, and the default time zone (`timeZone`, for example
`"America/New_York"`; `""` uses the computer's zone). Leave a value as `""` to
start the field empty. It also lists the facilities in the **Where to report**
dropdown (`facilities`, each with an optional address that prints after the
name). Never put patient information in this file.

The selectable clearances, tests, removal places, and post-op medications
(with their default directions) are in `shared` in `procedures.js`. Antibiotic
choices are marked `TODO(antibiotics)` until the practice's instructions are
added.

Fasting defaults follow current ASA guidance for healthy adults: clear liquids
until 2 hours before, a light meal (or milk) until 6 hours before, and fried or
fatty food or meat until 8 hours before. Staff can make the clear-liquid and
light-meal times longer in the form. Values shorter than the minimums are
raised to the minimum. Clock times are counted back from the arrival time
(`countFrom: "arrival"`). Because arrival is earlier than anesthesia, this errs
toward a longer fast. Patients taking a GLP-1 medicine also get the rules
library's GLP-1 fasting times, counted back from the surgery start time.

## Testing

```bash
npm test                 # JavaScript tests, using recorded RxNav responses (no network)
npm run validate-rules
cd rules && python3 -m unittest -v test_preoperative_medication_matcher
```

GitHub Actions runs all of these, and checks that the parity fixtures match
the current rules. Node 20 or later; no packages to install.

## Printing

**Print packet** prints only the packet, in black on white. It includes the
case details at the top, numbered sections, checkboxes for the day-of
checklist, the dated medicine plan, and blank lines for anything not filled
in.

## Accessibility

- Semantic headings and landmarks, a skip link, labeled form fields, and visible
  focus outlines.
- Colors meet WCAG AA contrast.
- Tap targets are at least 44 px.
- Works from 320 px wide. Respects reduced-motion settings.

## License

Free to use.
