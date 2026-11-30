/* Inkwell — API client.
 * Talks to the Express backend in /server. All calls are async.
 */
(function () {
  "use strict";

  let mePromise = null;

  function offlineMessage() {
    return "Can't reach the Inkwell server. Run `npm start` and open http://localhost:3000";
  }

  async function request(path, options) {
    const opts = Object.assign({ credentials: "same-origin" }, options);
    if (opts.body != null && typeof opts.body !== "string") {
      opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers);
      opts.body = JSON.stringify(opts.body);
    }

    let res;
    try {
      res = await fetch(path, opts);
    } catch (e) {
      throw new Error(offlineMessage());
    }

    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (e) {
        data = null;
      }
    }

    if (!res.ok) {
      const err = new Error((data && data.error) || "Something went wrong. Please try again.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function me() {
    if (!mePromise) {
      mePromise = request("/api/auth/me")
        .then(function (data) { return data.user; })
        .catch(function (err) {
          mePromise = null;
          throw err;
        });
    }
    return mePromise;
  }

  function forgetMe() {
    mePromise = null;
  }

  async function signUp(input) {
    const data = await request("/api/auth/signup", { method: "POST", body: input });
    forgetMe();
    return data;
  }

  async function signIn(identifier, password) {
    const data = await request("/api/auth/login", {
      method: "POST",
      body: { identifier: identifier, password: password }
    });
    forgetMe();
    return data;
  }

  async function signOut() {
    await request("/api/auth/logout", { method: "POST" });
    forgetMe();
  }

  async function updateProfile(patch) {
    return request("/api/users/me", { method: "PATCH", body: patch });
  }

  function articleQuery(opts) {
    const p = new URLSearchParams();
    if (opts.query) p.set("q", opts.query);
    if (opts.tag) p.set("tag", opts.tag);
    if (opts.sort) p.set("sort", opts.sort);
    if (opts.author) p.set("author", opts.author);
    if (opts.includeDrafts) p.set("includeDrafts", "1");
    if (opts.limit) p.set("limit", String(opts.limit));
    const qs = p.toString();
    return "/api/articles" + (qs ? "?" + qs : "");
  }

  async function listArticles(opts) {
    return request(articleQuery(opts || {}));
  }

  async function getArticle(id) {
    if (!id) return null;
    try {
      const data = await request("/api/articles/" + encodeURIComponent(id));
      return data.article;
    } catch (err) {
      if (err.status === 404) return null;
      throw err;
    }
  }

  async function createArticle(input) {
    return request("/api/articles", { method: "POST", body: input });
  }

  async function updateArticle(id, patch) {
    return request("/api/articles/" + encodeURIComponent(id), { method: "PATCH", body: patch });
  }

  async function deleteArticle(id) {
    return request("/api/articles/" + encodeURIComponent(id), { method: "DELETE" });
  }

  async function toggleLike(id) {
    return request("/api/articles/" + encodeURIComponent(id) + "/like", { method: "POST" });
  }

  async function getTags() {
    return request("/api/tags");
  }

  async function getUser(username) {
    return request("/api/users/" + encodeURIComponent(username));
  }

  window.Ink = {
    me: me,
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    updateProfile: updateProfile,
    listArticles: listArticles,
    getArticle: getArticle,
    createArticle: createArticle,
    updateArticle: updateArticle,
    deleteArticle: deleteArticle,
    toggleLike: toggleLike,
    getTags: getTags,
    getUser: getUser,
    readingTime: InkReadingTime
  };

  function InkReadingTime(text) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 220));
  }
})();
