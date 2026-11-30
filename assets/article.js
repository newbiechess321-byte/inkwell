/* Inkwell — single story page */
(async function () {
  "use strict";

  var Ink = window.Ink;
  var UI = window.UI;
  var $ = UI.$;

  UI.mountHeader("");
  UI.takeFlash();

  var root = $("#article-root");
  var id = new URLSearchParams(location.search).get("id");

  var user = null;
  try {
    user = await Ink.me();
  } catch (err) {
    UI.toast(err.message, "error");
  }
  UI.setHeaderUser(user);

  var article = null;
  try {
    article = id ? await Ink.getArticle(id) : null;
  } catch (err) {
    UI.toast(err.message, "error");
  }

  if (!article) {
    root.innerHTML =
      '<div class="empty" style="margin: 20px 0 60px;">' +
        "<h3>Story not found</h3>" +
        "<p>This story may have been removed, or it is a draft that belongs to another writer.</p>" +
        '<p style="margin-top: 18px;"><a class="btn btn-primary btn-sm" href="index.html">Back to exploring</a></p>' +
      "</div>";
    document.title = "Story not found — Inkwell";
    return;
  }

  document.title = article.title + " — Inkwell";
  var isOwner = !!user && user.id === article.authorId;
  var liked = !!article.liked;

  var bylineMeta = [
    "@" + article.author.username,
    UI.formatDate(article.createdAt),
    article.readMin + " min read"
  ].join(" · ");

  var ownerActions = isOwner
    ? '<a class="btn btn-ghost btn-sm" href="write.html?id=' + encodeURIComponent(article.id) + '">Edit</a>' +
      '<button class="btn btn-danger btn-sm" type="button" id="delete-btn">Delete</button>'
    : "";

  var draftBanner = !article.published
    ? '<div class="draft-banner">Draft — only you can see this. Publish it from the editor when it is ready.</div>'
    : "";

  var tags = article.tags.map(function (t) {
    return '<button type="button" class="tag" data-tag="' + UI.esc(t) + '">' + UI.esc(t) + "</button>";
  }).join("");

  root.innerHTML =
    "<article>" +
      '<header class="article-head">' +
        (tags ? '<div class="card-tags">' + tags + "</div>" : "") +
        draftBanner +
        '<h1 class="article-title">' + UI.esc(article.title) + "</h1>" +
        (article.subtitle ? '<p class="article-sub">' + UI.esc(article.subtitle) + "</p>" : "") +
        '<div class="byline">' +
          '<div class="byline-info">' +
            '<a href="profile.html?u=' + encodeURIComponent(article.author.username) + '">' +
              UI.avatarHTML(article.author, { size: "md" }) +
            "</a>" +
            '<div class="byline-text">' +
              '<a class="byline-name" href="profile.html?u=' + encodeURIComponent(article.author.username) + '">' +
                UI.esc(article.author.name) +
              "</a>" +
              '<span class="byline-meta">' + UI.esc(bylineMeta) + "</span>" +
            "</div>" +
          "</div>" +
          '<div class="byline-actions">' +
            '<button class="like-btn' + (liked ? " is-liked" : "") + '" type="button" id="like-btn" aria-pressed="' + liked + '">' +
              '<span class="heart">&#9829;</span><span id="like-count">' + article.likeCount + "</span>" +
            "</button>" +
            ownerActions +
          "</div>" +
        "</div>" +
      "</header>" +

      '<div class="prose">' + UI.renderMarkdown(article.body) + "</div>" +

      '<div class="article-end">' +
        (tags || '<span class="muted" style="font-size:.85rem;">No topics</span>') +
        '<button class="like-btn' + (liked ? " is-liked" : "") + '" type="button" id="like-btn-bottom">' +
          '<span class="heart">&#9829;</span> Appreciate' +
        "</button>" +
      "</div>" +

      '<section class="author-card">' +
        '<a href="profile.html?u=' + encodeURIComponent(article.author.username) + '">' +
          UI.avatarHTML(article.author, { size: "lg" }) +
        "</a>" +
        '<div class="author-card-body">' +
          '<h3><a href="profile.html?u=' + encodeURIComponent(article.author.username) + '">' + UI.esc(article.author.name) + "</a></h3>" +
          '<div class="handle">@' + UI.esc(article.author.username) + "</div>" +
          "<p>" + UI.esc(article.author.bio || "A writer on Inkwell.") + "</p>" +
          '<a class="btn btn-ghost btn-sm" href="profile.html?u=' + encodeURIComponent(article.author.username) + '">More from ' + UI.esc(article.author.name.split(" ")[0]) + "</a>" +
        "</div>" +
      "</section>" +

      '<section class="more" id="more-section"></section>' +
    "</article>";

  /* ---------- related stories ---------- */

  try {
    var others = (await Ink.listArticles({ limit: 8 })).filter(function (a) {
      return a.id !== article.id;
    });
    var sameAuthor = others.filter(function (a) {
      return a.authorId === article.authorId;
    }).slice(0, 3);
    var related = sameAuthor.length ? sameAuthor : others.slice(0, 3);

    if (related.length) {
      var heading = sameAuthor.length
        ? "More from " + article.author.name.split(" ")[0]
        : "Keep reading";
      $("#more-section").innerHTML =
        '<h2 class="section-title">' + UI.esc(heading) + "</h2>" +
        '<div class="more-grid">' +
          related.map(function (a) {
            return '<a class="more-item" href="article.html?id=' + encodeURIComponent(a.id) + '">' +
              "<strong>" + UI.esc(a.title) + "</strong>" +
              "<span>" + UI.esc(a.author.name) + " · " + a.readMin + " min read</span>" +
            "</a>";
          }).join("") +
        "</div>";
    }
  } catch (err) {
    /* related stories are optional; ignore failures */
  }

  /* ---------- interactions ---------- */

  function paintLike(count, isLiked) {
    ["#like-btn", "#like-btn-bottom"].forEach(function (sel) {
      var btn = $(sel);
      if (!btn) return;
      btn.classList.toggle("is-liked", isLiked);
      btn.setAttribute("aria-pressed", String(isLiked));
    });
    var c = $("#like-count");
    if (c) c.textContent = count;
  }

  var liking = false;

  async function handleLike() {
    if (liking) return;
    liking = true;
    try {
      var res = await Ink.toggleLike(article.id);
      liked = res.liked;
      paintLike(res.likeCount, res.liked);
      if (res.liked) UI.toast("Added to your appreciated stories.", "success");
    } catch (err) {
      UI.toast(err.message, "error");
    } finally {
      liking = false;
    }
  }

  var likeTop = $("#like-btn");
  var likeBottom = $("#like-btn-bottom");
  if (likeTop) likeTop.addEventListener("click", handleLike);
  if (likeBottom) likeBottom.addEventListener("click", handleLike);

  root.addEventListener("click", function (e) {
    var tag = e.target.closest(".tag[data-tag]");
    if (tag) location.href = "index.html?tag=" + encodeURIComponent(tag.getAttribute("data-tag"));
  });

  var del = $("#delete-btn");
  if (del) {
    del.addEventListener("click", async function () {
      if (!confirm("Delete this story? This cannot be undone.")) return;
      del.disabled = true;
      try {
        await Ink.deleteArticle(article.id);
        UI.flash("Story deleted.");
        location.href = "index.html";
      } catch (err) {
        del.disabled = false;
        UI.toast(err.message, "error");
      }
    });
  }
})();
