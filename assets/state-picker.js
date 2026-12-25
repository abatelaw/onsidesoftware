/* The OnTrial state picker (2026-12-22), on the order page and the OnTrial page.

   "Buy Professional", "Buy Professional Plus" and "Add a state" open it: the buyer picks a primary state (the two Professionals) and any number of added
   states, sees the total, and goes to one Stripe checkout for the whole order. The states come from OnSide's checkout
   service (onside-checkout, src/states.ts), which also makes the checkout. If the service or this script does not
   answer, the button's own link opens the Stripe page it always did.

   Nothing is stored in the browser. The buyer's name, email and card are asked by Stripe, not here. */
(function () {
  "use strict";
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = LOCAL ? "http://127.0.0.1:8788" : "https://checkout.onsidesoftware.com";
  var PRICES = { professional: 179, plus: 199 }, STATE = 29, n = 0;

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function call(path, body) {
    var stop = window.AbortController ? new AbortController() : null;
    var t = stop && setTimeout(function () { stop.abort(); }, 8000);
    return fetch(API + path, { method: body ? "POST" : "GET", headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body), signal: stop && stop.signal })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .finally(function () { clearTimeout(t); });
  }

  /* One state box: type to narrow the list, or open it with the arrow. options() gives the states still free to pick. */
  function combo(label, options, changed) {
    var id = "sp" + (++n), value = null, at = -1, shown = [];
    var input = el("input", { id: id, type: "text", role: "combobox", autocomplete: "off", autocapitalize: "words", spellcheck: "false",
      "aria-expanded": "false", "aria-controls": id + "l", "aria-autocomplete": "list", placeholder: "Type or choose a state" });
    var arrow = el("button", { type: "button", "class": "sp-arrow", tabindex: "-1", "aria-label": "Show the states" });
    var list = el("ul", { id: id + "l", role: "listbox", "aria-label": label, hidden: "" });
    var box = el("div", { "class": "sp-combo" }, [input, arrow, list]);

    function close() { list.hidden = true; at = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
    function mark(i) {
      at = i;
      Array.prototype.forEach.call(list.children, function (li, j) { li.setAttribute("aria-selected", j === i ? "true" : "false"); });
      if (i >= 0 && list.children[i]) { input.setAttribute("aria-activedescendant", list.children[i].id); list.children[i].scrollIntoView({ block: "nearest" }); }
      else input.removeAttribute("aria-activedescendant");
    }
    function open(all) {
      var q = all ? "" : input.value.trim().toLowerCase();
      shown = options(value).filter(function (s) {
        return !q || s.code.toLowerCase() === q || (" " + s.name.toLowerCase()).indexOf(" " + q) >= 0;
      });
      list.textContent = "";
      shown.forEach(function (s, i) {
        var li = el("li", { id: id + "o" + i, role: "option", "aria-selected": "false", text: s.name });
        li.addEventListener("mousedown", function (e) { e.preventDefault(); pick(s); });
        list.appendChild(li);
      });
      if (!shown.length) list.appendChild(el("li", { "class": "sp-none", role: "option", "aria-disabled": "true", text: "OnTrial does not have that state yet" }));
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      list.scrollIntoView({ block: "nearest" });
      mark(q && shown.length ? 0 : -1);
    }
    function pick(s) { value = s; input.value = s ? s.name : ""; input.removeAttribute("aria-invalid"); close(); changed(); }

    input.addEventListener("input", function () { value = null; open(false); changed(); });
    input.addEventListener("focus", function () { input.select(); });
    input.addEventListener("click", function () { if (list.hidden) open(true); });
    /* a full name or abbreviation typed and left is taken; anything else is cleared, so the box never shows a state that is not chosen */
    function settle() {
      if (!value) {
        var q = input.value.trim().toLowerCase();
        var hit = options(null).filter(function (s) { return s.name.toLowerCase() === q || s.code.toLowerCase() === q; })[0];
        if (hit) { pick(hit); return; }
        input.value = "";
      }
      close();
    }
    input.addEventListener("blur", settle);
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (list.hidden) { open(true); if (shown.length) mark(e.key === "ArrowDown" ? 0 : shown.length - 1); return; }
        if (shown.length) mark(e.key === "ArrowDown" ? (at + 1) % shown.length : (at <= 0 ? shown.length : at) - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!list.hidden && shown[at]) pick(shown[at]);
      } else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
    });
    arrow.addEventListener("mousedown", function (e) { e.preventDefault(); if (list.hidden) { input.focus(); open(true); } else close(); });
    return { id: id, box: box, input: input, get: function () { return value; }, settle: settle };
  }

  function dialog(kind, states, link) {
    var pro = kind !== "states", PRO = PRICES[kind], name = kind === "plus" ? "Professional Plus" : "Professional", rows = [], first = null;
    var title = el("h2", { id: "sp-title", text: pro ? "OnTrial " + name + ": choose your state" : "Add states to OnTrial Professional" });
    var rowsBox = el("div", { "class": "sp-rows" });
    var more = el("button", { type: "button", "class": "sp-more", text: pro ? "+ Add another state ($" + STATE + ")" : "+ Add another state" });
    var total = el("p", { "class": "sp-total", "aria-live": "polite" });
    var problem = el("p", { "class": "sp-problem", role: "alert" });
    var go = el("button", { type: "button", "class": "btn btn-primary sp-go", text: "Continue to payment" });
    var cancel = el("button", { type: "button", "class": "sp-cancel", text: "Cancel" });

    function taken(except) {
      var t = {};
      if (first && first.get() && first.get() !== except) t[first.get().code] = 1;
      rows.forEach(function (r) { var v = r.combo.get(); if (v && v !== except) t[v.code] = 1; });
      return t;
    }
    function free(mine) { var t = taken(mine); return states.filter(function (s) { return !t[s.code]; }); }
    function added() { return rows.map(function (r) { return r.combo.get(); }).filter(Boolean); }
    function changed() {
      var k = added().length;
      total.textContent = "Total: $" + ((pro ? PRO : 0) + k * STATE) + (pro ? " (" + name + " $" + PRO + (k ? " + " + k + " added state" + (k > 1 ? "s" : "") + " $" + k * STATE : "") + ")" : k ? " (" + k + " state" + (k > 1 ? "s" : "") + ")" : "");
      if (!pro) rows.forEach(function (r) { r.remove.hidden = rows.length < 2; });
      more.hidden = rows.length + (pro ? 1 : 0) >= states.length;
      problem.textContent = "";
    }
    function addRow(focus) {
      var c = combo("State to add", free, changed);
      var label = el("label", { "for": c.id, text: "State to add" });
      var remove = el("button", { type: "button", "class": "sp-remove", text: "Remove" });
      var row = { combo: c, remove: remove, node: el("div", { "class": "sp-row" }, [label, el("div", { "class": "sp-line" }, [c.box, remove])]) };
      remove.addEventListener("click", function () {
        rows.splice(rows.indexOf(row), 1); rowsBox.removeChild(row.node);
        changed(); more.focus();
      });
      rows.push(row); rowsBox.appendChild(row.node); changed();
      if (focus) c.input.focus();
    }

    var parts = [title];
    if (pro) {
      first = combo("Primary state", free, changed);
      parts.push(el("div", { "class": "sp-row" }, [el("label", { "for": first.id, text: "Primary state (included)" }), first.box]));
      parts.push(el("p", { "class": "sp-note", text: "Your primary state's rules fill in the \u201cYour state\u201d blanks throughout the Notebook. Each added state comes as its own reference section." }));
    } else {
      parts.push(el("p", { "class": "sp-note", text: "For lawyers who already have Professional or Professional Plus. Each added state comes as its own reference section." }));
    }
    parts.push(rowsBox, more, total, problem, el("div", { "class": "sp-actions" }, [go, cancel]));
    var d = el("dialog", { "class": "sp", "aria-labelledby": "sp-title" }, [el("div", { "class": "sp-in" }, parts)]);

    function bad(c, text) { problem.textContent = text; c.input.setAttribute("aria-invalid", "true"); c.input.focus(); }
    go.addEventListener("click", function () {
      if (first) first.settle();
      rows.forEach(function (r) { r.combo.settle(); });
      if (pro && !first.get()) return bad(first, "Choose your primary state.");
      var empty = rows.filter(function (r) { return !r.combo.get(); })[0];
      if (empty) return bad(empty.combo, pro ? "Choose a state to add, or remove the empty box." : "Choose a state to add.");
      var order = { kind: kind, added: added().map(function (s) { return s.code; }) };
      if (pro) order.primary = first.get().code;
      var ref = /[?&]ref=([A-Za-z0-9_-]{2,40})(?:&|#|$)/.exec(location.search);
      if (ref) order.ref = ref[1].toUpperCase();
      go.disabled = true; go.textContent = "Opening payment\u2026"; problem.textContent = "";
      call("/v1/ontrial/order", order).then(function (r) {
        if (!/^https:\/\/checkout\.stripe\.com\//.test(r.url)) throw new Error("address");
        location.href = r.url;
      }).catch(function () {
        go.disabled = false; go.textContent = "Continue to payment";
        problem.textContent = "The payment page did not open. Please try again, or call (602) 641-9494.";
      });
    });
    more.addEventListener("click", function () { addRow(true); });
    function done() { if (d.open) d.close(); d.remove(); link.focus(); }
    cancel.addEventListener("click", done);
    d.addEventListener("mousedown", function (e) { if (e.target === d) done(); });
    d.addEventListener("close", done);
    window.addEventListener("pageshow", function () { go.disabled = false; go.textContent = "Continue to payment"; });

    document.body.appendChild(d);
    if (!pro) addRow(false);
    changed();
    d.showModal();
    (pro ? first : rows[0].combo).input.focus();
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-states]");
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !window.HTMLDialogElement || !window.fetch) return;
    e.preventDefault();
    if (a.getAttribute("aria-busy")) return;
    a.setAttribute("aria-busy", "true");
    call("/v1/ontrial/states").then(function (r) {
      if (!r.states || !r.states.length) throw new Error("none");
      a.removeAttribute("aria-busy");
      dialog(a.getAttribute("data-states"), r.states, a);
    }).catch(function () { a.removeAttribute("aria-busy"); location.href = a.href; });
  });
})();
