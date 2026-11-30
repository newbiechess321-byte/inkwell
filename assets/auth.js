/* Inkwell — sign in / sign up */
(async function () {
  "use strict";

  var Ink = window.Ink;
  var UI = window.UI;
  var $ = UI.$;

  UI.mountHeader("");
  UI.takeFlash();

  var params = new URLSearchParams(location.search);
  var next = sanitizeNext(params.get("next"));

  function sanitizeNext(value) {
    if (!value) return "";
    if (/^https?:|^\/\//i.test(value)) return "";
    if (!/^(write|article|profile|index)\.html(\?|#|$)/i.test(value)) return "";
    return value;
  }

  function go() {
    location.href = next || "index.html";
  }

  var user = null;
  try {
    user = await Ink.me();
  } catch (err) {
    UI.toast(err.message, "error");
  }
  UI.setHeaderUser(user);

  /* ---------- already signed in ---------- */

  if (user) {
    var panel = $("#panel");
    $("#auth-title").textContent = "You're already signed in";
    $("#auth-sub").textContent = "Signed in as " + user.name + " (@" + user.username + ").";
    $("#tab-signin").parentElement.hidden = true;
    $("#signin-form").hidden = true;
    $("#signup-form").hidden = true;
    $("#auth-alt").hidden = true;
    var note = $(".demo-note");
    if (note) note.hidden = true;

    var actions = document.createElement("div");
    actions.style.cssText = "display:flex; gap:10px; flex-wrap:wrap;";
    actions.innerHTML =
      '<a class="btn btn-primary" style="flex:1;" href="' + (next || "index.html") + '">Continue</a>' +
      '<button class="btn btn-ghost" type="button" id="signout">Sign out</button>';
    panel.appendChild(actions);

    $("#signout").addEventListener("click", async function () {
      this.disabled = true;
      try {
        await Ink.signOut();
        UI.toast("Signed out.");
        setTimeout(function () { location.reload(); }, 350);
      } catch (err) {
        this.disabled = false;
        UI.toast(err.message, "error");
      }
    });
    return;
  }

  /* ---------- form state ---------- */

  var title = $("#auth-title");
  var sub = $("#auth-sub");
  var tabSignin = $("#tab-signin");
  var tabSignup = $("#tab-signup");
  var formSignin = $("#signin-form");
  var formSignup = $("#signup-form");
  var alt = $("#auth-alt");

  var copy = {
    signin: {
      title: "Welcome back",
      sub: "Sign in to keep reading and writing.",
      alt: 'New to Inkwell? <a href="#signup">Create an account</a>'
    },
    signup: {
      title: "Create your account",
      sub: "A quiet home for your writing. Free, and yours.",
      alt: 'Already have an account? <a href="#signin">Sign in</a>'
    }
  };

  function setMode(mode) {
    var isSignup = mode === "signup";
    title.textContent = copy[mode].title;
    sub.textContent = copy[mode].sub;
    alt.innerHTML = copy[mode].alt;

    tabSignin.classList.toggle("is-active", !isSignup);
    tabSignup.classList.toggle("is-active", isSignup);
    tabSignin.setAttribute("aria-selected", String(!isSignup));
    tabSignup.setAttribute("aria-selected", String(isSignup));

    formSignin.hidden = isSignup;
    formSignup.hidden = !isSignup;

    clearErrors();

    if (location.hash !== "#" + mode) {
      history.replaceState(null, "", location.pathname + location.search + "#" + mode);
    }

    var focusTarget = isSignup ? $("#signup-name") : $("#signin-identifier");
    if (focusTarget && window.innerWidth > 720) focusTarget.focus({ preventScroll: true });
  }

  function errorBox(el, message) {
    if (!message) {
      el.textContent = "";
      el.classList.remove("is-visible");
      return;
    }
    el.textContent = message;
    el.classList.add("is-visible");
  }

  function clearErrors() {
    errorBox($("#signin-error"));
    errorBox($("#signup-error"));
  }

  /* ---------- events ---------- */

  tabSignin.addEventListener("click", function () { setMode("signin"); });
  tabSignup.addEventListener("click", function () { setMode("signup"); });

  alt.addEventListener("click", function (e) {
    var link = e.target.closest("a");
    if (!link) return;
    e.preventDefault();
    setMode(link.getAttribute("href") === "#signup" ? "signup" : "signin");
  });

  formSignin.addEventListener("submit", async function (e) {
    e.preventDefault();
    var box = $("#signin-error");
    var btn = formSignin.querySelector('button[type="submit"]');
    errorBox(box, "");
    btn.disabled = true;
    btn.textContent = "Signing in…";

    try {
      var res = await Ink.signIn(
        $("#signin-identifier").value,
        $("#signin-password").value
      );
      UI.flash("Welcome back, " + res.user.name.split(" ")[0] + ".", "success");
      go();
    } catch (err) {
      errorBox(box, err.message);
      btn.disabled = false;
      btn.textContent = "Sign in";
    }
  });

  formSignup.addEventListener("submit", async function (e) {
    e.preventDefault();
    var box = $("#signup-error");
    var btn = formSignup.querySelector('button[type="submit"]');
    errorBox(box, "");
    btn.disabled = true;
    btn.textContent = "Creating account…";

    try {
      var res = await Ink.signUp({
        name: $("#signup-name").value,
        username: $("#signup-username").value,
        email: $("#signup-email").value,
        password: $("#signup-password").value
      });
      UI.flash("Welcome to Inkwell, " + res.user.name.split(" ")[0] + ". Start your first story.", "success");
      go();
    } catch (err) {
      errorBox(box, err.message);
      btn.disabled = false;
      btn.textContent = "Create account";
    }
  });

  [formSignin, formSignup].forEach(function (form) {
    form.addEventListener("input", function () {
      var box = form.querySelector(".form-error");
      if (box && box.classList.contains("is-visible")) errorBox(box);
    });
  });

  setMode(location.hash === "#signup" ? "signup" : "signin");
})();
