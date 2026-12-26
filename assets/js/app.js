(function () {
  "use strict";

  var DATA = window.PREOP_DATA;
  var CLINIC = window.PREOP_CLINIC || {};
  var ASA_MIN = { clear: 2, light: 6, heavy: 8 };
  var MAX_LEN = 160;
  var STORAGE_KEY = "preop-builder-clinic";
  // Only clinic-level fields are ever saved. Patient fields stay in the page.
  var CLINIC_FIELDS = ["clinic", "surgeon", "phone", "afterhours", "location", "clear", "food"];
  var MED_ORDER = ["bloodThinners", "glp1", "diabetes", "supplements", "painRelievers", "everyday"];
  // Staff-facing checkbox labels. Case meds start unchecked; general sections start checked.
  var CASE_MEDS = {
    bloodThinners: "Blood thinner (anticoagulant or antiplatelet, including aspirin)",
    glp1: "GLP-1 medicine (e.g., Ozempic, Wegovy, Mounjaro, Zepbound)",
    diabetes: "Diabetes medicine (insulin or pills, including SGLT2)"
  };
  var GENERAL_MEDS = {
    supplements: "Vitamins, herbs, and supplements",
    painRelievers: "Pain relievers (stop NSAIDs)",
    everyday: "Other daily medicines (heart, blood pressure, inhalers)"
  };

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

  function longDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return "";
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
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
      case "arrivalTime":
        return valueOrBlank(s.arrivalTime, "arrival time, blank to fill in");
      case "fever":
        return document.createTextNode(s.feverF + "\u00B0F (" + s.feverC + "\u00B0C)");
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

  function readForm() {
    var f = CLINIC.fasting || {};
    var clear = hours(f.clearLiquidsHours, ASA_MIN.clear, ASA_MIN.clear);
    var light = hours(f.lightMealHours, ASA_MIN.light, ASA_MIN.light);
    var heavy = hours(f.heavyMealHours, ASA_MIN.heavy, ASA_MIN.heavy);
    clear = hours(fieldValue("f-clear"), ASA_MIN.clear, clear);
    light = hours(fieldValue("f-food"), ASA_MIN.light, light);

    var arrive = $("f-arrive").value;
    var arrivalMinutes = parseTime(arrive);

    var medPlan = [];
    document.querySelectorAll("#med-rows .med-row").forEach(function (row) {
      var cells = Array.prototype.map.call(row.querySelectorAll("input"), function (i) { return clean(i.value, 80); });
      if (cells.some(Boolean)) medPlan.push(cells);
    });

    return {
      slug: $("f-procedure").value,
      patientName: fieldValue("f-patient", 80),
      surgeryDate: longDate($("f-date").value),
      arrivalTime: arrivalMinutes === null ? "" : clock(arrivalMinutes),
      arrivalMinutes: arrivalMinutes,
      location: fieldValue("f-location"),
      clinicName: fieldValue("f-clinic"),
      surgeonName: fieldValue("f-surgeon"),
      clinicPhone: fieldValue("f-phone", 40),
      afterHoursPhone: fieldValue("f-afterhours", 40),
      fasting: { clear: clear, light: light, heavy: Math.max(heavy, light), countFrom: f.countFrom || "arrival" },
      feverF: CLINIC.feverF || 101,
      feverC: CLINIC.feverC || 38.3,
      meds: MED_ORDER.filter(function (name) {
        var box = document.querySelector('input[name="med"][value="' + name + '"]');
        return box && box.checked;
      }),
      bowelPrep: $("f-bowel").checked,
      medPlan: medPlan,
      notes: String($("f-notes").value || "").slice(0, 2000).trim()
    };
  }

  // ---------- Packet ----------

  function section(id, title, num, children, className) {
    var h = el("h3", { id: id + "-title" }, [el("span", { className: "num", "aria-hidden": "true", text: String(num) }), title]);
    return el("section", { className: "pk-section" + (className ? " " + className : ""), "aria-labelledby": id + "-title" }, [h].concat(children));
  }

  function renderDetails(s) {
    var rows = [
      ["Patient", s.patientName],
      ["Surgeon", s.surgeonName],
      ["Date", s.surgeryDate],
      ["Arrival time", s.arrivalTime],
      ["Where to go", s.location],
      ["Office phone", s.clinicPhone],
      ["After-hours phone", s.afterHoursPhone || s.clinicPhone]
    ];
    return el("dl", { className: "pk-details" }, rows.map(function (r) {
      return el("div", { className: r[0] === "Where to go" ? "wide" : "" }, [
        el("dt", { text: r[0] }),
        el("dd", {}, [valueOrBlank(r[1], r[0] + ", blank to fill in")])
      ]);
    }));
  }

  function renderFacts(p) {
    var f = p.facts;
    var items = [["Where", f.where], ["Anesthesia", f.anesthesia], ["How long", f.time], ["Going home", f.home]];
    return el("ul", { className: "pk-facts", "aria-label": "At a glance" }, items.map(function (i) {
      return el("li", {}, [el("span", { className: "label", text: i[0] }), el("span", { className: "value", text: i[1] })]);
    }));
  }

  function renderMeds(p, s) {
    var meds = DATA.shared.meds;
    var out = [para("Some medicines must be stopped or changed before surgery. Others must be taken as usual. Your care team will make a plan with you.", s)];

    s.meds.forEach(function (name) {
      var block = meds[name];
      if (!block) return;
      out.push(el("h4", { text: block.title }));
      if (block.intro) out.push(para(block.intro, s));
      if (block.key) out.push(note([el("p", {}, [el("strong", {}, [rich(block.key, s)])])]));
      if (name === "bloodThinners" && p.bloodThinnersNote) {
        out.push(el("p", {}, [el("strong", { text: "For this procedure: " }), rich(p.bloodThinnersNote, s)]));
      }
      if (block.examples && block.examples.length > 3) {
        out.push(el("p", { className: "ex-label", text: "Examples:" }));
        out.push(list(block.examples, s, "ex-list"));
      }
      if (block.points) out.push(list(block.points, s));
      if (block.examples && block.examples.length <= 3) {
        block.examples.forEach(function (e) {
          out.push(el("p", { className: "examples" }, [el("strong", { text: "Examples: " }), rich(e, s)]));
        });
      }
    });

    out.push(el("h4", { text: "My medicine plan" }));
    out.push(para(s.medPlan.length
      ? "Follow this plan from your care team. Bring this packet with you on the day of surgery."
      : "Fill this in with your care team. Bring this packet with you on the day of surgery.", s));
    var body = el("tbody");
    s.medPlan.forEach(function (row) {
      body.appendChild(el("tr", {}, row.map(function (c) { return el("td", { text: c }); })));
    });
    var blanks = Math.max(2, 5 - s.medPlan.length);
    for (var i = 0; i < blanks; i++) body.appendChild(el("tr", { className: "empty" }, [el("td"), el("td"), el("td")]));
    out.push(el("table", { className: "med-plan" }, [
      el("thead", {}, [el("tr", {}, [
        el("th", { scope: "col", text: "Medicine" }),
        el("th", { scope: "col", text: "Last dose before surgery" }),
        el("th", { scope: "col", text: "When to start again" })
      ])]),
      body
    ]));
    return out;
  }

  function renderFasting(s) {
    var f = DATA.shared.fasting;
    var out = [para(f.intro, s)];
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
    if (s.meds.indexOf("glp1") !== -1 && DATA.shared.meds.glp1.fastingNote) notes.push(DATA.shared.meds.glp1.fastingNote);
    out.push(list(notes, s));
    return out;
  }

  function renderPacket(s) {
    var root = $("packet");
    root.textContent = "";
    var p = DATA.procedures.filter(function (x) { return x.slug === s.slug; })[0];
    $("print-btn").disabled = !p;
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
    sections.push(["medicines", "Medicines", renderMeds(p, s)]);
    sections.push(["fasting", "Eating and drinking", renderFasting(s)]);
    if (p.bowelPrep && s.bowelPrep) {
      sections.push(["bowel-prep", "Bowel prep", [para(p.bowelPrep.intro, s), list(p.bowelPrep.steps, s)]]);
    }
    sections.push(["bring", "What to bring", [checklist(shared.bring.concat(p.bring || []), s)]]);
    sections.push(["checklist", "Day-of checklist", [
      para("Check off each item on the morning of your procedure.", s),
      checklist((p.dayOf || []).concat(shared.dayOf), s)
    ]]);
    sections.push(["after", "After your procedure", [
      list(p.after, s),
      el("h4", { text: "After anesthesia or sedation" }),
      list(shared.afterAnesthesia, s)
    ]]);
    sections.push(["call", "When to call", [
      el("p", {}, [el("strong", {}, [rich("Office: {clinicPhone}. Nights and weekends: {afterHoursPhone}.", s)])]),
      el("h4", { text: "Before your procedure, call if:" }),
      list(shared.callBefore, s),
      el("h4", { text: "After your procedure, call if you have:" }),
      list((p.callAfter || []).concat(shared.callAfter), s)
    ]]);
    sections.push(["emergency", "When to go to the ER", [
      el("p", { className: "call-911", text: "Call 911 or go to the nearest emergency room if you have:" }),
      list((p.er || []).concat(shared.er), s)
    ], "alert"]);

    sections.forEach(function (sec, i) {
      root.appendChild(section("pk-" + sec[0], sec[1], i + 1, sec[2], sec[3]));
    });

    var today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    root.appendChild(el("footer", { className: "pk-foot" }, [
      el("p", { text: "Prepared " + today + (s.clinicName ? " by " + s.clinicName : "") + ". General information only; your care team's instructions take precedence. In an emergency, call 911." +
        (DATA.lastReviewed ? " Content last reviewed " + DATA.lastReviewed + "." : "") })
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

  function addMedRow(values) {
    var idx = document.querySelectorAll("#med-rows .med-row").length + 1;
    var labels = ["Medicine", "Last dose before surgery", "When to start again"];
    var placeholders = ["e.g. Eliquis 5 mg", "e.g. Sat 3/1, morning", "e.g. 2 days after surgery"];
    var row = el("div", { className: "med-row", role: "group", "aria-label": "Medicine " + idx });
    labels.forEach(function (label, i) {
      var input = el("input", { type: "text", maxlength: "80", placeholder: placeholders[i], "aria-label": label + " (row " + idx + ")" });
      if (values && values[i]) input.value = values[i];
      row.appendChild(input);
    });
    $("med-rows").appendChild(row);
    return row;
  }

  function resetPatient() {
    ["f-procedure", "f-patient", "f-date", "f-arrive", "f-notes"].forEach(function (id) { $(id).value = ""; });
    document.querySelectorAll('input[name="med"]').forEach(function (b) { b.checked = b.getAttribute("data-default") === "on"; });
    $("f-bowel").checked = true;
    $("med-rows").textContent = "";
    for (var i = 0; i < 3; i++) addMedRow();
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

    function addChecks(containerId, labels, checked) {
      Object.keys(labels).forEach(function (name) {
        if (!DATA.shared.meds[name]) return;
        var attrs = { type: "checkbox", name: "med", value: name, "data-default": checked ? "on" : "off" };
        if (checked) attrs.checked = "checked";
        $(containerId).appendChild(el("label", { className: "check" }, [el("input", attrs), el("span", { text: labels[name] })]));
      });
    }
    addChecks("case-meds", CASE_MEDS, false);
    addChecks("general-meds", GENERAL_MEDS, true);

    var defaults = {
      clinic: CLINIC.clinicName, surgeon: CLINIC.surgeonName, phone: CLINIC.clinicPhone,
      afterhours: CLINIC.afterHoursPhone, location: CLINIC.location, clear: "", food: ""
    };
    var saved = loadSaved();
    $("f-remember").checked = saved !== null;
    CLINIC_FIELDS.forEach(function (k) {
      var v = saved && saved[k] != null ? saved[k] : defaults[k];
      if (v) $("f-" + k).value = v;
    });

    for (var i = 0; i < 3; i++) addMedRow();

    var form = $("builder");
    function update(e) {
      if (e && e.type === "change" && (e.target.id === "f-clear" || e.target.id === "f-food") && e.target.value !== "") {
        var min = e.target.id === "f-clear" ? ASA_MIN.clear : ASA_MIN.light;
        e.target.value = hours(e.target.value, min, min);
      }
      var s = readForm();
      var p = DATA.procedures.filter(function (x) { return x.slug === s.slug; })[0];
      $("bowel-field").hidden = !(p && p.bowelPrep);
      if (e && e.target && (CLINIC_FIELDS.indexOf(e.target.id.replace(/^f-/, "")) !== -1 || e.target.id === "f-remember")) saveClinic();
      document.title = (p ? "Pre-op packet: " + p.name : "Pre-op packet builder") + " | AugmentedMD";
      renderPacket(s);
    }
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", function (e) { e.preventDefault(); });

    $("add-med-row").addEventListener("click", function () {
      addMedRow().querySelector("input").focus();
    });
    $("clear-patient").addEventListener("click", function () {
      resetPatient();
      update();
      $("f-procedure").focus();
    });
    $("print-btn").addEventListener("click", function () { window.print(); });

    update();
  }

  initBuilder();
})();
