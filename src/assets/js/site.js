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

  /* ------------------------------------------------------- sign in with google
     Google Identity Services. The client id below is a public identifier, not a
     secret: it only names the OAuth client. Replace it, or override it at run
     time from another same-origin script:

       window.SYSUE_AUTH = { clientId: "<project>.apps.googleusercontent.com" };

     Nothing from Google loads until a visitor clicks a .signin-btn. A stored
     session is read from localStorage, so a returning visitor sees the signed
     in state with no network call. The id token is decoded for display only.
     The server must still verify any token it trusts, and every tool works
     without an account. */
  var AUTH_DEFAULT_CLIENT_ID =
    "524905604938-cjtg3cq4ukot5fhegn2n7dh7p8vjgvji.apps.googleusercontent.com";
  var AUTH_CONFIG = window.SYSUE_AUTH || {};
  var AUTH_CLIENT_ID = String(AUTH_CONFIG.clientId || AUTH_CONFIG.client_id || AUTH_DEFAULT_CLIENT_ID);
  var AUTH_SCRIPT = "https://accounts.google.com/gsi/client";
  var AUTH_KEY = "sysue.auth";
  var AUTH_LABEL = "Sign in with Google";

  var authSession = readSession();
  var authScriptState = "idle"; /* idle | loading | ready | failed */
  var authWaiters = [];

  function readSession() {
    try {
      var raw = window.localStorage.getItem(AUTH_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.email) return null;
      if (data.exp && data.exp * 1000 <= Date.now()) {
        window.localStorage.removeItem(AUTH_KEY);
        return null;
      }
      return data;
    } catch (e) {
      return null;
    }
  }

  function writeSession(data) {
    try {
      if (data) window.localStorage.setItem(AUTH_KEY, JSON.stringify(data));
      else window.localStorage.removeItem(AUTH_KEY);
    } catch (e) {}
  }

  /* Base64url payload of a JWT, decoded without a library. Errors return null. */
  function decodeIdToken(token) {
    var parts = String(token || "").split(".");
    if (parts.length < 2) return null;
    var b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    try {
      var binary = window.atob(b64);
      var escaped = "";
      for (var i = 0; i < binary.length; i += 1) {
        escaped += "%" + ("00" + binary.charCodeAt(i).toString(16)).slice(-2);
      }
      return JSON.parse(decodeURIComponent(escaped));
    } catch (e) {
      return null;
    }
  }

  function firstName(name, email) {
    var clean = String(name || "").trim();
    if (clean) return clean.split(/\s+/)[0];
    return String(email || "").split("@")[0] || "you";
  }

  function paintAuth() {
    document.querySelectorAll(".signin-btn").forEach(function (button) {
      var label = button.querySelector(".label") || button.querySelector("span");
      if (authSession) {
        button.classList.add("is-signed-in");
        button.setAttribute("title", "Signed in as " + (authSession.email || authSession.name) + ". Click to sign out.");
        button.setAttribute("aria-label", "Signed in as " + (authSession.name || authSession.email) + ". Sign out.");
        if (label) label.textContent = firstName(authSession.name, authSession.email);
      } else {
        button.classList.remove("is-signed-in");
        button.removeAttribute("title");
        button.setAttribute("aria-label", AUTH_LABEL);
        if (label) label.textContent = AUTH_LABEL;
      }
    });
  }

  function handleCredential(response) {
    var payload = decodeIdToken(response && response.credential);
    if (!payload || !payload.email) {
      toast("Google did not return a usable account. Please try again.");
      return;
    }
    authSession = {
      name: payload.name || "",
      email: payload.email,
      picture: payload.picture || "",
      exp: payload.exp || 0
    };
    writeSession(authSession);
    paintAuth();
    toast("Signed in as " + (authSession.name || authSession.email) + ".");
  }

  function authConfigured() {
    return /^[\w-]+\.apps\.googleusercontent\.com$/.test(AUTH_CLIENT_ID);
  }

  function withGoogle(callback) {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      callback(window.google.accounts.id);
      return;
    }
    if (authScriptState === "failed" || !authConfigured()) {
      callback(null);
      return;
    }
    authWaiters.push(callback);
    if (authScriptState !== "idle") return;
    authScriptState = "loading";
    var script = document.createElement("script");
    script.src = AUTH_SCRIPT;
    script.async = true;
    script.defer = true;
    script.setAttribute("data-sysue-auth", "");
    script.onload = function () {
      var id = window.google && window.google.accounts && window.google.accounts.id;
      authScriptState = id ? "ready" : "failed";
      var waiting = authWaiters.slice();
      authWaiters.length = 0;
      waiting.forEach(function (fn) { fn(id || null); });
    };
    script.onerror = function () {
      authScriptState = "failed";
      var waiting = authWaiters.slice();
      authWaiters.length = 0;
      waiting.forEach(function (fn) { fn(null); });
    };
    document.head.appendChild(script);
  }

  function startSignIn() {
    if (!authConfigured()) {
      toast("Sign in needs a Google client id. Every tool works without an account.");
      return;
    }
    withGoogle(function (id) {
      if (!id) {
        toast("Google sign in did not load. Check your connection or content blocker.");
        return;
      }
      id.initialize({
        client_id: AUTH_CLIENT_ID,
        callback: handleCredential,
        auto_select: false,
        use_fedcm_for_prompt: true
      });
      /* With FedCM the callback sends only the skipped and dismissed moments,
         so read the moment type alone. The display moment status methods stop
         working when FedCM becomes mandatory. */
      id.prompt(function (notification) {
        var moment = "";
        try {
          moment = notification && typeof notification.getMomentType === "function"
            ? notification.getMomentType()
            : "";
        } catch (e) {}
        if (moment === "skipped") {
          toast("Keep this page open and click Sign in with Google again if the prompt is blocked.");
        }
      });
    });
  }

  function signOut() {
    authSession = null;
    writeSession(null);
    paintAuth();
    withGoogle(function (id) {
      if (id) id.disableAutoSelect();
    });
    toast("Signed out.");
  }

  document.querySelectorAll(".signin-btn").forEach(function (button) {
    button.addEventListener("click", function () {
      if (authSession) signOut();
      else startSignIn();
    });
  });

  paintAuth();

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
     The build writes one ins.adsbygoogle element per ad slot, with the
     publisher id and the unit id already in the markup (see adSlot in
     src/layout.mjs). This script only says the units are ready: one queue
     push per ins, which fills the box in place. An unset unit id leaves the
     labelled placeholder and no ins, so nothing is pushed for it. Kept in a
     script file rather than an inline block so the page ships no inline
     JavaScript. */
  var adUnits = document.querySelectorAll(".ad-slot ins.adsbygoogle[data-ad-slot]");
  for (var adIndex = 0; adIndex < adUnits.length; adIndex += 1) {
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (err) {}
  }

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
