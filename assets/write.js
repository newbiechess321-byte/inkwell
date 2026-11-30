/* Inkwell — story editor */
(async function () {
  "use strict";

  var Ink = window.Ink;
  var UI = window.UI;
  var $ = UI.$;

  UI.mountHeader("write");
  UI.takeFlash();

  var gate = $("#gate");
  var editor = $("#editor");

  var user = null;
  try {
    user = await Ink.me();
  } catch (err) {
    UI.toast(err.message, "error");
  }
  UI.setHeaderUser(user);

  if (!user) {
    gate.hidden = false;
    var next = "write.html" + location.search;
    $("#gate-signin").href = "auth.html?next=" + encodeURIComponent(next);
    return;
  }

  editor.hidden = false;

  var els = {
    title: $("#story-title"),
    subtitle: $("#story-subtitle"),
    tags: $("#story-tags"),
    body: $("#story-body"),
    preview: $("#story-preview"),
    label: $("#editor-label"),
    publish: $("#publish"),
    draft: $("#save-draft"),
    words: $("#word-count"),
    read: $("#read-time"),
    error: $("#editor-error")
  };

  var idParam = new URLSearchParams(location.search).get("id");
  var currentId = null;
  var isPublished = false;
  var busy = false;
  var dirty = false;
  var leaving = false;

  if (idParam) {
    els.publish.disabled = true;
    els.draft.disabled = true;
    try {
      var existing = await Ink.getArticle(idParam);
      if (existing && existing.authorId === user.id) {
        currentId = existing.id;
        isPublished = existing.published;
        els.title.value = existing.title;
        els.subtitle.value = existing.subtitle || "";
        els.tags.value = existing.tags.join(", ");
        els.body.value = existing.body;
        els.label.textContent = existing.published ? "Editing story" : "Editing draft";
        els.publish.textContent = existing.published ? "Update story" : "Publish story";
        if (existing.published) els.draft.hidden = true;
        document.title = "Editing: " + existing.title + " — Inkwell";
      } else if (existing) {
        UI.toast("You can only edit your own stories.", "error");
        history.replaceState(null, "", "write.html");
      }
    } catch (err) {
      UI.toast(err.message, "error");
    } finally {
      els.publish.disabled = false;
      els.draft.disabled = false;
    }
  }

  /* ---------- helpers ---------- */

  function readForm() {
    return {
      title: els.title.value.trim(),
      subtitle: els.subtitle.value.trim(),
      tags: els.tags.value,
      body: els.body.value.trim()
    };
  }

  function updateCounts() {
    var words = els.body.value.trim().split(/\s+/).filter(Boolean).length;
    els.words.textContent = words + (words === 1 ? " word" : " words");
    els.read.textContent = Ink.readingTime(els.body.value) + " min read";
  }

  function showError(message) {
    els.error.textContent = message;
    els.error.classList.add("is-visible");
  }

  function clearError() {
    els.error.textContent = "";
    els.error.classList.remove("is-visible");
  }

  function validate() {
    var data = readForm();
    if (!data.title) {
      showError("Give your story a title before saving.");
      els.title.focus();
      return null;
    }
    if (data.title.length < 3) {
      showError("Titles need at least 3 characters.");
      els.title.focus();
      return null;
    }
    if (!data.body) {
      showError("Your story is still empty. Write a few sentences first.");
      els.body.focus();
      return null;
    }
    if (data.body.length < 20) {
      showError("Add a little more text — at least a couple of sentences.");
      els.body.focus();
      return null;
    }
    return data;
  }

  function setEditingState(newId) {
    if (!currentId) {
      currentId = newId;
      history.replaceState(null, "", "write.html?id=" + encodeURIComponent(newId));
    }
    if (!isPublished) els.label.textContent = "Editing draft";
  }

  async function saveAsDraft() {
    if (busy) return;
    clearError();
    var data = validate();
    if (!data) return;

    busy = true;
    els.draft.disabled = true;
    els.publish.disabled = true;
    els.draft.textContent = "Saving…";

    try {
      var payload = Object.assign({}, data, { published: false });
      var res = currentId
        ? await Ink.updateArticle(currentId, payload)
        : await Ink.createArticle(payload);
      setEditingState(res.article.id);
      els.publish.textContent = "Publish story";
      dirty = false;
      els.draft.textContent = "Saved";
      setTimeout(function () {
        if (!busy) els.draft.textContent = "Save draft";
      }, 1600);
      UI.toast("Draft saved. Only you can see it.");
    } catch (err) {
      els.draft.textContent = "Save draft";
      showError(err.message);
    } finally {
      busy = false;
      els.draft.disabled = false;
      els.publish.disabled = false;
    }
  }

  async function publish() {
    if (busy) return;
    clearError();
    var data = validate();
    if (!data) return;

    busy = true;
    els.publish.disabled = true;
    els.draft.disabled = true;
    els.publish.textContent = "Publishing…";

    try {
      var payload = Object.assign({}, data, { published: true });
      var res = currentId
        ? await Ink.updateArticle(currentId, payload)
        : await Ink.createArticle(payload);
      dirty = false;
      leaving = true;
      UI.flash(isPublished ? "Story updated." : "Your story is live. Nice work.", "success");
      location.href = "article.html?id=" + encodeURIComponent(res.article.id);
    } catch (err) {
      busy = false;
      els.publish.disabled = false;
      els.draft.disabled = false;
      els.publish.textContent = isPublished ? "Update story" : "Publish story";
      showError(err.message);
    }
  }

  /* ---------- events ---------- */

  els.body.addEventListener("input", function () {
    updateCounts();
    dirty = true;
  });
  [els.title, els.subtitle, els.tags].forEach(function (el) {
    el.addEventListener("input", function () { dirty = true; });
  });

  editor.addEventListener("submit", function (e) {
    e.preventDefault();
    publish();
  });

  els.draft.addEventListener("click", saveAsDraft);

  editor.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      publish();
    }
  });

  UI.$$(".editor-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      var view = tab.getAttribute("data-view");
      UI.$$(".editor-tab").forEach(function (t) {
        var active = t === tab;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", String(active));
      });
      var previewing = view === "preview";
      els.body.hidden = previewing;
      els.preview.hidden = !previewing;
      if (previewing) {
        var title = els.title.value.trim();
        var sub = els.subtitle.value.trim();
        var html = "";
        if (title) html += '<h1 class="article-title" style="font-size:2rem;">' + UI.esc(title) + "</h1>";
        if (sub) html += '<p class="article-sub">' + UI.esc(sub) + "</p>";
        html += els.body.value.trim()
          ? UI.renderMarkdown(els.body.value)
          : '<p class="muted">Nothing to preview yet.</p>';
        els.preview.innerHTML = html;
      }
    });
  });

  window.addEventListener("beforeunload", function (e) {
    if (!dirty || leaving) return;
    e.preventDefault();
    e.returnValue = "";
  });

  updateCounts();
})();
