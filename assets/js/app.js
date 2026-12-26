(function () {
  "use strict";

  var DATA = window.PREOP_DATA;
  var CLINIC = window.PREOP_CLINIC || {};

  // URL parameter -> clinic setting. Only these are read from links.
  var PARAMS = {
    clinic: "clinicName",
    phone: "clinicPhone",
    afterhours: "afterHoursPhone",
    surgeon: "surgeonName",
    location: "location",
    date: "surgeryDate",
    arrive: "arrivalTime"
  };
  var FASTING_PARAMS = ["clear", "food"];
  var ASA_MIN = { clear: 2, light: 6, heavy: 8 };
  var MAX_LEN = 120;

  var ICONS = {
    bladder: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    prostate: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    kidney: '<path d="M10.165 6.598C9.954 7.478 9.64 8.36 9 9c-.64.64-1.521.954-2.402 1.165A6 6 0 0 0 8 22c7.732 0 14-6.268 14-14a6 6 0 0 0-11.835-1.402Z"/><path d="M5.341 10.62a4 4 0 1 0 5.279-5.28"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'
  };

  // ---------- Settings ----------

  function clean(value) {
    return String(value == null ? "" : value)
      .replace(/[\u0000-\u001F\u007F<>]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_LEN);
  }

  function hours(value, min, fallback) {
    var n = parseFloat(value);
    if (!isFinite(n)) return fallback;
    n = Math.round(n * 2) / 2;
    return Math.min(24, Math.max(min, n));
  }

  function readSettings() {
    var query = new URLSearchParams(window.location.search);
    var s = {};
    Object.keys(PARAMS).forEach(function (param) {
      var key = PARAMS[param];
      s[key] = clean(CLINIC[key]);
      var fromUrl = clean(query.get(param));
      if (fromUrl) s[key] = fromUrl;
    });

    var f = CLINIC.fasting || {};
    var clear = hours(f.clearLiquidsHours, ASA_MIN.clear, ASA_MIN.clear);
    var light = hours(f.lightMealHours, ASA_MIN.light, ASA_MIN.light);
    var heavy = hours(f.heavyMealHours, ASA_MIN.heavy, ASA_MIN.heavy);
    if (query.has("clear")) clear = hours(query.get("clear"), ASA_MIN.clear, clear);
    if (query.has("food")) light = hours(query.get("food"), ASA_MIN.light, light);
    s.fasting = {
      clear: clear,
      light: light,
      heavy: Math.max(heavy, light),
      countFrom: f.countFrom || "arrival"
    };
    s.feverF = CLINIC.feverF || 101;
    s.feverC = CLINIC.feverC || 38.3;
    return s;
  }

  // Query string that carries clinic fields from the current URL to other pages.
  function carriedQuery(extra) {
    var current = new URLSearchParams(window.location.search);
    var out = new URLSearchParams();
    Object.keys(extra || {}).forEach(function (k) { out.set(k, extra[k]); });
    Object.keys(PARAMS).concat(FASTING_PARAMS).forEach(function (k) {
      var v = clean(current.get(k));
      if (v) out.set(k, v);
    });
    var q = out.toString();
    return q ? "?" + q : "";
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

  function icon(name, size) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    var px = String(size || 24);
    [["width", px], ["height", px], ["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"],
      ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"],
      ["focusable", "false"]].forEach(function (a) { svg.setAttribute(a[0], a[1]); });
    svg.innerHTML = ICONS[name] || "";
    return svg;
  }

  function telLink(phone) {
    var digits = phone.replace(/[^\d+]/g, "");
    if (digits.replace(/\D/g, "").length < 7) return el("span", { className: "fill", text: phone });
    return el("a", { className: "fill", href: "tel:" + digits, text: phone });
  }

  function blank(label) {
    return el("span", { className: "blank", role: "img", "aria-label": label || "blank line to fill in" });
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
        return s.clinicPhone ? telLink(s.clinicPhone) : document.createTextNode("your surgeon's office");
      case "afterHoursPhone":
        if (s.afterHoursPhone) return telLink(s.afterHoursPhone);
        return s.clinicPhone ? telLink(s.clinicPhone) : document.createTextNode("your surgeon's office");
      case "surgeonName":
        return s.surgeonName ? el("span", { className: "fill", text: s.surgeonName }) : document.createTextNode("your surgeon");
      case "arrivalTime":
        return s.arrivalTime ? el("span", { className: "fill", text: s.arrivalTime }) : blank("arrival time, blank to fill in");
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
    var ul = el("ul", { className: "checklist" });
    items.forEach(function (t) {
      ul.appendChild(el("li", {}, [
        el("label", {}, [el("input", { type: "checkbox" }), el("span", {}, [rich(t, s)])])
      ]));
    });
    return ul;
  }

  function para(str, s, className) {
    return el("p", className ? { className: className } : {}, [rich(str, s)]);
  }

  function note(children) {
    return el("div", { className: "note" }, children);
  }

  // ---------- Time helpers ----------

  function parseTime(str) {
    var m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m?\.?$/i.exec(str.trim()) ||
      /^(\d{1,2}):(\d{2})$/.exec(str.trim());
    if (!m) return null;
    var h = parseInt(m[1], 10);
    var min = m[2] ? parseInt(m[2], 10) : 0;
    if (min > 59) return null;
    if (m[3]) {
      if (h < 1 || h > 12) return null;
      var pm = m[3].toLowerCase() === "p";
      if (h === 12) h = 0;
      if (pm) h += 12;
    } else if (h > 23) {
      return null;
    }
    return h * 60 + min;
  }

  function formatTime(minutes) {
    var dayBefore = minutes < 0;
    var m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60);
    var mm = m % 60;
    var suffix = h >= 12 ? "PM" : "AM";
    var h12 = h % 12 === 0 ? 12 : h % 12;
    var text = h12 + ":" + (mm < 10 ? "0" : "") + mm + " " + suffix;
    if (m === 0) text = "12:00 midnight";
    if (dayBefore || minutes === 0) return text + " (the night before)";
    if (m > 0 && m < 60) return text + " (just after midnight)";
    return text;
  }

  // ---------- Shared page bits ----------

  function setPrintFooter() {
    var target = document.getElementById("print-url");
    if (!target) return;
    var date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    var slug = new URLSearchParams(window.location.search).get("p");
    var url = window.location.href.split(/[?#]/)[0] + (slug ? "?p=" + encodeURIComponent(slug) : "");
    target.textContent = "Printed " + date + " from " + url;
  }

  function carryNavLinks() {
    document.querySelectorAll("[data-carry]").forEach(function (a) {
      var base = a.getAttribute("href").split("?")[0].split("#");
      a.setAttribute("href", base[0] + carriedQuery() + (base[1] ? "#" + base[1] : ""));
    });
  }

  // ---------- Landing page ----------

  function renderLanding() {
    var s = readSettings();
    var root = document.getElementById("procedure-list");
    if (!root) return;

    if (s.clinicName) {
      var eyebrow = document.getElementById("hero-eyebrow");
      eyebrow.textContent = "Pre-surgery instructions from " + s.clinicName;
    }

    var groups = [];
    DATA.categories.forEach(function (cat) {
      var procs = DATA.procedures.filter(function (p) { return p.category === cat.id; });
      if (!procs.length) return;
      var section = el("section", { className: "category", "aria-labelledby": "cat-" + cat.id }, [
        el("h2", { id: "cat-" + cat.id, text: cat.name }),
        el("p", { text: cat.blurb })
      ]);
      var grid = el("ul", { className: "proc-grid" });
      procs.forEach(function (p) {
        var href = "procedure.html" + carriedQuery({ p: p.slug });
        var card = el("li", { className: "proc-card", "data-search": (p.name + " " + p.aka + " " + p.summary).toLowerCase() }, [
          el("div", { className: "proc-head" }, [
            el("span", { className: "proc-icon" }, [icon(cat.icon)]),
            el("h3", {}, [el("a", { href: href, text: p.name })])
          ]),
          el("div", { className: "proc-body" }, [
            el("p", { text: p.summary.split(". ")[0].replace(/\.$/, "") + "." }),
            el("ul", { className: "tags", "aria-label": "Details" }, p.tags.map(function (t) {
              return el("li", { className: "tag", text: t });
            })),
            el("span", { className: "proc-go", "aria-hidden": "true", text: "See instructions \u2192" })
          ])
        ]);
        grid.appendChild(card);
      });
      section.appendChild(grid);
      root.appendChild(section);
      groups.push(section);
    });

    var input = document.getElementById("procedure-search");
    var empty = document.getElementById("no-results");
    var status = document.getElementById("search-status");
    if (input) {
      input.addEventListener("input", function () {
        var q = input.value.trim().toLowerCase();
        var shown = 0;
        groups.forEach(function (section) {
          var visible = 0;
          section.querySelectorAll(".proc-card").forEach(function (card) {
            var match = !q || card.getAttribute("data-search").indexOf(q) !== -1;
            card.hidden = !match;
            if (match) visible++;
          });
          section.hidden = visible === 0;
          shown += visible;
        });
        empty.hidden = shown !== 0;
        status.textContent = q ? shown + (shown === 1 ? " procedure" : " procedures") + " found" : "";
      });
    }
  }

  // ---------- Procedure page ----------

  function section(id, title, num, children, className) {
    var h = el("h2", { id: id + "-title" }, [el("span", { className: "num", "aria-hidden": "true", text: String(num) }), title]);
    return el("section", { className: "panel" + (className ? " " + className : ""), id: id, "aria-labelledby": id + "-title" }, [h].concat(children));
  }

  function renderDetails(s) {
    var rows = [
      ["Clinic", s.clinicName],
      ["Surgeon", s.surgeonName],
      ["Date", s.surgeryDate],
      ["Arrival time", s.arrivalTime],
      ["Where to go", s.location],
      ["Office phone", s.clinicPhone],
      ["After-hours phone", s.afterHoursPhone || s.clinicPhone]
    ];
    var dl = el("dl", { className: "details" });
    var missing = rows.some(function (r) { return !r[1]; });
    rows.forEach(function (r) {
      var dd;
      if (!r[1]) {
        dd = el("dd", {}, [
          el("span", { className: "unset", "aria-label": "Not filled in", text: "\u2014" }),
          el("span", { className: "print-only" }, [blank()])
        ]);
      } else if (/phone/i.test(r[0])) {
        dd = el("dd", {}, [telLink(r[1])]);
      } else {
        dd = el("dd", { text: r[1] });
      }
      dl.appendChild(el("div", {}, [el("dt", { text: r[0] }), dd]));
    });
    var panel = el("section", { className: "panel details-card", id: "details", "aria-labelledby": "details-title" }, [
      el("h2", { id: "details-title", text: "Your surgery details" }),
      missing ? el("p", { className: "screen-only", text: "Ask your care team for any details not shown here. If you print this page, you can write them in." }) : null,
      dl
    ]);
    return panel;
  }

  function renderFacts(p) {
    var f = p.facts;
    var items = [["Where", f.where], ["Anesthesia", f.anesthesia], ["How long", f.time], ["Going home", f.home]];
    return el("ul", { className: "facts", "aria-label": "At a glance" }, items.map(function (i) {
      return el("li", {}, [el("span", { className: "label", text: i[0] }), el("span", { className: "value", text: i[1] })]);
    }));
  }

  function renderMeds(p, s) {
    var meds = DATA.shared.meds;
    var out = [];
    out.push(para("Some medicines must be stopped or changed before surgery. Others must be taken as usual. Your care team will make a plan with you.", s));
    if (p.meds.sedationOnlyNote) out.push(note([para(p.meds.sedationOnlyNote, s)]));

    p.meds.show.forEach(function (name) {
      var block = meds[name];
      if (!block) return;
      out.push(el("h3", { text: block.title }));
      if (block.intro) out.push(para(block.intro, s));
      if (block.key) out.push(note([el("p", {}, [el("strong", {}, [rich(block.key, s)])])]));
      if (name === "bloodThinners" && p.meds.bloodThinnersNote) {
        out.push(el("p", {}, [el("strong", { text: "For this procedure: " }), rich(p.meds.bloodThinnersNote, s)]));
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

    if (p.type === "anesthesia") {
      out.push(el("h3", { text: "My medicine plan" }));
      out.push(para("Fill this in with your care team. Bring it with you on the day of surgery.", s));
      var table = el("table", { className: "med-plan" }, [
        el("thead", {}, [el("tr", {}, [
          el("th", { scope: "col", text: "Medicine" }),
          el("th", { scope: "col", text: "Last dose before surgery" }),
          el("th", { scope: "col", text: "When to start again" })
        ])])
      ]);
      var body = el("tbody");
      for (var i = 0; i < 5; i++) {
        body.appendChild(el("tr", {}, [el("td"), el("td"), el("td")]));
      }
      table.appendChild(body);
      out.push(table);
    }
    return out;
  }

  function renderFasting(p, s) {
    var out = [];
    var f = DATA.shared.fasting;
    if (p.fasting === "none") {
      out.push(para("You do not need to fast. Eat and drink as usual.", s));
      return out;
    }
    if (p.fasting === "biopsy") {
      out.push(note([
        para("If you will be awake with only numbing medicine, you can eat and drink as usual. A light meal before your biopsy is fine.", s),
        el("p", {}, [el("strong", { text: "If you will have sedation or anesthesia, follow the rules below." })])
      ]));
    }
    out.push(para(f.intro, s));

    var fromArrival = s.fasting.countFrom === "arrival";
    var anchor = fromArrival ? " hours before you arrive" : " hours before your procedure starts";
    var arrival = s.arrivalTime && fromArrival ? parseTime(s.arrivalTime) : null;
    var table = el("table", { className: "fasting-table" }, [
      el("caption", { className: "sr-only", text: "When to stop eating and drinking" }),
      el("thead", {}, [el("tr", {}, [el("th", { scope: "col", text: "What" }), el("th", { scope: "col", text: "When to stop" })])])
    ]);
    var body = el("tbody");
    f.rules.forEach(function (r) {
      var h = s.fasting[r.hours];
      var label = (r.hours === "clear" ? "OK until " : "Stop ") + h + anchor;
      var td = el("td", {}, [el("span", { className: "when", text: label })]);
      if (arrival !== null) {
        var verb = r.hours === "clear" ? "Last sip at " : "Last bite at ";
        td.appendChild(el("span", { className: "clock", text: verb + formatTime(arrival - h * 60) }));
      }
      body.appendChild(el("tr", {}, [
        el("th", { scope: "row" }, [r.what, el("br"), el("span", { className: "examples", text: r.examples })]),
        td
      ]));
    });
    table.appendChild(body);
    out.push(table);
    out.push(el("p", {}, [el("strong", {}, [rich(f.after, s)])]));

    if (arrival !== null) {
      out.push(para("These clock times are counted back from your arrival time of {arrivalTime}.", s));
    } else if (fromArrival) {
      var example = parseTime("7:00 AM");
      out.push(para("Count back from your arrival time. For example, if you arrive at 7:00 AM, your last sip of clear liquid is at " +
        formatTime(example - s.fasting.clear * 60) + " and your last bite of a light meal is at " +
        formatTime(example - s.fasting.light * 60) + ".", s));
    }
    out.push(list(f.notes, s));
    return out;
  }

  function renderProcedure() {
    var s = readSettings();
    var root = document.getElementById("content");
    if (!root) return;
    var slug = new URLSearchParams(window.location.search).get("p");
    var p = DATA.procedures.filter(function (x) { return x.slug === slug; })[0];

    if (!p) {
      document.getElementById("procedure-page").hidden = true;
      document.getElementById("not-found").hidden = false;
      return;
    }

    var shared = DATA.shared;
    var anesthesia = p.type === "anesthesia";
    var cat = DATA.categories.filter(function (c) { return c.id === p.category; })[0];

    document.title = p.name + " | Pre-op instructions | AugmentedMD";
    document.getElementById("hero-eyebrow").textContent = s.clinicName
      ? "Pre-op instructions \u00B7 " + s.clinicName
      : "Pre-op instructions \u00B7 " + (cat ? cat.name : "");
    document.getElementById("proc-name").textContent = p.name;
    document.getElementById("proc-aka").textContent = p.aka;
    document.getElementById("proc-summary").textContent = p.summary;

    root.appendChild(renderDetails(s));

    var sections = [];
    var n = 0;

    var expect = [renderFacts(p)];
    var before = (anesthesia ? shared.beforeAnesthesia : []).concat(p.before || []);
    if (before.length) {
      expect.push(el("h3", { text: "In the weeks before" }));
      expect.push(list(before, s));
    }
    expect.push(el("h3", { text: "On the day of your procedure" }));
    expect.push(list((anesthesia ? shared.dayAnesthesia : []).concat(p.day), s));
    sections.push(["expect", "What to expect", expect]);

    sections.push(["medicines", "Medicines", renderMeds(p, s)]);
    sections.push(["fasting", "Eating and drinking", renderFasting(p, s)]);

    if (p.bowelPrep) {
      sections.push(["bowel-prep", "Bowel prep", [para(p.bowelPrep.intro, s), list(p.bowelPrep.steps, s)]]);
    }

    var bring = (anesthesia ? shared.bringAnesthesia : shared.bringOffice).concat(p.bring || []);
    sections.push(["bring", "What to bring", [checklist(bring, s)]]);

    var dayOf = (p.dayOf || []).concat(anesthesia ? shared.dayOfAnesthesia : shared.dayOfOffice);
    sections.push(["checklist", "Day-of checklist", [
      para("Check off each item on the morning of your procedure.", s),
      checklist(dayOf, s)
    ]]);

    var after = [list(p.after, s)];
    if (anesthesia) {
      after.push(el("h3", { text: "If you had anesthesia or sedation" }));
      after.push(list(shared.afterAnesthesia, s));
    }
    sections.push(["after", "After your procedure", after]);

    var callAfter = (p.callAfter || []).concat(anesthesia ? shared.callAfter : shared.callAfterOffice);
    sections.push(["call", "When to call", [
      el("p", {}, [el("strong", {}, [rich("Office: {clinicPhone}. Nights and weekends: {afterHoursPhone}.", s)])]),
      el("h3", { text: "Before your procedure, call if:" }),
      list(shared.callBefore, s),
      el("h3", { text: "After your procedure, call if you have:" }),
      list(callAfter, s)
    ]]);

    sections.push(["emergency", "When to go to the ER", [
      el("p", { className: "call-911", text: "Call 911 or go to the nearest emergency room if you have:" }),
      list((p.er || []).concat(shared.er), s)
    ], "alert"]);

    var toc = document.getElementById("toc-list");
    sections.forEach(function (sec) {
      n++;
      root.appendChild(section(sec[0], sec[1], n, sec[2], sec[3]));
      toc.appendChild(el("li", {}, [el("a", { href: "#" + sec[0], className: sec[3] ? "toc-alert" : "", text: sec[1] })]));
    });

    var reviewed = document.getElementById("last-reviewed");
    if (reviewed && DATA.lastReviewed) reviewed.textContent = " Content last reviewed " + DATA.lastReviewed + ".";

    var printBtn = document.getElementById("print-btn");
    printBtn.addEventListener("click", function () { window.print(); });
  }

  // ---------- Clinic link builder ----------

  function renderLinkBuilder() {
    var form = document.getElementById("link-form");
    if (!form) return;
    var select = document.getElementById("f-procedure");
    DATA.categories.forEach(function (cat) {
      var group = el("optgroup", { label: cat.name });
      DATA.procedures.filter(function (p) { return p.category === cat.id; }).forEach(function (p) {
        group.appendChild(el("option", { value: p.slug, text: p.name }));
      });
      select.appendChild(group);
    });

    Object.keys(PARAMS).forEach(function (param) {
      var input = document.getElementById("f-" + param);
      if (input && CLINIC[PARAMS[param]]) input.value = CLINIC[PARAMS[param]];
    });

    var output = document.getElementById("link-output");
    var message = document.getElementById("message-output");
    var open = document.getElementById("open-link");
    var status = document.getElementById("copy-status");

    function build() {
      var q = new URLSearchParams();
      var proc = select.value;
      if (proc) q.set("p", proc);
      Object.keys(PARAMS).concat(FASTING_PARAMS).forEach(function (param) {
        var input = document.getElementById("f-" + param);
        var v = input ? clean(input.value) : "";
        if (v) q.set(param, v);
      });
      var base = window.location.href.split(/[?#]/)[0].replace(/[^/]*$/, "");
      var url = base + (proc ? "procedure.html" : "index.html") + (q.toString() ? "?" + q.toString() : "");
      output.value = url;
      open.href = url;
      var clinic = clean(document.getElementById("f-clinic").value);
      message.value = (clinic ? clinic + ": " : "") + "Here are your instructions to get ready for your procedure. Please read them soon and call us with any questions. " + url;
      status.textContent = "";
    }

    form.addEventListener("input", build);
    form.addEventListener("change", build);
    form.addEventListener("submit", function (e) { e.preventDefault(); build(); });

    document.querySelectorAll("[data-copy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = document.getElementById(btn.getAttribute("data-copy"));
        var done = function () { status.textContent = "Copied."; };
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(target.value).then(done, function () { target.select(); document.execCommand("copy"); done(); });
        } else {
          target.select();
          document.execCommand("copy");
          done();
        }
      });
    });
    build();
  }

  // ---------- Init ----------

  carryNavLinks();
  setPrintFooter();
  var page = document.body.getAttribute("data-page");
  if (page === "landing") renderLanding();
  if (page === "procedure") renderProcedure();
  if (page === "clinic") renderLinkBuilder();

  window.addEventListener("beforeprint", setPrintFooter);
})();
