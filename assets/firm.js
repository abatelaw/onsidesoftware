// The firm page (/ontime/firm/): seat management for a firm's administrator
// (OnTime Firm Plan 4.2). It talks only to OnSide's license service
// (onside-license, src/firm.ts):
//   POST /v1/firm/signin {email}    emails a one-time sign-in link to this page
//   POST /v1/firm/session {token}   the link's token (after "#") for a session
//   GET  /v1/firm/seats             each license, app and install
//   POST /v1/firm/seats/name|release|restore {account, app, install[, name]}
// The session lives in this tab only (sessionStorage), 8 hours at most, and
// goes in the Authorization header, never in a cookie or the address. Every
// value from the service is put on the page as text, never as HTML.
(function () {
  "use strict";
  // Served from this computer (development): a license service started with
  // `wrangler dev` on port 8787. Anywhere else: OnSide's.
  var API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://127.0.0.1:8787" : "https://license.onsidesoftware.com";
  var KEY = "onside-firm-session";
  var APPS = { ontime: "OnTime", ontrac: "OnTrac", onfile: "OnFile" };
  var OS = { mac: "Mac", windows: "Windows" };
  var STATUS = { active: "Active", pending: "Being set up", ended: "Ended" };

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "class") e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function say(id, ok, head, text) {
    var r = $(id);
    r.hidden = false;
    r.className = "result " + (ok ? "ok" : "bad");
    r.textContent = "";
    r.appendChild(el("strong", { text: head }));
    r.appendChild(document.createTextNode(" " + text));
  }
  function quiet(id) { $(id).hidden = true; }
  function day(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function session() {
    try {
      var s = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (s && s.session && Date.parse(s.expires) > Date.now()) return s;
    } catch (e) { /* none */ }
    sessionStorage.removeItem(KEY);
    return null;
  }

  function call(method, path, body) {
    var s = session();
    var headers = { "Content-Type": "application/json" };
    if (s) headers.Authorization = "Bearer " + s.session;
    return fetch(API + path, {
      method: method, headers: headers, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { code: r.status, body: j }; });
    });
  }

  function showSignIn() {
    $("signin").hidden = false;
    $("seats").hidden = true;
  }

  function signedOut(note) {
    sessionStorage.removeItem(KEY);
    showSignIn();
    if (note) say("signin-result", false, "Signed out.", note);
  }

  // ---- Sign in -------------------------------------------------------------

  $("signin-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var email = $("email").value.trim();
    var button = this.querySelector("button");
    button.disabled = true;
    call("POST", "/v1/firm/signin", { email: email }).then(function (r) {
      if (r.code === 202) say("signin-result", true, "Check your email.", "If " + email + " is the email address on an OnSide subscription, a sign-in link is on its way. It works once, within 15 minutes.");
      else if (r.code === 400) say("signin-result", false, "Not an email address.", "Check what you typed and try again.");
      else if (r.code === 429) say("signin-result", false, "Too many tries.", "Wait a minute, then try again.");
      else say("signin-result", false, "Not available yet.", "Signing in is not open yet. Please try again later, or write to support@onsidesoftware.com.");
    }).catch(function () {
      say("signin-result", false, "Not sent.", "This page could not reach OnSide. Check the internet connection and try again.");
    }).then(function () { button.disabled = false; });
  });

  /** The link from the email: its token is after "#token=". It is taken off
   *  the address at once, then spent for a session. */
  function fromLink() {
    var m = /^#token=([A-Za-z0-9_.-]+)$/.exec(location.hash);
    if (!m) return Promise.resolve(false);
    history.replaceState(null, "", location.pathname + location.search);
    return call("POST", "/v1/firm/session", { token: m[1] }).then(function (r) {
      if (r.code === 200 && r.body.session) {
        sessionStorage.setItem(KEY, JSON.stringify({ session: r.body.session, expires: r.body.expires }));
        return true;
      }
      showSignIn();
      say("signin-result", false, "That link has expired or was already used.", "Enter your email address to get a new one.");
      return false;
    });
  }

  $("signout").addEventListener("click", function () {
    sessionStorage.removeItem(KEY);
    quiet("signin-result");
    showSignIn();
  });

  // ---- The seats -------------------------------------------------------------

  function load() {
    return call("GET", "/v1/firm/seats").then(function (r) {
      if (r.code === 401) return signedOut("Your sign-in has ended. Enter your email address to sign in again.");
      if (r.code !== 200) return say("seats-result", false, "Not loaded.", "OnSide's service did not answer as expected. Please reload the page.");
      draw(r.body.licenses || []);
    }).catch(function () {
      $("signin").hidden = true;
      $("seats").hidden = false;
      say("seats-result", false, "Not loaded.", "This page could not reach OnSide. Check the internet connection and reload the page.");
    });
  }

  function draw(licenses) {
    $("signin").hidden = true;
    $("seats").hidden = false;
    quiet("seats-result");
    $("signed-in").textContent = "Signed in. Your sign-in lasts until you close this tab, or 8 hours.";
    var box = $("licenses");
    box.textContent = "";
    if (!licenses.length) {
      box.appendChild(el("p", { text: "No subscription has this email address any more." }));
      return;
    }
    licenses.forEach(function (lic) { box.appendChild(license(lic)); });
  }

  function license(lic) {
    var sec = el("section", { class: "firm-license", "data-account": lic.account || "" }, [
      el("h2", { text: lic.firm || "Your firm" }),
      el("p", { class: "firm-meta", text: "Account " + (lic.account || "") + " \u00b7 " + (STATUS[lic.status] || lic.status) }),
    ]);
    var apps = Object.keys(lic.apps || {});
    if (!apps.length) sec.appendChild(el("p", { text: "No computer has checked in with this license yet." }));
    apps.forEach(function (app) { sec.appendChild(appPart(lic, app, lic.apps[app])); });
    return sec;
  }

  function seats(n, word) { return n + " " + word + (n === 1 ? " seat" : " seats"); }

  function appPart(lic, app, a) {
    var part = el("div", { class: "firm-app" }, [el("h3", { text: APPS[app] || app })]);
    var count = el("p", { class: "firm-count" }, [
      a.in_use + " of " + seats(a.lawyers, "lawyer") + " in use" + (a.staff ? "; " + seats(a.staff, "staff") + " besides" : "") + ".",
    ]);
    if (a.in_use > a.lawyers) {
      count.appendChild(document.createTextNode(" "));
      count.appendChild(el("span", { class: "firm-over", text: "More computers than lawyer seats: release the ones no longer used, or add licenses to your subscription." }));
    }
    part.appendChild(count);
    // Firm Plan (5 or more OnTime lawyer licenses): the firm's settings and setup file.
    var plan = app === "ontime" && a.firm_plan ? firmPlan(lic, a.settings) : null;
    if (!a.installs.length) {
      part.appendChild(el("p", { text: "No computer has checked in yet." }));
      if (plan) part.appendChild(plan);
      return part;
    }
    var body = el("tbody");
    a.installs.forEach(function (x) { body.appendChild(row(lic, app, x)); });
    part.appendChild(el("div", { class: "firm-table-wrap" }, [el("table", { class: "firm-seats" }, [
      el("thead", {}, [el("tr", {}, ["Person", "Computer", "System", "Version", "First seen", "Last seen", "Status", ""].map(function (h) { return el("th", { scope: "col", text: h }); }))]),
      body,
    ])]));
    if (plan) part.appendChild(plan);
    return part;
  }

  // ---- Firm Plan: settings and the setup file ------------------------------

  var BILLING = [["", "Each lawyer chooses"], ["clio", "Clio"], ["mycase", "MyCase"], ["practicepanther", "PracticePanther"], ["rocketmatter", "Rocket Matter"]];

  function lines(text) {
    return text.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function choose(id, options, now) {
    var s = el("select", { id: id });
    options.forEach(function (o) {
      var opt = el("option", { value: o[0], text: o[1] });
      if (String(o[0]) === String(now)) opt.selected = true;
      s.appendChild(opt);
    });
    return s;
  }
  function box(id, label, hint, values) {
    var t = el("textarea", { id: id, rows: "3", spellcheck: "false" });
    t.value = (values || []).join("\n");
    return el("label", { class: "firm-field", for: id }, [el("span", { text: label }), el("small", { text: hint }), t]);
  }

  function firmPlan(lic, settings) {
    var s = settings || { rounding: null, never_record: { apps: [], sites: [] }, folders: { mac: [], windows: [] }, billing: null };
    var key = (lic.account || "x").replace(/\W/g, "");
    var id = function (n) { return "fs-" + n + "-" + key; };
    var hours = [["", "Each lawyer chooses"], ["6", "0.1 hour"], ["12", "0.2 hour"]];
    var r = s.rounding || {};
    var inc = choose(id("inc"), hours, r.increment || "");
    var min = choose(id("min"), hours, r.minimum || "");
    var bill = choose(id("bill"), BILLING, s.billing || "");
    var apps = box(id("apps"), "Apps never recorded", "One a line, as OnTime names them (Spotify, Messages).", s.never_record.apps);
    var sites = box(id("sites"), "Websites never recorded", "One a line (espn.com).", s.never_record.sites);
    var mac = box(id("mac"), "Shared matter folders on Macs", "One a line (/Volumes/Clients).", s.folders.mac);
    var win = box(id("win"), "Shared matter folders on Windows", "One a line (S:\\Clients or \\\\server\\Clients).", s.folders.windows);
    var save = el("button", { type: "button", text: "Save firm settings" });
    var download = el("button", { type: "button", class: "firm-link", text: "Download the firm setup file" });
    var result = el("div", { class: "result", hidden: "", "aria-live": "polite" });
    function tell(ok, head, text) {
      result.hidden = false;
      result.className = "result " + (ok ? "ok" : "bad");
      result.textContent = "";
      result.appendChild(el("strong", { text: head }));
      result.appendChild(document.createTextNode(" " + text));
    }
    save.addEventListener("click", function () {
      if (!inc.value !== !min.value) return tell(false, "Not saved.", "Choose both rounding settings, or neither.");
      var body = {
        account: lic.account, app: "ontime",
        settings: {
          rounding: inc.value ? { increment: Number(inc.value), minimum: Number(min.value) } : null,
          never_record: { apps: lines(apps.lastChild.value), sites: lines(sites.lastChild.value) },
          folders: { mac: lines(mac.lastChild.value), windows: lines(win.lastChild.value) },
          billing: bill.value || null,
        },
      };
      save.disabled = true;
      call("POST", "/v1/firm/settings", body).then(function (r) {
        if (r.code === 401) return signedOut("Your sign-in has ended. Enter your email address to sign in again.");
        if (r.code === 200) return load().then(function () { say("seats-result", true, "Firm settings saved.", "Each computer follows them at its next license check, within about a week."); });
        var why = {
          rounding: "Choose a rounding rule from the list.",
          apps: "Up to 50 apps, each up to 200 characters.",
          sites: "Each website should be a site's address, like espn.com.",
          mac_folders: "Each Mac folder should be a full path starting with /.",
          windows_folders: "Each Windows folder should start with a drive (S:\\) or a server (\\\\server\\share).",
          billing: "Choose a billing system from the list.",
        }[r.body && r.body.field] || "OnSide's service did not accept that. Please reload the page and try again.";
        tell(false, "Not saved.", why);
      }).catch(function () {
        tell(false, "Not saved.", "This page could not reach OnSide. Check the internet connection and try again.");
      }).then(function () { save.disabled = false; });
    });
    download.addEventListener("click", function () {
      var sess = session();
      if (!sess) return signedOut("Your sign-in has ended. Enter your email address to sign in again.");
      download.disabled = true;
      fetch(API + "/v1/firm/setup-file?account=" + encodeURIComponent(lic.account), {
        headers: { Authorization: "Bearer " + sess.session }, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
      }).then(function (r) {
        if (r.status === 401) return signedOut("Your sign-in has ended. Enter your email address to sign in again.");
        if (!r.ok) return tell(false, "Not downloaded.", "OnSide's service did not give the file. Please reload the page and try again.");
        return r.blob().then(function (b) {
          var a = el("a", { href: URL.createObjectURL(b), download: "OnTime Firm Setup.json" });
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        });
      }).catch(function () {
        tell(false, "Not downloaded.", "This page could not reach OnSide. Check the internet connection and try again.");
      }).then(function () { download.disabled = false; });
    });
    return el("div", { class: "firm-plan" }, [
      el("h3", { text: "Firm settings" }),
      el("p", { text: "Set once for every OnTime computer at the firm. Each lawyer's OnTime follows them, and a lawyer cannot change them. Leave a setting empty to let each lawyer choose." }),
      el("div", { class: "firm-grid" }, [
        el("label", { class: "firm-field", for: inc.id }, [el("span", { text: "Rounding: round up to" }), inc]),
        el("label", { class: "firm-field", for: min.id }, [el("span", { text: "Rounding: smallest entry" }), min]),
        el("label", { class: "firm-field", for: bill.id }, [el("span", { text: "Billing system" }), bill]),
      ]),
      el("div", { class: "firm-grid" }, [apps, sites]),
      el("div", { class: "firm-grid" }, [mac, win]),
      el("p", {}, [save]),
      result,
      el("h3", { text: "Firm setup file" }),
      el("p", {}, [
        "The file holds your firm's license key and billing system. Put it in the same folder as the OnTime installer before installing, and OnTime sets itself up with it, so no lawyer types the key. Keep it as safe as the key. ",
        download,
      ]),
    ]);
  }

  function row(lic, app, x) {
    var seat = { account: lic.account, app: app, install: x.install };
    var name = el("input", { type: "text", maxlength: "80", value: x.name || "", "aria-label": "Person using computer " + x.code, placeholder: "Name" });
    var save = el("button", { type: "button", text: "Save" });
    save.addEventListener("click", function () {
      act("name", Object.assign({ name: name.value }, seat), save, x.name ? "Name saved." : "Name saved.");
    });
    name.addEventListener("keydown", function (e) { if (e.key === "Enter") save.click(); });
    var released = !!x.released;
    var change = el("button", { type: "button", class: released ? "" : "firm-release", text: released ? "Restore" : "Release" });
    change.addEventListener("click", function () {
      var who = (x.name ? x.name + "'s computer (" + x.code + ")" : "computer " + x.code);
      if (!released && !confirm("Release " + who + "?\n\nAt its next license check, within about a week, OnTime on it stops recording, and its entries can no longer be changed, approved or sent. Nothing is deleted from it. You can restore it here.")) return;
      act(released ? "restore" : "release", seat, change, released ? "Restored." : "Released.");
    });
    return el("tr", { class: released ? "released" : "" }, [
      el("td", {}, [el("div", { class: "firm-name" }, [name, save])]),
      el("td", { class: "code", text: x.code }),
      el("td", { text: OS[x.os] || x.os }),
      el("td", { text: x.version }),
      el("td", { text: day(x.first_seen) }),
      el("td", { text: day(x.last_seen) }),
      el("td", released ? { class: "firm-status-released", text: "Released " + day(x.released) } : { text: "In use" }),
      el("td", {}, [change]),
    ]);
  }

  function act(what, seat, button, done) {
    button.disabled = true;
    call("POST", "/v1/firm/seats/" + what, seat).then(function (r) {
      if (r.code === 401) return signedOut("Your sign-in has ended. Enter your email address to sign in again.");
      if (r.code === 200) {
        // The answer is this license's view: reload all, so every license stays current.
        return load().then(function () { say("seats-result", true, done, ""); });
      }
      if (r.body && r.body.status === "bad_name") return say("seats-result", false, "Not saved.", "A name can be up to 80 characters.");
      say("seats-result", false, "Not done.", "OnSide's service did not accept that. Please reload the page and try again.");
    }).catch(function () {
      say("seats-result", false, "Not done.", "This page could not reach OnSide. Check the internet connection and try again.");
    }).then(function () { button.disabled = false; });
  }

  // ---- Start ---------------------------------------------------------------

  fromLink().then(function (fresh) {
    if (fresh || session()) return load();
    showSignIn();
  });
})();
