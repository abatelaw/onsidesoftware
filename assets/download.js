// Download buttons for OnTime, OnTrac and OnFile.
//
// An element with data-download="ontime" (or ontrac, onfile) asks that app's
// server, https://<app>.onsidesoftware.com/v1/latest, whether a version is out.
// When one is, a button for each installer it has (Mac, Windows, and Windows
// on ARM where the server lists one: OnTrac today) is added to the element,
// linked to the server's /download/mac, /download/windows or
// /download/windows-arm64, which always hands out the current installer.
// On a Windows PC whose browser says it is an ARM PC (Edge and Chrome do),
// the Windows on ARM button comes first. Before the first release, or
// if the server cannot be reached, nothing is added and the page is unchanged.
// The request carries nothing about the visitor.
(function () {
  "use strict";
  var APPS = { ontime: 1, ontrac: 1, onfile: 1 };
  var LABELS = { mac: "Download for Mac", windows: "Download for Windows", windows_arm64: "Download for Windows on ARM" };
  function add(el, j, arm) {
    var d = (j && j.downloads) || {};
    var mac = /Mac/i.test(navigator.platform || navigator.userAgent);
    var order = mac ? ["mac", "windows", "windows_arm64"] : arm ? ["windows_arm64", "windows", "mac"] : ["windows", "windows_arm64", "mac"];
    var anchor = el.querySelector(".pp-open-os");
    order.forEach(function (os) {
      var url = d[os];
      if (typeof url !== "string" || url.indexOf("https://" + el.getAttribute("data-download") + ".onsidesoftware.com/download/") !== 0) return;
      var a = document.createElement("a");
      a.className = "btn btn-ghost pp-btn-dl";
      a.href = url;
      a.textContent = LABELS[os];
      if (j.version) a.title = "Version " + j.version;
      el.insertBefore(a, anchor);
      // The buttons now say which systems there are.
      if (anchor) anchor.hidden = true;
    });
  }
  // "arm" when a Windows browser says the PC is an ARM PC; otherwise "" (other browsers do not say).
  function arch() {
    var u = navigator.userAgentData;
    if (!u || !u.getHighEntropyValues || u.platform !== "Windows") return Promise.resolve("");
    return u.getHighEntropyValues(["architecture"]).then(function (v) { return v.architecture || ""; }, function () { return ""; });
  }
  function run() {
    var els = document.querySelectorAll("[data-download]");
    Array.prototype.forEach.call(els, function (el) {
      var app = el.getAttribute("data-download");
      if (!APPS[app] || !window.fetch) return;
      fetch("https://" + app + ".onsidesoftware.com/v1/latest", { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.product === app) return arch().then(function (a) { add(el, j, a === "arm"); }); })
        .catch(function () {});
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
