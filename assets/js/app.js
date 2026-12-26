(function () {
  "use strict";

  var DATA = window.PREOP_DATA;
  var CLINIC = window.PREOP_CLINIC || {};
  var ASA_MIN = { clear: 2, light: 6, heavy: 8 };
  var MAX_LEN = 160;
  var STORAGE_KEY = "preop-builder-clinic";
  // Only clinic-level fields are ever saved. Patient fields stay in the page.
  var CLINIC_FIELDS = ["clinic", "surgeon", "address", "phone", "afterhours", "clear", "food", "tz"];
  // Patient-specific fields cleared by "Start next patient".
  var PATIENT_FIELDS = ["f-procedure", "f-patient", "f-facility", "f-date", "f-arrive", "f-start", "f-notes", "f-medlist", "f-reviewer",
    "f-clearance-other", "f-test-other", "f-clearance-due", "f-catheter-when", "f-catheter-other", "f-stent-when", "f-stent-other", "f-pharmacy"];
  var TUBES = ["catheter", "stent"];

  function $(id) { return document.getElementById(id); }

  function clean(value, max) {
    return String(value == null ? "" : value)
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max || MAX_LEN);
  }

  function hours(value, min, fallback) {
    var n = parseFloat(value);
    if (!isFinite(n)) return fallback;
    n = Math.round(n * 2) / 2;
    return Math.min(24, Math.max(min, n));
  }

  // ---------- Time and date ----------

  function parseTime(str) {
    var t = String(str || "").trim();
    var m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m?\.?$/i.exec(t) || /^(\d{1,2}):(\d{2})$/.exec(t);
    if (!m) return null;
    var h = parseInt(m[1], 10);
    var min = m[2] ? parseInt(m[2], 10) : 0;
    if (min > 59) return null;
    if (m[3]) {
      if (h < 1 || h > 12) return null;
      if (h === 12) h = 0;
      if (m[3].toLowerCase() === "p") h += 12;
    } else if (h > 23) {
      return null;
    }
    return h * 60 + min;
  }

  function clock(minutes) {
    var m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    if (m === 0) return "12:00 midnight";
    var h = Math.floor(m / 60);
    var mm = m % 60;
    return (h % 12 === 0 ? 12 : h % 12) + ":" + (mm < 10 ? "0" : "") + mm + " " + (h >= 12 ? "PM" : "AM");
  }

  function clockBefore(minutes) {
    var text = clock(minutes);
    if (minutes <= 0) return text + " (the night before)";
    if (minutes < 60) return text + " (just after midnight)";
    return text;
  }

  function parseDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }

  function longDate(iso) {
    var d = parseDate(iso);
    return d ? d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "";
  }

  function currentProcedure() {
    var slug = $("f-procedure").value;
    return DATA.procedures.filter(function (x) { return x.slug === slug; })[0];
  }

  // ---------- DOM helpers ----------

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") node.textContent = attrs[k];
      else if (k === "className") node.className = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function blank(label) {
    return el("span", { className: "blank", role: "img", "aria-label": label || "blank line to fill in" });
  }

  function valueOrBlank(value, label) {
    return value ? el("span", { className: "fill", text: value }) : blank(label);
  }

  // Turns a content string with {tokens} into DOM nodes. Values are always
  // inserted as text, never as HTML.
  function rich(str, s) {
    var frag = document.createDocumentFragment();
    var last = 0;
    String(str).replace(/\{(\w+)\}/g, function (match, token, index) {
      frag.appendChild(document.createTextNode(str.slice(last, index)));
      frag.appendChild(tokenNode(token, s) || document.createTextNode(match));
      last = index + match.length;
      return match;
    });
    frag.appendChild(document.createTextNode(str.slice(last)));
    return frag;
  }

  function tokenNode(token, s) {
    switch (token) {
      case "clinicName":
        return s.clinicName ? el("span", { className: "fill", text: s.clinicName }) : document.createTextNode("your surgeon's office");
      case "clinicPhone":
        return s.clinicPhone ? el("span", { className: "fill", text: s.clinicPhone }) : document.createTextNode("your surgeon's office");
      case "afterHoursPhone":
        if (s.afterHoursPhone || s.clinicPhone) return el("span", { className: "fill", text: s.afterHoursPhone || s.clinicPhone });
        return document.createTextNode("your surgeon's office");
      case "surgeonName":
        return s.surgeonName ? el("span", { className: "fill", text: s.surgeonName }) : document.createTextNode("your surgeon");
      case "officeAddress":
        return s.officeAddress ? el("span", { className: "fill", text: s.officeAddress }) : document.createTextNode("your surgeon's office");
      case "arrivalTime":
        return valueOrBlank(s.arrivalTime, "arrival time, blank to fill in");
      case "clearHours":
        return document.createTextNode(String(s.fasting.clear));
      case "lightHours":
        return document.createTextNode(String(s.fasting.light));
      case "heavyHours":
        return document.createTextNode(String(s.fasting.heavy));
      case "blank":
        return blank();
      default:
        return null;
    }
  }

  function list(items, s, className) {
    return el("ul", className ? { className: className } : {}, items.map(function (t) {
      return el("li", {}, [rich(t, s)]);
    }));
  }

  function checklist(items, s) {
    return el("ul", { className: "checklist" }, items.map(function (t) {
      return el("li", {}, [el("span", { className: "box", "aria-hidden": "true" }), el("span", {}, [rich(t, s)])]);
    }));
  }

  function para(str, s, className) {
    return el("p", className ? { className: className } : {}, [rich(str, s)]);
  }

  function note(children) {
    return el("div", { className: "note" }, children);
  }

  // ---------- Form state ----------

  function fieldValue(id, max) {
    var input = $(id);
    return input ? clean(input.value, max) : "";
  }

  // Multi-line text (like an address) printed on one line.
  function linesValue(id, max) {
    var input = $(id);
    if (!input) return "";
    return String(input.value || "").split(/\r?\n/).map(function (l) { return clean(l, max); }).filter(Boolean).join(", ").slice(0, max || MAX_LEN);
  }

  function checked(id) {
    var input = $(id);
    return !!(input && input.checked);
  }

  function facility() {
    var id = $("f-facility").value;
    return (CLINIC.facilities || []).filter(function (f) { return f.id === id; })[0] || null;
  }

  function readTube(kind) {
    if (!checked("f-" + kind)) return null;
    var place = DATA.shared.removalPlaces.filter(function (r) { return r.id === $("f-" + kind + "-where").value; })[0];
    return {
      place: place ? place.id : "",
      other: fieldValue("f-" + kind + "-other", 120),
      when: fieldValue("f-" + kind + "-when", 80)
    };
  }

  function readPostop() {
    return DATA.shared.postopMeds.filter(function (m) { return checked("rx-" + m.id); }).map(function (m) {
      return {
        id: m.id,
        label: m.label,
        name: fieldValue("rx-" + m.id + "-name", 120),
        purpose: m.purpose,
        directions: fieldValue("rx-" + m.id + "-directions", 240)
      };
    });
  }

  function readForm() {
    var f = CLINIC.fasting || {};
    var clear = hours(f.clearLiquidsHours, ASA_MIN.clear, ASA_MIN.clear);
    var light = hours(f.lightMealHours, ASA_MIN.light, ASA_MIN.light);
    var heavy = hours(f.heavyMealHours, ASA_MIN.heavy, ASA_MIN.heavy);
    clear = hours(fieldValue("f-clear"), ASA_MIN.clear, clear);
    light = hours(fieldValue("f-food"), ASA_MIN.light, light);

    var arriveTbd = checked("f-arrive-tbd");
    var startTbd = checked("f-start-tbd");
    var arrivalMinutes = arriveTbd ? null : parseTime($("f-arrive").value);
    var startMinutes = startTbd ? null : parseTime($("f-start").value);
    var fac = facility();
    var clearances = DATA.shared.clearances.filter(function (c) { return checked("cl-" + c.id); }).map(function (c) { return c.text; });
    var other = fieldValue("f-clearance-other", 120);
    if (other) clearances.push(other);
    var tests = DATA.shared.tests.filter(function (t) { return checked("ts-" + t.id); }).map(function (t) { return t.text; });
    other = fieldValue("f-test-other", 120);
    if (other) tests.push(other);

    return {
      slug: $("f-procedure").value,
      patientName: fieldValue("f-patient", 80),
      surgeryDate: longDate($("f-date").value),
      arrivalTime: arrivalMinutes === null ? "" : clock(arrivalMinutes),
      arrivalMinutes: arrivalMinutes,
      arriveTbd: arriveTbd,
      startTime: startMinutes === null ? "" : clock(startMinutes),
      startTbd: startTbd,
      facility: fac ? fac.name + (fac.address ? ", " + fac.address : "") : "",
      clinicName: fieldValue("f-clinic"),
      surgeonName: fieldValue("f-surgeon"),
      officeAddress: linesValue("f-address", 240),
      clinicPhone: fieldValue("f-phone", 40),
      afterHoursPhone: fieldValue("f-afterhours", 40),
      fasting: { clear: clear, light: light, heavy: Math.max(heavy, light), countFrom: f.countFrom || "arrival" },
      clearances: clearances,
      tests: tests,
      clearanceDue: longDate($("f-clearance-due").value),
      kegel: checked("f-kegel"),
      catheter: readTube("catheter"),
      stent: readTube("stent"),
      postopMeds: readPostop(),
      pharmacy: fieldValue("f-pharmacy"),
      medState: window.PreopMeds ? window.PreopMeds.state() : null,
      bowelPrep: $("f-bowel").checked,
      notes: String($("f-notes").value || "").slice(0, 2000).trim()
    };
  }

  // ---------- Packet ----------

  function section(id, title, num, children, className) {
    var h = el("h3", { id: id + "-title" }, [el("span", { className: "num", "aria-hidden": "true", text: String(num) }), title]);
    return el("section", { className: "pk-section" + (className ? " " + className : ""), "aria-labelledby": id + "-title" }, [h].concat(children));
  }

  function renderDetails(s) {
    var tbd = DATA.shared.timeTbd;
    var rows = [
      ["Patient", s.patientName],
      ["Surgeon", s.surgeonName],
      ["Date", s.surgeryDate],
      ["Where to report", s.facility, "wide"],
      ["Time to report", s.arriveTbd ? tbd : s.arrivalTime],
      ["Time of procedure", s.startTbd ? tbd : s.startTime],
      ["Office phone", s.clinicPhone],
      ["After-hours phone", s.afterHoursPhone || s.clinicPhone],
      ["Office address", s.officeAddress, "wide"]
    ];
    return el("dl", { className: "pk-details" }, rows.map(function (r) {
      return el("div", { className: r[2] || "" }, [
        el("dt", { text: r[0] }),
        el("dd", {}, [valueOrBlank(r[1], r[0] + ", blank to fill in")])
      ]);
    }));
  }

  function renderClearances(s) {
    var t = DATA.shared.clearanceText;
    var out = [para(t.intro, s)];
    if (s.clearances.length) {
      out.push(el("h4", { text: "Clearances" }));
      out.push(checklist(s.clearances, s));
    }
    if (s.tests.length) {
      out.push(el("h4", { text: "Tests" }));
      out.push(checklist(s.tests, s));
    }
    if (s.clearanceDue) out.push(el("p", {}, [el("strong", { text: t.due.replace("{due}", s.clearanceDue) })]));
    out.push(list(t.results, s));
    return out;
  }

  function renderPostopMeds(s) {
    var t = DATA.shared.postopMedText;
    var out = [para(t.intro, s), el("p", { className: "pk-pharmacy" }, [el("strong", { text: t.pharmacy + " " }), valueOrBlank(s.pharmacy, "pharmacy, blank to fill in")])];
    out.push(el("ul", { className: "rx-list" }, s.postopMeds.map(function (m) {
      return el("li", {}, [
        el("strong", {}, [valueOrBlank(m.name, m.label + " name, blank to fill in")]),
        el("span", { text: ": " + m.purpose + "." }),
        el("br"),
        el("span", { text: m.directions || t.defaultDirections })
      ]);
    })));
    return out;
  }

  function placeText(tube) {
    if (tube.place === "office") return "at our office";
    if (tube.place === "other" && tube.other) return /^(at|in|by|during|with|on)\b/i.test(tube.other) ? tube.other : "at " + tube.other;
    return "";
  }

  function tubeRemoval(tube) {
    var t = DATA.shared.tubes;
    var when = tube.when ? ", " + tube.when : "";
    if (tube.place === "home") return t.removalHome.replace("{when}", when);
    var detail = [placeText(tube), tube.when].filter(Boolean).join(", ");
    if (!detail) return t.removalUnknown;
    return t.removal.replace("{detail}", detail) + (tube.when ? "" : " " + t.removalDate);
  }

  function renderTubes(s) {
    var t = DATA.shared.tubes;
    var out = [];
    if (s.catheter) {
      out.push(el("h4", { text: "Urinary catheter" }));
      out.push(el("p", { text: t.catheter + " " + tubeRemoval(s.catheter) }));
    }
    if (s.stent) {
      out.push(el("h4", { text: "Ureteral stent" }));
      out.push(el("p", { text: t.stent + " " + tubeRemoval(s.stent) }));
      out.push(el("p", {}, [el("strong", { text: t.stentWarning })]));
    }
    return out;
  }

  function renderFacts(p) {
    var f = p.facts;
    var items = [["Where", f.where], ["Anesthesia", f.anesthesia], ["How long", f.time], ["Going home", f.home]];
    return el("ul", { className: "pk-facts", "aria-label": "At a glance" }, items.map(function (i) {
      return el("li", {}, [el("span", { className: "label", text: i[0] }), el("span", { className: "value", text: i[1] })]);
    }));
  }

  function medList(items, s) {
    return el("ul", {}, items.map(function (i) { return el("li", {}, [rich(i.text, s)]); }));
  }

  function blankMedTable() {
    var body = el("tbody");
    for (var i = 0; i < 4; i++) body.appendChild(el("tr", { className: "empty" }, [el("td"), el("td"), el("td")]));
    return el("table", { className: "med-plan" }, [
      el("caption", { className: "sr-only", text: "My medicine plan" }),
      el("thead", {}, [el("tr", {}, [
        el("th", { scope: "col", text: "Medicine" }),
        el("th", { scope: "col", text: "What to do" }),
        el("th", { scope: "col", text: "Last dose before surgery" })
      ])]),
      body
    ]);
  }

  // Medicine instructions come from the reviewed plan (assets/js/meds/).
  function renderMeds(s) {
    var text = DATA.shared.meds;
    var m = s.medState;
    var ins = m && m.instructions;
    if (!m || !m.hasList || !ins) {
      return [para(text.noList, s), el("h4", { text: "My medicine plan" }), blankMedTable()];
    }
    var out = [para(text.intro, s)];
    var any = ins.timeline.length || ins.insulin.length || ins.labs.length || ins.special.length;
    if (!m.finalized) {
      out.push(note([el("p", {}, [el("strong", { text: "Draft: " }), "the medicine plan has not been finalized by a clinician. Do not give this packet to the patient yet."])]));
    }
    if (!any) out.push(el("p", {}, [el("strong", { text: "None of your listed medicines need to be stopped or changed before surgery." })]));
    if (ins.timeline.length) {
      out.push(el("h4", { text: "When to stop or change your medicines" }));
      out.push(el("ol", { className: "med-timeline" }, ins.timeline.map(function (slot) {
        return el("li", {}, [
          el("p", { className: "mt-when" }, [el("strong", { text: slot.label }), slot.sub ? el("span", { className: "mt-date", text: slot.sub }) : null]),
          medList(slot.items, s)
        ]);
      })));
    }
    if (ins.insulin.length) {
      out.push(el("h4", { text: "Insulin" }));
      out.push(medList(ins.insulin, s));
    }
    if (m.diabetes && text.diabetes) out.push(list(text.diabetes, s));
    if (ins.fasting) {
      out.push(el("h4", { text: "GLP-1 medicine: special fasting rules" }));
      out.push(para("See the Eating and drinking section. These rules replace the usual times there.", s));
    }
    if (ins.labs.length) {
      out.push(el("h4", { text: "Blood tests" }));
      out.push(medList(ins.labs, s));
    }
    if (ins.special.length) {
      out.push(el("h4", { text: "Special instructions about your medicines" }));
      out.push(medList(ins.special, s));
    }
    out.push(list(text.points, s));
    return out;
  }

  function renderFasting(s) {
    var f = DATA.shared.fasting;
    var out = [para(f.intro, s)];
    var glp1 = s.medState && s.medState.instructions && s.medState.instructions.fasting;
    if (glp1) {
      out.push(el("div", { className: "note glp1-box" }, [
        el("p", {}, [el("strong", { text: "Because of your GLP-1 medicine, follow these stricter rules. They replace the times in the table below." })]),
        el("ul", {}, glp1.text.map(function (t) { return el("li", { text: t }); }))
      ]));
    }
    var fromArrival = s.fasting.countFrom === "arrival";
    var anchor = fromArrival ? " hours before you arrive" : " hours before your procedure starts";
    var arrival = fromArrival ? s.arrivalMinutes : null;

    var body = el("tbody");
    f.rules.forEach(function (r) {
      var h = s.fasting[r.hours];
      var td = el("td", {}, [el("span", { className: "when", text: (r.hours === "clear" ? "OK until " : "Stop ") + h + anchor })]);
      if (arrival !== null) {
        td.appendChild(el("span", { className: "clock", text: (r.hours === "clear" ? "Last sip at " : "Last bite at ") + clockBefore(arrival - h * 60) }));
      } else if (fromArrival) {
        td.appendChild(el("span", { className: "clock" }, [r.hours === "clear" ? "Last sip at " : "Last bite at ", blank("time, blank to fill in")]));
      }
      body.appendChild(el("tr", {}, [
        el("th", { scope: "row" }, [r.what, el("br"), el("span", { className: "examples", text: r.examples })]),
        td
      ]));
    });
    out.push(el("table", { className: "fasting-table" }, [
      el("caption", { className: "sr-only", text: "When to stop eating and drinking" }),
      el("thead", {}, [el("tr", {}, [el("th", { scope: "col", text: "What" }), el("th", { scope: "col", text: "When to stop" })])]),
      body
    ]));
    out.push(el("p", {}, [el("strong", {}, [rich(f.after, s)])]));
    if (arrival !== null) out.push(para("These clock times are counted back from your arrival time of {arrivalTime}.", s));

    var notes = f.notes.slice();
    out.push(list(notes, s));
    return out;
  }

  function medFooter(s) {
    var m = s.medState;
    if (!m || !m.hasList || !m.library) return null;
    var parts = ["Medicine plan: rules library " + m.library.version];
    if (m.library.sha256) parts.push("SHA-256 " + m.library.sha256.slice(0, 16));
    if (m.library.status) parts.push(m.library.status);
    if (m.rxnormVersion) parts.push("RxNorm " + m.rxnormVersion);
    parts.push(m.finalized ? "reviewed by " + m.finalized.by + " on " + new Date(m.finalized.at).toLocaleDateString("en-US") : "NOT FINALIZED");
    return el("p", { className: "pk-meds-meta", text: parts.join(" \u00B7 ") + "." });
  }

  function renderPacket(s) {
    var root = $("packet");
    root.textContent = "";
    var p = DATA.procedures.filter(function (x) { return x.slug === s.slug; })[0];
    $("preview-hint").hidden = !p;
    if (!p) {
      root.appendChild(el("div", { className: "pk-empty" }, [
        el("p", { className: "pk-empty-title", text: "Choose a procedure to start." }),
        el("p", { text: "The packet will appear here exactly as it will print." })
      ]));
      return;
    }

    var shared = DATA.shared;
    var head = el("header", { className: "pk-head" }, [
      el("p", { className: "pk-clinic", text: s.clinicName || "Pre-op instructions" }),
      el("p", { className: "pk-kicker", text: "Getting ready for your procedure" })
    ]);
    root.appendChild(head);
    root.appendChild(el("h2", { className: "pk-title", text: p.name }));
    root.appendChild(el("p", { className: "pk-aka", text: p.aka }));
    root.appendChild(el("p", { className: "pk-summary", text: p.summary }));
    root.appendChild(renderDetails(s));
    root.appendChild(el("div", { className: "pk-disclaimer" }, [
      el("p", {}, [
        el("strong", { text: "Please read this whole packet. " }),
        "These are general instructions. If your surgeon, nurse, or anesthesia team tells you something different, follow their instructions. If you are not sure, call ",
        rich("{clinicPhone}.", s)
      ])
    ]));

    var sections = [];
    if (s.notes) {
      sections.push(["notes", "Special instructions from your surgeon", [
        el("p", { className: "pk-notes", text: s.notes })
      ], "special"]);
    }

    sections.push(["expect", "What to expect", [
      renderFacts(p),
      el("h4", { text: "In the weeks before" }),
      list(shared.before.concat(p.before || []), s),
      el("h4", { text: "On the day of your procedure" }),
      list(shared.day.concat(p.day || []), s)
    ]]);
    if (s.clearances.length || s.tests.length) {
      sections.push(["clearances", "Clearances and tests before surgery", renderClearances(s)]);
    }
    sections.push(["medicines", "Medicines", renderMeds(s)]);
    if (s.postopMeds.length) {
      sections.push(["new-meds", "New medicines for after surgery", renderPostopMeds(s)]);
    }
    sections.push(["fasting", "Eating and drinking", renderFasting(s)]);
    if (p.bowelPrep && s.bowelPrep) {
      sections.push(["bowel-prep", "Bowel prep", [para(p.bowelPrep.intro, s), list(p.bowelPrep.steps, s)]]);
    }
    if (s.kegel) {
      sections.push(["kegel", "Pelvic floor (Kegel) exercises", [para(shared.kegel.intro, s), list(shared.kegel.steps, s)]]);
    }
    if (s.catheter || s.stent) {
      sections.push(["tubes", s.catheter && s.stent ? "Catheter and stent" : s.catheter ? "Catheter" : "Stent", renderTubes(s)]);
    }
    sections.push(["bring", "What to bring", [checklist(shared.bring.concat(p.bring || []), s)]]);
    sections.push(["checklist", "Day-of checklist", [
      para("Check off each item on the morning of your procedure.", s),
      checklist((p.dayOf || []).concat(shared.dayOf), s)
    ]]);
    sections.push(["after", "After your procedure", [
      el("p", {}, [el("strong", { text: p.postopAttachment ? shared.dischargeAttached : shared.discharge })])
    ]]);
    sections.push(["call", "When to call", [
      el("p", {}, [el("strong", {}, [rich("Office: {clinicPhone}. Nights and weekends: {afterHoursPhone}.", s)])]),
      el("h4", { text: "Before your procedure, call if:" }),
      list(shared.callBefore, s)
    ]]);

    sections.forEach(function (sec, i) {
      root.appendChild(section("pk-" + sec[0], sec[1], i + 1, sec[2], sec[3]));
    });

    var today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    root.appendChild(el("footer", { className: "pk-foot" }, [
      el("p", { text: "Prepared " + today + (s.clinicName ? " by " + s.clinicName : "") + ". General information only; your care team's instructions take precedence." +
        (DATA.lastReviewed ? " Content last reviewed " + DATA.lastReviewed + "." : "") }),
      medFooter(s)
    ]));
  }

  // ---------- Builder ----------

  function loadSaved() {
    try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null"); } catch (e) { return null; }
  }

  function saveClinic() {
    try {
      if (!$("f-remember").checked) { window.localStorage.removeItem(STORAGE_KEY); return; }
      var data = {};
      CLINIC_FIELDS.forEach(function (k) { data[k] = $("f-" + k).value; });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) { /* storage unavailable; nothing to do */ }
  }

  function resetPatient() {
    PATIENT_FIELDS.forEach(function (id) { $(id).value = ""; });
    Array.prototype.forEach.call($("builder").querySelectorAll("[data-patient-check]"), function (box) { box.checked = false; });
    ["f-arrive", "f-start"].forEach(function (id) { $(id).disabled = false; });
    TUBES.forEach(function (kind) { $("f-" + kind + "-where").value = "office"; });
    DATA.shared.postopMeds.forEach(function (m) {
      $("rx-" + m.id + "-name").value = m.name;
      $("rx-" + m.id + "-directions").value = m.directions;
    });
    $("f-bowel").checked = true;
    syncVisibility();
    if (window.PreopMeds) window.PreopMeds.reset();
  }

  function checkbox(id, label) {
    return el("label", { className: "check" }, [el("input", { type: "checkbox", id: id, "data-patient-check": "" }), el("span", { text: label })]);
  }

  function textField(id, label, attrs) {
    var a = { id: id, type: "text", maxlength: "240", autocomplete: "off" };
    Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    return el("div", { className: "field" }, [el("label", { "for": id, text: label }), el("input", a)]);
  }

  function buildOptions() {
    var fac = $("f-facility");
    fac.appendChild(el("option", { value: "", text: "Choose where to report" }));
    (CLINIC.facilities || []).forEach(function (f) { fac.appendChild(el("option", { value: f.id, text: f.name })); });

    DATA.shared.clearances.forEach(function (c) { $("clearance-options").appendChild(checkbox("cl-" + c.id, c.label)); });
    DATA.shared.tests.forEach(function (t) { $("test-options").appendChild(checkbox("ts-" + t.id, t.label)); });
    ["f-kegel", "f-catheter", "f-stent", "f-arrive-tbd", "f-start-tbd"].forEach(function (id) { $(id).setAttribute("data-patient-check", ""); });

    TUBES.forEach(function (kind) {
      var select = $("f-" + kind + "-where");
      DATA.shared.removalPlaces.forEach(function (r) {
        if (r.stentOnly && kind !== "stent") return;
        select.appendChild(el("option", { value: r.id, text: r.label }));
      });
      select.value = "office";
    });

    var painList = $("pain-options");
    DATA.shared.painOptions.forEach(function (name) { painList.appendChild(el("option", { value: name })); });
    var box = $("postop-options");
    DATA.shared.postopMeds.forEach(function (m) {
      var id = "rx-" + m.id;
      var nameAttrs = { maxlength: "120", value: m.name };
      if (m.namePlaceholder) nameAttrs.placeholder = m.namePlaceholder;
      if (/^pain/.test(m.id)) nameAttrs.list = "pain-options";
      box.appendChild(el("div", { className: "rx-option" }, [
        checkbox(id, m.label),
        el("div", { className: "rx-detail", hidden: "" }, [
          textField(id + "-name", "Medication", nameAttrs),
          textField(id + "-directions", "Directions", { value: m.directions, placeholder: DATA.shared.postopMedText.defaultDirections })
        ])
      ]));
    });
  }

  // Shows the detail inputs for each selected option.
  function syncVisibility() {
    TUBES.forEach(function (kind) {
      var on = $("f-" + kind).checked;
      var detail = $("tube-" + kind).querySelector(".tube-detail");
      detail.hidden = !on;
      $("f-" + kind + "-other").parentNode.hidden = !(on && $("f-" + kind + "-where").value === "other");
    });
    DATA.shared.postopMeds.forEach(function (m) {
      $("rx-" + m.id).closest(".rx-option").querySelector(".rx-detail").hidden = !$("rx-" + m.id).checked;
    });
    var p = currentProcedure();
    $("attach-alert").hidden = !(p && p.postopAttachment);
  }

  function setTbd(box, input) {
    input.disabled = box.checked;
    if (box.checked && input.value) {
      input.value = "";
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function initBuilder() {
    var select = $("f-procedure");
    DATA.categories.forEach(function (cat) {
      var group = el("optgroup", { label: cat.name });
      DATA.procedures.filter(function (p) { return p.category === cat.id; }).forEach(function (p) {
        group.appendChild(el("option", { value: p.slug, text: p.name }));
      });
      select.appendChild(group);
    });

    buildOptions();

    var defaults = {
      clinic: CLINIC.clinicName, surgeon: CLINIC.surgeonName, address: CLINIC.officeAddress, phone: CLINIC.clinicPhone,
      afterhours: CLINIC.afterHoursPhone, clear: "", food: "",
      tz: CLINIC.timeZone || ""
    };
    var saved = loadSaved();
    $("f-remember").checked = saved !== null;
    CLINIC_FIELDS.forEach(function (k) {
      var v = saved && saved[k] != null ? saved[k] : defaults[k];
      // The medication module fills in the time zone list, then applies this.
      if (k === "tz") { if (v) $("f-tz").setAttribute("data-want", v); return; }
      if (v) $("f-" + k).value = v;
    });

    var form = $("builder");
    function update(e) {
      var target = e && e.target;
      if (e && e.type === "change" && (target.id === "f-clear" || target.id === "f-food") && target.value !== "") {
        var min = target.id === "f-clear" ? ASA_MIN.clear : ASA_MIN.light;
        target.value = hours(target.value, min, min);
      }
      if (target && target.id === "f-arrive-tbd") setTbd(target, $("f-arrive"));
      if (target && target.id === "f-start-tbd") setTbd(target, $("f-start"));
      syncVisibility();
      var s = readForm();
      var p = currentProcedure();
      $("bowel-field").hidden = !(p && p.bowelPrep);
      if (target && target.id && (CLINIC_FIELDS.indexOf(target.id.replace(/^f-/, "")) !== -1 || target.id === "f-remember")) saveClinic();
      document.title = (p ? "Pre-op packet: " + p.name : "Pre-op packet builder") + " | AugmentedMD";
      renderPacket(s);
      var m = s.medState;
      var hasList = !!$("f-medlist").value.trim();
      var medReason = "";
      if (!m && hasList) medReason = "Loading the medication review…";
      else if (m && !m.loaded && hasList) medReason = m.error || "Loading the medication rules…";
      else if (m && hasList && !m.finalized) medReason = "Finalize the medication review to print.";
      var unnamed = s.postopMeds.filter(function (x) { return !x.name; }).map(function (x) { return x.label.toLowerCase(); });
      if (!medReason && unnamed.length) medReason = "Enter the medication name for: " + unnamed.join(", ") + ".";
      $("print-btn").disabled = !p || !!medReason;
      $("print-reason").textContent = !p ? "Choose a procedure to print." : medReason;
    }
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", function (e) { e.preventDefault(); });

    $("clear-patient").addEventListener("click", function () {
      resetPatient();
      update();
      $("f-procedure").focus();
    });
    $("print-btn").addEventListener("click", function () { window.print(); });
    document.addEventListener("preop-meds-change", function () { update(); });

    update();
  }

  initBuilder();
})();
