// "Free 7 day trial" buttons for OnTime and OnTrac (founder, 2026-12-15).
//
// The button is a link to the app's 7-day-trial sign-up on Stripe:
//   <a class="btn ..." data-trial="ontime" href="https://buy.stripe.com/...">Free 7 day trial</a>
// This script asks the app's server, https://<app>.onsidesoftware.com/v1/latest, which
// installers there are (Mac, Windows, and Windows on ARM where the server lists one).
// When it answers, a click on the button opens a small menu of those versions instead.
// Picking one downloads that installer (the server sends it as an attachment, so the page
// stays) and opens the trial sign-up in a new tab, so the visitor gets the app and the
// license key together. The visitor's own system is listed first. If the server cannot be
// reached, the button stays a plain link to the sign-up, whose email carries the download link.
// The request carries nothing about the visitor.
(function () {
  "use strict";
  var APPS = { ontime: 1, ontrac: 1 };
  var LABELS = { mac: "Mac", windows: "Windows", windows_arm64: "Windows on ARM" };
  var NOTE = "Your download starts, and the trial sign-up opens in a new tab. No card is needed; to keep the app after 7 days, add one before the trial ends.";
  var CSS =
    ".trial-pick{position:relative;display:inline-flex;max-width:100%}" +
    ".trial-pick>.btn[aria-expanded]::after{content:\"\\25BE\";margin-left:8px;font-size:.85em}" +
    ".trial-menu{position:absolute;z-index:60;top:calc(100% + 8px);left:0;width:min(20rem,calc(100vw - 32px));" +
    "background:#fff;color:#0b0f14;border:1px solid rgba(73,82,100,.22);border-radius:14px;" +
    "box-shadow:0 12px 32px rgba(11,15,20,.18);padding:10px;display:grid;gap:6px;text-align:left}" +
    ".trial-menu[hidden]{display:none}" +
    ".trial-menu .trial-h{margin:2px 6px 4px;font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;color:#3d4552}" +
    ".trial-menu a{display:block;padding:10px 12px;border-radius:10px;text-decoration:none;color:#0b0f14;" +
    "font-weight:600;border:1px solid rgba(73,82,100,.18)}" +
    ".trial-menu a::before{content:\"\\2193\\00a0\";font-weight:700}" +
    ".trial-menu a:hover,.trial-menu a:focus-visible{background:#f1f4f8;outline:none;border-color:#2b3240}" +
    ".trial-menu .trial-note{margin:4px 6px 2px;font-size:.8rem;line-height:1.4;color:#3d4552}";

  function style() {
    if (document.getElementById("trial-pick-css")) return;
    var s = document.createElement("style");
    s.id = "trial-pick-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  var openMenu = null;
  function close() {
    if (!openMenu) return;
    openMenu.menu.hidden = true;
    openMenu.btn.setAttribute("aria-expanded", "false");
    openMenu = null;
  }
  document.addEventListener("click", function (e) {
    if (openMenu && !openMenu.wrap.contains(e.target)) close();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && openMenu) { var b = openMenu.btn; close(); b.focus(); }
  });

  function build(btn, j, arm) {
    var app = btn.getAttribute("data-trial");
    var d = (j && j.downloads) || {};
    var mac = /Mac/i.test(navigator.platform || navigator.userAgent);
    var order = mac ? ["mac", "windows", "windows_arm64"] : arm ? ["windows_arm64", "windows", "mac"] : ["windows", "windows_arm64", "mac"];
    var signup = btn.href;
    var links = [];
    order.forEach(function (os) {
      var url = d[os];
      if (typeof url !== "string" || url.indexOf("https://" + app + ".onsidesoftware.com/download/") !== 0) return;
      var a = document.createElement("a");
      a.href = url;
      a.setAttribute("role", "menuitem");
      a.textContent = LABELS[os];
      if (j.version) a.title = "Version " + j.version;
      a.addEventListener("click", function () {
        // The link itself downloads the installer; the sign-up opens beside it.
        window.open(signup, "_blank", "noopener");
        close();
      });
      links.push(a);
    });
    if (!links.length) return;

    style();
    var wrap = document.createElement("span");
    wrap.className = "trial-pick";
    btn.parentNode.insertBefore(wrap, btn);
    wrap.appendChild(btn);

    var menu = document.createElement("div");
    menu.className = "trial-menu";
    menu.id = "trial-menu-" + app + "-" + Math.random().toString(36).slice(2, 7);
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    var h = document.createElement("p");
    h.className = "trial-h";
    h.textContent = "Choose your version";
    menu.appendChild(h);
    links.forEach(function (a) { menu.appendChild(a); });
    var note = document.createElement("p");
    note.className = "trial-note";
    note.textContent = NOTE;
    menu.appendChild(note);
    wrap.appendChild(menu);

    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", menu.id);
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      if (openMenu && openMenu.menu === menu) { close(); return; }
      close();
      menu.hidden = false;
      // Keep the menu on the screen: on a phone the button may sit to the right.
      menu.style.left = "0px";
      var r = menu.getBoundingClientRect();
      var room = (document.documentElement.clientWidth || window.innerWidth) - 16;
      if (r.right > room) menu.style.left = Math.min(0, room - r.right) + "px";
      if (menu.getBoundingClientRect().left < 16) menu.style.left = (16 - wrap.getBoundingClientRect().left) + "px";
      btn.setAttribute("aria-expanded", "true");
      openMenu = { wrap: wrap, menu: menu, btn: btn };
      links[0].focus();
    });
  }

  // "arm" when a Windows browser says the PC is an ARM PC; otherwise "" (other browsers do not say).
  function arch() {
    var u = navigator.userAgentData;
    if (!u || !u.getHighEntropyValues || u.platform !== "Windows") return Promise.resolve("");
    return u.getHighEntropyValues(["architecture"]).then(function (v) { return v.architecture || ""; }, function () { return ""; });
  }

  function run() {
    var btns = document.querySelectorAll("a[data-trial]");
    var byApp = {};
    Array.prototype.forEach.call(btns, function (b) {
      var app = b.getAttribute("data-trial");
      if (APPS[app]) (byApp[app] = byApp[app] || []).push(b);
    });
    if (!window.fetch) return;
    Object.keys(byApp).forEach(function (app) {
      fetch("https://" + app + ".onsidesoftware.com/v1/latest", { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || j.product !== app) return;
          return arch().then(function (a) { byApp[app].forEach(function (b) { build(b, j, a === "arm"); }); });
        })
        .catch(function () {});
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
