/* Inkwell — home feed */
(async function () {
  "use strict";

  var Ink = window.Ink;
  var UI = window.UI;
  var $ = UI.$;

  UI.mountHeader("explore");
  UI.takeFlash();

  var grid = $("#article-grid");
  var empty = $("#empty-state");
  var emptyTitle = $("#empty-title");
  var emptyMsg = $("#empty-message");
  var emptyCta = $("#empty-cta");
  var chips = $("#tag-filters");
  var sortSelect = $("#sort-select");
  var searchForm = $("#search-form");
  var searchInput = $("#search-input");

  var params = new URLSearchParams(location.search);
  var state = {
    q: params.get("q") || "",
    tag: params.get("tag") || "",
    sort: params.get("sort") || "new"
  };

  searchInput.value = state.q;
  sortSelect.value = state.sort;

  var me = null;
  try {
    me = await Ink.me();
  } catch (err) {
    UI.toast(err.message, "error");
  }
  UI.setHeaderUser(me);

  function syncUrl() {
    var p = new URLSearchParams();
    if (state.q) p.set("q", state.q);
    if (state.tag) p.set("tag", state.tag);
    if (state.sort !== "new") p.set("sort", state.sort);
    var qs = p.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
  }

  var tagCache = null;

  function renderChips() {
    var tags = (tagCache || []).slice(0, 10);
    var html = '<button type="button" class="chip' + (state.tag ? "" : " is-active") + '" data-tag="">All</button>';
    html += tags.map(function (t) {
      return '<button type="button" class="chip' + (state.tag === t.tag ? " is-active" : "") +
        '" data-tag="' + UI.esc(t.tag) + '">' + UI.esc(t.tag) + "</button>";
    }).join("");
    chips.innerHTML = html;
  }

  function cardHTML(a, featured) {
    var tags = a.tags.slice(0, 2).map(function (t) {
      return '<button type="button" class="tag" data-tag="' + UI.esc(t) + '">' + UI.esc(t) + "</button>";
    }).join("");

    return (
      '<article class="card' + (featured ? " card--featured" : "") + '">' +
        '<div class="card-tags">' + (tags || '<span class="tag">story</span>') + "</div>" +
        '<h2 class="card-title"><a class="card-link" href="article.html?id=' + encodeURIComponent(a.id) + '">' +
          UI.esc(a.title) +
        "</a></h2>" +
        '<p class="card-excerpt">' + UI.esc(UI.excerpt(a.body, featured ? 220 : 150)) + "</p>" +
        '<div class="card-foot">' +
          '<a class="author" href="profile.html?u=' + encodeURIComponent(a.author.username) + '">' +
            UI.avatarHTML(a.author, { size: "sm" }) +
            '<span class="author-name">' + UI.esc(a.author.name) + "</span>" +
          "</a>" +
          '<span class="meta-dot" aria-hidden="true"></span>' +
          "<span>" + UI.formatDate(a.createdAt) + "</span>" +
          '<span class="meta-dot" aria-hidden="true"></span>' +
          "<span>" + a.readMin + " min read</span>" +
          (a.likeCount ? '<span class="card-likes"><span class="heart">&#9829;</span>' + a.likeCount + "</span>" : "") +
        "</div>" +
      "</article>"
    );
  }

  var seq = 0;

  async function render() {
    var requestId = ++seq;
    if (!grid.children.length) {
      grid.innerHTML = '<p class="loading">Loading stories…</p>';
    }

    try {
      var tasks = [Ink.listArticles({ query: state.q, tag: state.tag, sort: state.sort })];
      if (!tagCache) tasks.push(Ink.getTags());
      var results = await Promise.all(tasks);
      if (requestId !== seq) return;

      var items = results[0];
      if (results[1]) tagCache = results[1];

      renderChips();

      if (!items.length) {
        grid.innerHTML = "";
        empty.hidden = false;
        var filtered = !!(state.q || state.tag);
        emptyTitle.textContent = filtered ? "No matches found" : "No articles yet";
        emptyMsg.textContent = filtered
          ? "No articles match that search yet. Try a different word or topic."
          : "No articles published yet — be the first to write one!";
        emptyCta.hidden = filtered;
        return;
      }

      empty.hidden = true;
      emptyCta.hidden = true;
      var feature = items.length >= 3;
      grid.innerHTML = items.map(function (a, i) {
        return cardHTML(a, feature && i === 0);
      }).join("");
    } catch (err) {
      if (requestId !== seq) return;
      grid.innerHTML = "";
      empty.hidden = false;
      emptyTitle.textContent = "Something went wrong";
      emptyMsg.textContent = err.message;
      emptyCta.hidden = true;
    }
  }

  function setTag(tag) {
    state.tag = (tag || "").toLowerCase();
    syncUrl();
    render();
  }

  chips.addEventListener("click", function (e) {
    var chip = e.target.closest("[data-tag]");
    if (!chip) return;
    setTag(chip.getAttribute("data-tag"));
  });

  grid.addEventListener("click", function (e) {
    var tag = e.target.closest(".tag[data-tag]");
    if (!tag) return;
    e.preventDefault();
    setTag(tag.getAttribute("data-tag"));
  });

  sortSelect.addEventListener("change", function () {
    state.sort = sortSelect.value;
    syncUrl();
    render();
  });

  var timer;
  searchForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearTimeout(timer);
    state.q = searchInput.value.trim();
    syncUrl();
    render();
  });

  searchInput.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      state.q = searchInput.value.trim();
      syncUrl();
      render();
    }, 200);
  });

  render();
})();
