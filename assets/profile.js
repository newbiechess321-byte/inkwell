/* Inkwell — author profile */
(async function () {
  "use strict";

  var Ink = window.Ink;
  var UI = window.UI;
  var $ = UI.$;

  UI.mountHeader("");
  UI.takeFlash();

  var root = $("#profile-root");
  var me = null;
  try {
    me = await Ink.me();
  } catch (err) {
    UI.toast(err.message, "error");
  }
  UI.setHeaderUser(me);

  var username = new URLSearchParams(location.search).get("u") || (me ? me.username : "");

  if (!username) {
    root.innerHTML =
      '<div class="empty" style="margin-top: 20px;">' +
        "<h3>No writer selected</h3>" +
        "<p>Open a profile from any story, or browse the feed.</p>" +
        '<p style="margin-top: 18px;"><a class="btn btn-primary btn-sm" href="index.html">Back to exploring</a></p>' +
      "</div>";
    return;
  }

  var profile;
  try {
    profile = await Ink.getUser(username);
  } catch (err) {
    profile = null;
  }

  if (!profile) {
    root.innerHTML =
      '<div class="empty" style="margin-top: 20px;">' +
        "<h3>Writer not found</h3>" +
        "<p>We couldn't find a profile with that username.</p>" +
        '<p style="margin-top: 18px;"><a class="btn btn-primary btn-sm" href="index.html">Back to exploring</a></p>' +
      "</div>";
    return;
  }

  var user = profile.user;
  var stats = profile.stats;
  var isSelf = !!me && me.id === user.id;
  document.title = user.name + " (@" + user.username + ") — Inkwell";

  var all = [];
  try {
    all = await Ink.listArticles({ author: user.username, includeDrafts: isSelf });
  } catch (err) {
    UI.toast(err.message, "error");
  }

  var stories = all.filter(function (a) { return a.published; });
  var drafts = isSelf ? all.filter(function (a) { return !a.published; }) : [];

  function cardHTML(a) {
    var tags = a.tags.slice(0, 2).map(function (t) {
      return '<a class="tag" href="index.html?tag=' + encodeURIComponent(t) + '">' + UI.esc(t) + "</a>";
    }).join("");
    return (
      '<article class="card">' +
        '<div class="card-tags">' + (tags || '<span class="tag">story</span>') + "</div>" +
        '<h2 class="card-title"><a class="card-link" href="article.html?id=' + encodeURIComponent(a.id) + '">' + UI.esc(a.title) + "</a></h2>" +
        '<p class="card-excerpt">' + UI.esc(UI.excerpt(a.body, 150)) + "</p>" +
        '<div class="card-foot">' +
          "<span>" + UI.formatDate(a.createdAt) + "</span>" +
          '<span class="meta-dot" aria-hidden="true"></span>' +
          "<span>" + a.readMin + " min read</span>" +
          (a.likeCount ? '<span class="card-likes"><span class="heart">&#9829;</span>' + a.likeCount + "</span>" : "") +
        "</div>" +
      "</article>"
    );
  }

  var editPanel = isSelf
    ? '<details class="profile-edit" style="margin-top:16px;">' +
        '<summary style="cursor:pointer; font-size:.84rem; color:var(--muted);">Edit profile</summary>' +
        '<form class="form" id="profile-form" style="margin-top:14px; max-width:460px;">' +
          '<div class="field"><label for="pf-name">Display name</label>' +
            '<input class="input" id="pf-name" type="text" value="' + UI.esc(user.name) + '" maxlength="60" required></div>' +
          '<div class="field"><label for="pf-bio">Bio</label>' +
            '<textarea class="input" id="pf-bio" rows="3" maxlength="280" placeholder="A sentence about you and what you write.">' + UI.esc(user.bio) + "</textarea></div>" +
          '<p class="form-error" id="pf-error" role="alert"></p>' +
          '<div><button class="btn btn-primary btn-sm" type="submit">Save profile</button></div>' +
        "</form>" +
      "</details>"
    : "";

  root.innerHTML =
    '<header class="profile-head">' +
      UI.avatarHTML(user, { size: "xl" }) +
      '<div style="flex:1; min-width:0;">' +
        '<h1 class="profile-name">' + UI.esc(user.name) + "</h1>" +
        '<div class="handle">@' + UI.esc(user.username) + "</div>" +
        '<p class="profile-bio">' + UI.esc(user.bio || (isSelf ? "Add a short bio so readers know what you write about." : "A writer on Inkwell.")) + "</p>" +
        '<div class="stats">' +
          "<span><b>" + stats.stories + "</b> " + (stats.stories === 1 ? "story" : "stories") + "</span>" +
          '<span class="stat-sep" aria-hidden="true"></span>' +
          "<span><b>" + stats.likes + "</b> " + (stats.likes === 1 ? "like" : "likes") + "</span>" +
          '<span class="stat-sep" aria-hidden="true"></span>' +
          "<span>Joined " + UI.formatDate(user.createdAt) + "</span>" +
        "</div>" +
        (isSelf
          ? '<div style="margin-top:20px; display:flex; gap:10px; flex-wrap:wrap;">' +
              '<a class="btn btn-primary btn-sm" href="write.html">New story</a>' +
              '<a class="btn btn-ghost btn-sm" href="#drafts">Drafts' + (drafts.length ? " (" + drafts.length + ")" : "") + "</a>" +
            "</div>"
          : "") +
        editPanel +
      "</div>" +
    "</header>" +

    '<div class="profile-body">' +
      (stories.length
        ? '<div class="grid">' + stories.map(cardHTML).join("") + "</div>"
        : '<div class="empty"><h3>No published stories yet</h3><p>' +
            (isSelf ? "Your first story is a blank page away." : UI.esc(user.name.split(" ")[0]) + " hasn't published anything here yet.") +
          "</p>" +
          (isSelf ? '<p style="margin-top:18px;"><a class="btn btn-primary btn-sm" href="write.html">Write a story</a></p>' : "") +
          "</div>") +
    "</div>" +

    (isSelf
      ? '<section class="drafts" id="drafts">' +
          '<h2 class="section-title">Your drafts</h2>' +
          (drafts.length
            ? drafts.map(function (a) {
                return '<div class="draft-row">' +
                  '<span class="tag">Draft</span>' +
                  '<span class="draft-title">' + UI.esc(a.title) + "</span>" +
                  '<span class="draft-meta">Edited ' + UI.formatDate(a.updatedAt) + "</span>" +
                  '<a class="btn btn-ghost btn-sm" href="write.html?id=' + encodeURIComponent(a.id) + '">Edit</a>' +
                  '<a class="btn btn-ghost btn-sm" href="article.html?id=' + encodeURIComponent(a.id) + '">Preview</a>' +
                "</div>";
              }).join("")
            : '<p class="muted" style="font-size:.9rem;">No drafts. Anything you save without publishing will appear here.</p>') +
        "</section>"
      : "");

  var form = $("#profile-form");
  if (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var errBox = $("#pf-error");
      var btn = form.querySelector('button[type="submit"]');
      errBox.textContent = "";
      errBox.classList.remove("is-visible");
      btn.disabled = true;
      btn.textContent = "Saving…";

      try {
        await Ink.updateProfile({
          name: $("#pf-name").value,
          bio: $("#pf-bio").value
        });
        UI.flash("Profile updated.", "success");
        location.reload();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.add("is-visible");
        btn.disabled = false;
        btn.textContent = "Save profile";
      }
    });
  }
})();
