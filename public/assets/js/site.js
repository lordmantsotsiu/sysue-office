/* ==========================================================================
   SYSUE OFFICE site shell behaviours
   Header mega menus, mobile nav, ad container bootstrapping, share loop.
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------ navigation */
  var nav = document.querySelector(".main-nav");
  var toggle = document.querySelector(".nav-toggle");
  var items = Array.prototype.slice.call(document.querySelectorAll(".nav-item"));

  function closeAll(except) {
    items.forEach(function (item) {
      if (item === except) return;
      item.classList.remove("open");
      var trigger = item.querySelector(".nav-link");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    });
  }

  items.forEach(function (item) {
    var link = item.querySelector(".nav-link");
    var mega = item.querySelector(".mega");
    if (!link || !mega) return;

    var hoverTimer = null;

    link.addEventListener("click", function (event) {
      event.preventDefault();
      var willOpen = !item.classList.contains("open");
      closeAll(item);
      item.classList.toggle("open", willOpen);
      link.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });

    item.addEventListener("mouseenter", function () {
      if (window.matchMedia("(hover: hover) and (min-width: 881px)").matches) {
        clearTimeout(hoverTimer);
        closeAll(item);
        item.classList.add("open");
        link.setAttribute("aria-expanded", "true");
      }
    });
    item.addEventListener("mouseleave", function () {
      if (window.matchMedia("(hover: hover) and (min-width: 881px)").matches) {
        hoverTimer = setTimeout(function () {
          item.classList.remove("open");
          link.setAttribute("aria-expanded", "false");
        }, 160);
      }
    });
    item.addEventListener("focusin", function () { closeAll(item); item.classList.add("open"); });
    item.addEventListener("focusout", function (event) {
      if (!item.contains(event.relatedTarget)) item.classList.remove("open");
    });
  });

  document.addEventListener("click", function (event) {
    if (!event.target.closest(".nav-item")) closeAll(null);
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") { closeAll(null); if (nav) nav.classList.remove("open"); }
  });

  if (toggle && nav) {
    var setNav = function (open) {
      nav.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      document.body.classList.toggle("nav-open", open);
    };

    toggle.addEventListener("click", function (event) {
      event.stopPropagation();
      setNav(!nav.classList.contains("open"));
    });

    /* A tap on any destination closes the panel behind the new page. */
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setNav(false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("open")) setNav(false);
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 900 && nav.classList.contains("open")) setNav(false);
    });
  }

  /* --------------------------------------------------------- sign in notice */
  document.querySelectorAll(".signin-btn").forEach(function (button) {
    button.addEventListener("click", function () {
      toast("Sign in is not enabled yet. Every tool works without an account.");
    });
  });

  /* ------------------------------------------------------------- share loop */
  document.querySelectorAll("[data-share]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var url = window.location.href;
      var payload = { title: "SYSUE Office", text: "Free document tools that run entirely in your browser.", url: url };
      if (navigator.share) {
        navigator.share(payload).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () { toast("Link copied."); },
          function () { toast(url); });
      } else {
        toast(url);
      }
    });
  });

  /* --------------------------------------------------------- ad containers
     Programmatic slots. Put the AdSense client id in ADS_CLIENT (or set
     window.SYSUE_ADS = { client: "ca-pub-XXXXXXXX" } from another same-origin
     script before this one runs) and the AdSense unit is injected into every
     #ad-container-* block. Without it the containers render as labelled
     responsive placeholders, so the layout never shifts.

     Kept in a script file rather than an inline block so the page ships with
     no inline JavaScript and the Content Security Policy can forbid it. */
  var ADS_CLIENT = (window.SYSUE_ADS && window.SYSUE_ADS.client) || "";
  var AD_SLOTS = [
    { id: "ad-container-leaderboard", label: "Leaderboard", size: "728 x 90", mobileSize: "300 x 250" },
    { id: "ad-container-midpage", label: "Mid-page", size: "970 x 250", mobileSize: "300 x 250" },
    { id: "ad-container-sidebar", label: "Sidebar", size: "300 x 600" },
    { id: "ad-container-download", label: "Download", size: "Responsive" }
  ];

  AD_SLOTS.forEach(function (slot) {
    var host = document.getElementById(slot.id);
    if (!host) return;
    host.setAttribute("role", "complementary");
    host.setAttribute("aria-label", slot.label + " advertisement slot");

    if (ADS_CLIENT) {
      host.innerHTML = "";
      var ins = document.createElement("ins");
      ins.className = "adsbygoogle";
      ins.style.display = "block";
      ins.style.width = "100%";
      ins.setAttribute("data-ad-client", ADS_CLIENT);
      ins.setAttribute("data-ad-slot", slot.id);
      ins.setAttribute("data-ad-format", "auto");
      ins.setAttribute("data-full-width-responsive", "true");
      host.appendChild(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    } else {
      host.innerHTML =
        '<span class="ad-label">Advertisement</span>' +
        '<span class="ad-size ad-size-wide">' + slot.label + " " + slot.size + "</span>" +
        (slot.mobileSize
          ? '<span class="ad-size ad-size-tight">' + slot.label + " " + slot.mobileSize + "</span>"
          : "");
    }
  });

  /* ---------------------------------------------------------------- toast */
  var toastEl = null;
  var toastTimer = null;
  function toast(message) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.setAttribute("role", "status");
      toastEl.style.cssText =
        "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);" +
        "background:#131417;color:#fff;padding:11px 16px;border-radius:3px;" +
        "font-family:inherit;" +
        "font-size:.76rem;letter-spacing:.06em;z-index:200;border:1px solid #33353b;" +
        "max-width:calc(100vw - 32px);text-align:center;transition:opacity .2s linear";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = "0"; }, 3600);
  }
  window.sysueToast = toast;

  /* -------------------------------------------------------------- footer year */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
