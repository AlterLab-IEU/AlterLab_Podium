// Podium's page. The stage at the top is a film of the game (sixteen bars, 32 beats at 80 a minute) whose speed is yours:
// each beat says where the band should be now and how long the next beat will take.
(() => {
  "use strict";
  const $ = id => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* ── conduct sixteen bars ── */
  const BEAT = 0.75, BEATS = 32, END = BEAT * BEATS;
  const stage = $("stage"), v = $("band"), card = $("card"), say = $("say"), sub = $("sub"), ring = $("ring"), tap = $("tap"), more = $("more"), hand = $("hand");
  const narrow = matchMedia("(max-width: 860px)").matches;
  v.src = narrow ? "stage/ode-narrow.mp4" : "stage/ode.mp4";
  // (the picture behind it is the page's; the film itself comes when a hand comes near the stage, or with the first beat)
  const fetchBand = () => { if (v.preload !== "auto") { v.preload = "auto"; if (v.paused && !v.readyState) v.load(); } };
  for (const e of ["pointerenter", "focusin", "touchstart"]) stage.addEventListener(e, fetchBand, { once: true, passive: true });
  v.addEventListener("playing", () => stage.classList.add("live"));
  const bars = Array.from({ length: BEATS / 2 }, () => $("bars").appendChild(document.createElement("s")));
  let state = "wait", last = 0, period = BEAT, at = 0, step = 1, taps = [], blocked = false, raf = 0, vol = 1;
  // (the loudness kept here: iOS lets no page set a film's volume, and the band went on for ever there)
  const loud = x => { vol = x; v.volume = x; };
  // (read out only when something changes, not at every beat)
  const words = (s, h, p) => { if (state === s && say.textContent === h && sub.textContent === p) return; if (state !== s) $("tell").textContent = `${h}. ${p}`; state = s; card.dataset.state = s; say.textContent = h; sub.textContent = p; };
  const play = () => { const p = v.play(); if (p) p.then(() => { blocked = false; }, () => { blocked = true; }); };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  function beat(x, y, again = false) {
    const now = performance.now() / 1000, gap = now - last;
    if (gap < 0.2) return;
    // (still beating when the last chord came: it's their applause now, not another go)
    if (state === "end" && !again && gap < 1.6) { last = now; return; }
    if (!calm.matches) {
      ring.style.left = `${x ?? stage.clientWidth * 0.6}px`; ring.style.top = `${y ?? stage.clientHeight * 0.45}px`;
      for (const [e, c] of [[ring, "go"], [card, "hit"]]) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }
    }
    if (state === "wait" || state === "end") {
      at = 0; step = 1; period = BEAT; taps = []; v.currentTime = 0; v.playbackRate = 1; loud(1); play();
      more.hidden = true; tap.textContent = "Beat"; hand.src = "art/beat.webp";
      words("play", "They're with you", "Keep beating. Go faster or slower and see.");
    } else {
      const slept = state === "hold" || gap > 2.4;
      if (!slept) { period = clamp(period * 0.4 + gap * 0.6, 0.3, 2); taps.push(gap); step = period < 0.46 ? 0.5 : 1; }
      // where the band is, to the nearest beat you can have meant
      const here = v.currentTime / BEAT, due = at + step;
      at = Math.abs(here - due) < 0.75 ? due : Math.round(here / step) * step;
      if (slept) v.currentTime = at * BEAT;
      loud(1); if (v.paused) play();
      const speed = Math.round(60 / (period / step));
      words("play", `${speed} beats a minute`, speed > 104 ? "That's brisk. They're hanging on." : speed < 58 ? "Nice and broad. Watch the bows." : "Keep beating. Go faster or slower and see.");
    }
    last = now;
    if (!raf) raf = requestAnimationFrame(follow);
  }

  function follow() {
    raf = 0;
    const t = v.currentTime, since = performance.now() / 1000 - last;
    bars.forEach((b, i) => b.style.setProperty("--f", clamp(t / BEAT / 2 - i, 0, 1).toFixed(2)));
    if (state === "play") {
      if (t >= END - 0.06) {
        // the last chord rings by itself
        v.playbackRate = 1; const mean = taps.length > 5 ? Math.round(60 / (taps.reduce((a, b) => a + b, 0) / taps.length / step)) : 0;
        hand.src = "art/ovation.webp"; more.hidden = false; tap.textContent = "Again";
        words("end", "Bravo!", !mean ? "That was you. The whole game is waiting inside." : Math.abs(mean - 80) < 3 ? `You took it at ${mean}, just as Beethoven asked. The whole game is waiting inside.` : `You took it at ${mean}. Beethoven asked for 80. The whole game is waiting inside.`);
      } else {
        const goal = (at + step) * BEAT, left = period - since;
        if (left > 0.04) v.playbackRate = clamp((goal - t) / left, 0.4, 2);
        else {
          // no beat came: they lean on to the next one, then hold
          v.playbackRate = clamp(v.playbackRate * 0.94, 0.4, 2);
          if (t > goal + 0.3 * BEAT || since > period + 1.1) loud(clamp(vol - 0.07, 0, 1));
          if (vol <= 0.03) { v.pause(); words("hold", "They're holding", "Beat again and they go on."); }
        }
      }
      raf = requestAnimationFrame(follow);
    } else if (state === "end" && !v.ended) raf = requestAnimationFrame(follow);
  }

  const at0 = e => { const r = stage.getBoundingClientRect(); beat(e.clientX - r.left, e.clientY - r.top); };
  // (a finger beats as it lifts, and only if it stayed where it was: a swipe over the stage is someone scrolling)
  let finger = null;
  stage.addEventListener("pointerdown", e => {
    if (e.button || e.target.closest("a, button")) return;
    if (e.pointerType === "touch") finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; else at0(e);
  });
  stage.addEventListener("pointerup", e => { const f = finger; finger = null; if (f && f.id === e.pointerId && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 10) at0(e); });
  stage.addEventListener("pointercancel", () => { finger = null; });
  // (a touch only counts as a gesture that may start sound once it lifts)
  stage.addEventListener("pointerup", () => { if (blocked && state === "play") play(); });
  tap.addEventListener("pointerdown", e => { if (!e.button) beat(undefined, undefined, tap.textContent === "Again"); });
  tap.addEventListener("pointerup", () => { if (blocked && state === "play") play(); });
  // (a click with no pointer behind it: a screen reader's, a switch's)
  tap.addEventListener("click", e => { if (e.detail === 0 && e.pointerType === "") beat(undefined, undefined, tap.textContent === "Again"); });
  tap.addEventListener("keydown", e => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); beat(undefined, undefined, e.key === "Enter"); } });
  tap.addEventListener("keyup", e => { if (e.key === " ") e.preventDefault(); });
  v.addEventListener("error", () => { if (state === "wait") return; more.hidden = false; words("hold", "The film did not load", "The game itself is a click away."); });
  let seen = true;
  new IntersectionObserver(es => { seen = es[0].intersectionRatio > 0.35; if (!seen && !v.paused) { v.pause(); if (state === "play") words("hold", "They're holding", "Beat again and they go on."); } }, { threshold: [0, 0.35, 0.6] }).observe(stage);
  addEventListener("keydown", e => {
    if (e.key !== " " || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || !seen || e.target.closest("a, button, input, video, [contenteditable]")) return;
    e.preventDefault(); if (!e.repeat) beat();
  });

  /* ── the film and its halls ── */
  const film = $("film"), halls = [...document.querySelectorAll("#hallist button")], on = halls.map(b => b.dataset.on.split(" ").map(r => r.split("-").map(Number)));
  const show = el => { const r = el.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: r.height > innerHeight * .8 ? "start" : "center", behavior: calm.matches ? "auto" : "smooth" }); };
  for (const b of halls) b.addEventListener("click", () => {
    show(film); const go = () => { film.currentTime = +b.dataset.t + 0.02; film.play(); };
    if (film.readyState) go(); else { film.addEventListener("loadedmetadata", go, { once: true }); film.load(); }
  });
  $("watch").addEventListener("click", e => { e.preventDefault(); show(film); film.play().catch(() => 0); film.focus({ preventScroll: true }); });
  film.addEventListener("timeupdate", () => { const t = film.currentTime, k = film.paused && t === 0 ? -1 : on.findIndex(r => r.some(([a, z]) => t >= a && t < z)); halls.forEach((b, i) => (i === k ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"))); });
  film.addEventListener("play", () => { if (!v.paused) v.pause(); });

  /* ── the hands and the ovation, only while they are on screen ── */
  const held = new Set(), loop = v => new IntersectionObserver(es => { if (es[0].isIntersecting && !held.has(v)) v.play().catch(() => 0); else v.pause(); }, { threshold: 0.15 }).observe(v);
  for (const b of document.querySelectorAll(".still")) { const w = $(b.dataset.for); b.hidden = calm.matches; b.addEventListener("click", () => { if (held.delete(w)) w.play().catch(() => 0); else { held.add(w); w.pause(); } b.textContent = held.has(w) ? "Play" : "Pause"; }); }
  // (the pictures that stand for the films, as they come near)
  const near = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.poster = e.target.dataset.poster; near.unobserve(e.target); } }, { rootMargin: "700px" });
  for (const w of document.querySelectorAll("video[data-poster]")) near.observe(w);
  // (asked for less motion: the ovation stays a picture, and the hands play when you say)
  if (!calm.matches) { loop($("ovation")); loop($("cam")); } else $("cam").controls = true;

  /* ── the programme ── */
  const works = $("works"), esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), NAME = ["", "gentle", "lively", "stormy"];
  works.innerHTML = window.PROGRAMME.map(([who, list]) => `<section class="comp"><h3>${esc(who)}</h3><ul>${list.map(([work, parts]) => `<li><b>${esc(work)}</b> ${parts.map(([p, l]) => `<span data-l="${l}"><i class="dot l${l}" title="${NAME[l]}"></i><span class="sr">${NAME[l]}: </span>${esc(p)}</span>`).join(" ")}</li>`).join("")}</ul></section>`).join("");
  // (six composers to begin with; the rest behind a button, or as soon as a level is asked for)
  const FIRST = 6, all = $("all"); let whole = false, level = "0";
  const list = () => {
    for (const s of works.querySelectorAll("span[data-l]")) s.hidden = level !== "0" && s.dataset.l !== level;
    for (const li of works.querySelectorAll("li")) li.hidden = !li.querySelector("span[data-l]:not([hidden])");
    works.querySelectorAll(".comp").forEach((c, i) => { c.hidden = !c.querySelector("li:not([hidden])") || (!whole && level === "0" && i >= FIRST); });
    all.hidden = whole || level !== "0";
  };
  $("levels").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    for (const o of $("levels").children) o.setAttribute("aria-pressed", String(o === b));
    level = b.dataset.l; list();
  });
  all.firstElementChild.textContent = `Show all ${window.PROGRAMME.length} composers`;
  all.addEventListener("click", () => { whole = true; list(); const c = works.querySelectorAll(".comp h3")[FIRST]; if (c) { c.tabIndex = -1; c.focus(); } });
  list();
})();
