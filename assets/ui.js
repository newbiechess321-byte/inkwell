/* Inkwell — shared UI: header, markdown, avatars, toasts. */
(function () {
  "use strict";

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- avatars ---------- */

  function hue(str) {
    var h = 0;
    str = String(str || "?");
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
    return h;
  }

  function initials(name) {
    var parts = String(name || "?").trim().split(/\s+/).slice(0, 2);
    return parts.map(function (p) { return p.charAt(0).toUpperCase(); }).join("") || "?";
  }

  function avatarHTML(user, opts) {
    opts = opts || {};
    var name = (user && user.name) || "?";
    var key = (user && user.username) || name;
    return (
      '<span class="avatar avatar--' + (opts.size || "md") + '" style="--h:' + hue(key) + '" aria-hidden="true">' +
      esc(initials(name)) +
      "</span>"
    );
  }

  /* ---------- formatting ---------- */

  function formatDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function excerpt(body, max) {
    max = max || 170;
    var text = String(body || "")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/[*_`>#-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length <= max) return text;
    var cut = text.slice(0, max);
    var at = cut.lastIndexOf(" ");
    if (at > max * 0.6) cut = cut.slice(0, at);
    return cut.replace(/[.,;:!?]$/, "") + "…";
  }

  /* ---------- markdown-ish renderer ---------- */

  function inlineFormat(str) {
    var s = esc(str);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    s = s.replace(/_([^_\n]+)_/g, "<em>$1</em>");
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }

  function renderMarkdown(text) {
    var lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    var html = [];
    var para = [];
    var list = null;
    var listItems = [];
    var quote = [];

    function flushPara() {
      if (!para.length) return;
      html.push("<p>" + inlineFormat(para.join(" ")) + "</p>");
      para = [];
    }
    function flushList() {
      if (!list) return;
      html.push("<" + list + ">" + listItems.map(function (li) {
        return "<li>" + inlineFormat(li) + "</li>";
      }).join("") + "</" + list + ">");
      list = null;
      listItems = [];
    }
    function flushQuote() {
      if (!quote.length) return;
      html.push("<blockquote>" + inlineFormat(quote.join(" ")) + "</blockquote>");
      quote = [];
    }
    function flushAll() {
      flushPara();
      flushList();
      flushQuote();
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();

      if (!line) {
        flushAll();
        continue;
      }

      var h3 = line.match(/^###\s+(.*)$/);
      var h2 = line.match(/^##\s+(.*)$/);
      var h1 = line.match(/^#\s+(.*)$/);
      if (h1 || h2 || h3) {
        flushAll();
        var level = h1 ? 2 : h2 ? 2 : 3;
        html.push("<h" + level + ">" + inlineFormat((h1 || h2 || h3)[1]) + "</h" + level + ">");
        continue;
      }

      if (/^(---|\*\*\*|___)$/.test(line)) {
        flushAll();
        html.push("<hr>");
        continue;
      }

      var q = line.match(/^>\s?(.*)$/);
      if (q) {
        flushPara();
        flushList();
        quote.push(q[1]);
        continue;
      }

      var ul = line.match(/^[-*+]\s+(.*)$/);
      var ol = line.match(/^\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        flushQuote();
        var kind = ul ? "ul" : "ol";
        if (list && list !== kind) flushList();
        list = kind;
        listItems.push((ul || ol)[1]);
        continue;
      }

      flushList();
      flushQuote();
      para.push(line);
    }

    flushAll();
    return html.join("");
  }

  /* ---------- header ---------- */

  var outsideClickBound = false;

  function mountHeader(active) {
    var host = $("#site-header");
    if (!host) return;

    var nav = [
      { key: "explore", href: "index.html", label: "Explore" },
      { key: "write", href: "write.html", label: "Write" }
    ];

    var navHTML = nav.map(function (n) {
      return '<a class="nav-link' + (active === n.key ? " is-active" : "") + '" href="' + n.href + '">' + n.label + "</a>";
    }).join("");

    host.innerHTML =
      '<div class="container header-inner">' +
        '<a class="brand" href="index.html" aria-label="Inkwell home">' +
          '<span class="brand-mark" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" width="20" height="20" fill="none">' +
              '<path d="M20 4c-5.6.2-10.4 4.3-12.6 9.6L6 18l4.4-1.4C15.7 14.4 19.8 9.6 20 4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
              '<path d="M4 20l5.2-5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
            "</svg>" +
          "</span>" +
          "<span>Inkwell</span>" +
        "</a>" +
        '<nav class="nav" aria-label="Main">' + navHTML + "</nav>" +
        '<div class="header-actions" id="header-actions"></div>' +
      "</div>";

    if (!outsideClickBound) {
      outsideClickBound = true;
      document.addEventListener("click", function (e) {
        $$("details.usermenu").forEach(function (d) {
          if (d.open && !d.contains(e.target)) d.open = false;
        });
      });
    }
  }

  function setHeaderUser(user) {
    var host = $("#header-actions");
    if (!host) return;

    if (user) {
      host.innerHTML =
        '<a class="btn btn-primary btn-sm" href="write.html">Write</a>' +
        '<details class="usermenu">' +
          '<summary aria-label="Account menu">' + avatarHTML(user, { size: "sm" }) + "</summary>" +
          '<div class="menu-panel">' +
            '<div class="menu-head"><strong>' + esc(user.name) + "</strong><span>@" + esc(user.username) + "</span></div>" +
            '<a href="profile.html?u=' + encodeURIComponent(user.username) + '">Your profile</a>' +
            '<a href="write.html">Write a story</a>' +
            '<a href="profile.html?u=' + encodeURIComponent(user.username) + '#drafts">Your drafts</a>' +
            '<button type="button" data-action="signout">Sign out</button>' +
          "</div>" +
        "</details>";
    } else {
      host.innerHTML =
        '<a class="btn btn-ghost btn-sm" href="auth.html">Sign in</a>' +
        '<a class="btn btn-primary btn-sm" href="auth.html#signup">Get started</a>';
    }

    var out = host.querySelector('[data-action="signout"]');
    if (out) {
      out.addEventListener("click", function () {
        out.disabled = true;
        window.Ink.signOut()
          .then(function () {
            toast("Signed out. See you soon.");
            setTimeout(function () { location.href = "index.html"; }, 300);
          })
          .catch(function (err) {
            out.disabled = false;
            toast(err.message, "error");
          });
      });
    }
  }

  /* ---------- toasts + flash ---------- */

  function toast(message, kind) {
    var root = $("#toast-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "toast-root";
      document.body.appendChild(root);
    }
    var el = document.createElement("div");
    el.className = "toast" + (kind ? " toast--" + kind : "");
    el.textContent = message;
    root.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("is-in"); });
    setTimeout(function () {
      el.classList.remove("is-in");
      setTimeout(function () { el.remove(); }, 260);
    }, 3400);
  }

  function flash(message, kind) {
    try {
      sessionStorage.setItem("inkwell.flash", JSON.stringify({ message: message, kind: kind || "" }));
    } catch (e) { /* ignore */ }
  }

  function takeFlash() {
    try {
      var raw = sessionStorage.getItem("inkwell.flash");
      if (!raw) return;
      sessionStorage.removeItem("inkwell.flash");
      var data = JSON.parse(raw);
      setTimeout(function () { toast(data.message, data.kind); }, 250);
    } catch (e) { /* ignore */ }
  }

  window.UI = {
    $: $,
    $$: $$,
    esc: esc,
    avatarHTML: avatarHTML,
    formatDate: formatDate,
    excerpt: excerpt,
    renderMarkdown: renderMarkdown,
    mountHeader: mountHeader,
    setHeaderUser: setHeaderUser,
    toast: toast,
    flash: flash,
    takeFlash: takeFlash
  };
})();
