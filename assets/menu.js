// Menu button for phones and tablets (founder, 2026-12-15).
//
// At 960px and narrower the pages hide the top bar's links (.top nav) to make room.
// This adds a "Menu" button to the top bar at those widths; it opens the same links
// as a panel under the bar. Wider screens never see the button. Escape, a click
// outside the panel or a click on a link closes it. Without JavaScript the page is
// as before.
(function () {
  "use strict";
  var CSS =
    ".top .menu-btn{display:none}" +
    "@media (max-width:960px){" +
    ".top .wrap{position:relative}" +
    ".top .menu-btn{display:inline-flex;align-items:center;gap:8px;margin-left:auto;padding:9px 14px;" +
    "font:inherit;font-size:.92rem;font-weight:600;color:#0b0f14;background:#fff;" +
    "border:1px solid rgba(73,82,100,.3);border-radius:999px;cursor:pointer}" +
    ".top .menu-btn:focus-visible{outline:2px solid #2b3240;outline-offset:2px}" +
    ".top .menu-btn .bars{position:relative;width:16px;height:2px;background:currentColor;border-radius:2px}" +
    ".top .menu-btn .bars::before,.top .menu-btn .bars::after{content:\"\";position:absolute;left:0;width:16px;height:2px;background:currentColor;border-radius:2px}" +
    ".top .menu-btn .bars::before{top:-5px}.top .menu-btn .bars::after{top:5px}" +
    ".top.menu-open .menu-btn .bars{background:transparent}" +
    ".top.menu-open .menu-btn .bars::before{top:0;transform:rotate(45deg)}" +
    ".top.menu-open .menu-btn .bars::after{top:0;transform:rotate(-45deg)}" +
    ".top.menu-open nav{display:flex;flex-direction:column;gap:0;position:absolute;top:100%;left:0;right:0;" +
    "margin:0;padding:8px 16px 14px;background:#fff;border-bottom:1px solid rgba(73,82,100,.18);" +
    "box-shadow:0 14px 28px rgba(11,15,20,.14);max-height:calc(100vh - 64px);overflow-y:auto;font-size:1.02rem}" +
    ".top.menu-open nav a{padding:13px 4px;border-bottom:1px solid rgba(73,82,100,.12);color:#0b0f14}" +
    ".top.menu-open nav a:last-child{border-bottom:0}" +
    ".top.menu-open nav a[aria-current=page]{font-weight:700}" +
    "}";

  function run() {
    var top = document.querySelector("header.top");
    var nav = top && top.querySelector("nav");
    var wrap = top && top.querySelector(".wrap");
    if (!nav || !wrap || top.querySelector(".menu-btn")) return;

    var s = document.createElement("style");
    s.textContent = CSS;
    document.head.appendChild(s);

    if (!nav.id) nav.id = "site-nav";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "menu-btn";
    btn.setAttribute("aria-controls", nav.id);
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<span class="bars" aria-hidden="true"></span><span>Menu</span>';
    wrap.appendChild(btn);

    function set(open) {
      top.classList.toggle("menu-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    }
    btn.addEventListener("click", function () { set(!top.classList.contains("menu-open")); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    document.addEventListener("click", function (e) { if (!top.contains(e.target)) set(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && top.classList.contains("menu-open")) { set(false); btn.focus(); }
    });
    // Back to a wide screen (an iPad turned sideways): the bar shows its links again.
    if (window.matchMedia) {
      var mq = window.matchMedia("(min-width: 961px)");
      var off = function () { if (mq.matches) set(false); };
      if (mq.addEventListener) mq.addEventListener("change", off); else if (mq.addListener) mq.addListener(off);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
