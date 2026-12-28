// v58: the saves' mirror. The game keeps its season, bests, readings and settings in this browser's localStorage, which
// belongs to one address in one browser profile: a new port, a new browser or the launcher's own window started empty.
// Where the game is served by its own local server (the dev server, or scripts/serve-dist.mjs), this script, run before
// any of the game's modules, reads the server's mirror (/__podium/profile) and takes every save that is newer there or
// missing here; after that, whatever the game saves is sent on within a second and a half, and once more as the page
// goes. The newer of the two always wins, key by key. On a static host (no such path) it does nothing.
// A plain script on purpose: it must run, synchronously, before the modules read their saves. Tested by
// scripts/tests/v58-play.ts (a fake storage and server).
(function (root) {
  "use strict";
  /** kept in this browser only: the play log and the hand recordings (big, and the server has its own log), this script's own times */
  var SKIP = /^podium\.(playlog\.v1|playtest\.v1|hand-recording\.v1|beat-check\.v[12]|sync\.v1|sync\.kept\.v1)$/;
  var TIMES = "podium.sync.v1", KEPT = "podium.sync.kept.v1", PATH = "/__podium/profile";

  function install(env) {
    var ls = env.storage, proto = env.proto, setItem = proto.setItem, removeItem = proto.removeItem;
    var times = {};
    try { times = JSON.parse(ls.getItem(TIMES) || "{}") || {}; } catch (e) { times = {}; }
    var mine = function (k) { return typeof k === "string" && k.indexOf("podium.") === 0 && !SKIP.test(k); };
    var saveTimes = function () { try { setItem.call(ls, TIMES, JSON.stringify(times)); } catch (e) { /* full or blocked: the times live in this page */ } };

    // ── pull: the mirror's saves that are newer than this browser's (or that it doesn't have)
    var remote = env.get(PATH);
    if (!remote || typeof remote !== "object" || !remote.keys) return null;
    var pulled = 0, kept = {}, nkept = 0, k;
    for (k in remote.keys) {
      if (!Object.prototype.hasOwnProperty.call(remote.keys, k) || !mine(k)) continue;
      var r = remote.keys[k], lt = Number(times[k]) || 0, here = ls.getItem(k);
      if (!r || !(r.t > 0) || !(r.v === null || typeof r.v === "string")) continue;
      // (a save here with no time of its own is older than anything the mirror holds: it was never sent)
      if (r.t <= lt && !(here === null && r.v !== null && lt === 0)) continue;
      // (replaced without ever having been sent: kept aside under KEPT, so no sync loses what a browser held)
      if (here !== null && lt === 0 && here !== r.v) { kept[k] = here; nkept++; }
      try { if (r.v === null) removeItem.call(ls, k); else setItem.call(ls, k, r.v); times[k] = r.t; pulled++; } catch (e) { /* full: left as it is */ }
    }
    if (nkept) {
      try {
        var was = JSON.parse(ls.getItem(KEPT) || "{}") || {};
        for (k in kept) if (!Object.prototype.hasOwnProperty.call(was, k)) was[k] = kept[k];
        setItem.call(ls, KEPT, JSON.stringify(was));
      } catch (e) { /* full: the mirror's values stand */ }
    }
    // ── push: what this browser has that the mirror hasn't (the first visit after v58: everything), then every save as it is made
    var dirty = {}, timer = 0;
    for (var i = 0; i < ls.length; i++) {
      k = ls.key(i);
      if (!mine(k)) continue;
      var have = remote.keys[k];
      if (!have || (Number(times[k]) || 0) > have.t) { if (!times[k]) times[k] = env.now(); dirty[k] = 1; }
    }
    saveTimes();
    var payload = function () {
      var out = {}, n = 0, key;
      for (key in dirty) { out[key] = { v: ls.getItem(key), t: times[key] }; n++; }
      dirty = {};
      return n ? JSON.stringify({ keys: out }) : null;
    };
    /** send what's waiting; what `env.post` returns (a promise in the page) or null when nothing was */
    var flush = function (last) { timer = 0; var p = payload(); return p ? env.post(PATH, p, !!last) : null; };
    var touch = function (key) {
      times[key] = env.now(); dirty[key] = 1; saveTimes();
      if (!timer) timer = env.later(function () { flush(false); }, 1500);
    };
    proto.setItem = function (key, value) { setItem.call(this, key, value); if (this === ls && mine(String(key))) touch(String(key)); };
    proto.removeItem = function (key) { removeItem.call(this, key); if (this === ls && mine(String(key))) touch(String(key)); };
    env.onLeave(function () { flush(true); });
    if (!timer) timer = env.later(function () { flush(false); }, 300);
    return { server: remote.server || {}, pulled: pulled, kept: nkept, flush: flush, waiting: function () { var n = 0, key; for (key in dirty) n++; return n; } };
  }

  // (tests call install with their own storage and server)
  root.__podiumSyncInstall = install;
  if (typeof window === "undefined" || typeof XMLHttpRequest === "undefined") return;
  // only where the game's own server answers: this machine. Not a browser a script drives (the QA's runs set and clear
  // saves of their own; they must never reach the player's)
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || navigator.webdriver || /[?&]nosync\b/.test(location.search)) return;
  try {
    var got = install({
      storage: window.localStorage, proto: Storage.prototype, now: function () { return Date.now(); },
      get: function (path) {
        try { var x = new XMLHttpRequest(); x.open("GET", path, false); x.send(); return x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) { return null; }
      },
      post: function (path, body, last) {
        try {
          if (last && navigator.sendBeacon && navigator.sendBeacon(path, new Blob([body], { type: "text/plain" }))) return null;
          return fetch(path, { method: "POST", body: body, keepalive: body.length < 60000 }).then(function (r) { return r.ok; }, function () { return false; });
        } catch (e) { return null; }
      },
      later: function (f, ms) { return window.setTimeout(f, ms); },
      onLeave: function (f) { window.addEventListener("pagehide", f); },
    });
    if (got) { window.__podiumServer = got.server; window.__podiumSync = got; }
  } catch (e) { /* the game plays on with this browser's own saves */ }
})(typeof window !== "undefined" ? window : globalThis);
