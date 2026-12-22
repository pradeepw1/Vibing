// World wine map. Plain browser JavaScript, no libraries.
// Data lives in wines.js, country outlines in map-data.js.
(() => {
  "use strict";

  const WORLD = window.WORLD;
  const WINES = window.WINES;

  // ---------- words used across the page ----------

  const TASTES = {
    sweet: { label: "Sweetness", short: "Sweet", hue: 65, low: "Dry", high: "Very sweet", lo: "Dry", hi: "Sweet" },
    bitter: { label: "Bitterness", short: "Bitter", hue: 120, low: "Smooth", high: "Very bitter", lo: "Smooth", hi: "Bitter" },
    acid: { label: "Tartness", short: "Tart", hue: 200, low: "Soft", high: "Very tart", lo: "Soft", hi: "Tart" },
    tannin: { label: "Tannin", short: "Tannin", hue: 315, low: "None", high: "Very grippy", lo: "Silky", hi: "Grippy" },
    body: { label: "Body", short: "Body", hue: 20, low: "Light", high: "Full", lo: "Light", hi: "Full" },
    fruit: { label: "Fruitiness", short: "Fruit", hue: 355, low: "Shy", high: "Very fruity", lo: "Savory", hi: "Fruity" },
    alcohol: { label: "Alcohol", short: "Alcohol", hue: 265, low: "5%", high: "21%", lo: "Low alcohol", hi: "Strong" },
  };
  const PROFILE = ["sweet", "bitter", "acid", "tannin", "body", "fruit"];
  const EVERY_TASTE = [...PROFILE, "alcohol"];

  const TYPES = { red: "Red", white: "White", rose: "Rosé", orange: "Orange", sparkling: "Sparkling", dessert: "Dessert", fortified: "Fortified" };
  const FAMILIES = { red: "Red wines", white: "White, rosé and orange", other: "Sparkling, dessert and fortified" };

  const SWEET_STEPS = [
    { name: "Dry", below: 9 },
    { name: "Off-dry", below: 18 },
    { name: "Medium", below: 45 },
    { name: "Sweet", below: 120 },
    { name: "Very sweet", below: Infinity },
  ];

  const CHIPS = [
    { id: "all", label: "All wines", test: () => true },
    { id: "dry", label: "Dry", taste: "sweet", t: 0.05, test: (w) => w.step === 0 },
    { id: "medium", label: "A little sweet", taste: "sweet", t: 0.4, test: (w) => w.step === 1 || w.step === 2 },
    { id: "sweet", label: "Sweet", taste: "sweet", t: 0.85, test: (w) => w.step >= 3 },
    { id: "bitter", label: "Bitter", taste: "bitter", t: 0.7, test: (w) => w.bitter >= 6 },
    { id: "tart", label: "Tart", taste: "acid", t: 0.6, test: (w) => w.acid >= 8 },
    { id: "tannic", label: "Tannic", taste: "tannin", t: 0.7, test: (w) => w.tannin >= 7 },
    { id: "bold", label: "Bold", taste: "body", t: 0.8, test: (w) => w.body >= 8 },
    { id: "light", label: "Light", taste: "body", t: 0.1, test: (w) => w.body <= 3 },
    { id: "fruity", label: "Fruity", taste: "fruit", t: 0.6, test: (w) => w.fruit >= 8 },
  ];

  // Order matters: each family keeps the same color (--w1 to --w8).
  const FLAVORS = [
    { name: "Earth and mineral", short: "Earth", notes: ["wet stone", "flint", "salt", "earth", "mushroom", "truffle", "smoke", "tar", "petrol"] },
    { name: "Oak, nuts and honey", short: "Oak and honey", notes: ["vanilla", "cedar", "toast", "coffee", "chocolate", "leather", "tobacco", "honey", "caramel", "marmalade", "molasses", "butter", "brioche", "bread dough", "almond", "walnut"] },
    { name: "Herbs and greens", short: "Herbs", notes: ["grass", "herbs", "mint", "bell pepper", "tomato leaf", "olive", "tea", "pine"] },
    { name: "Citrus and yellow fruit", short: "Yellow fruit", notes: ["lemon", "lime", "grapefruit", "orange peel", "yuzu", "green apple", "baked apple", "pear", "peach", "apricot", "melon", "quince", "passion fruit", "lychee", "pineapple"] },
    { name: "Flowers", short: "Floral", notes: ["rose", "violet", "orange blossom", "white flowers"] },
    { name: "Spice", short: "Spice", notes: ["black pepper", "white pepper", "ginger", "clove", "licorice", "saffron"] },
    { name: "Dark and dried fruit", short: "Dark fruit", notes: ["blackberry", "blackcurrant", "plum", "raisin", "fig", "date", "dried apricot"] },
    { name: "Red fruit", short: "Red", notes: ["strawberry", "raspberry", "cherry", "sour cherry", "red currant"] },
  ];

  // Country names as the map file spells them, where they differ.
  const MAP_NAMES = { "United States": "United States of America", England: "United Kingdom" };

  // [west, south, east, north]
  const REGIONS = {
    World: null,
    Europe: [-19, 31, 47, 55],
    "North America": [-126, 27, -70, 50],
    "South America": [-74, -40, -46, -24],
    "South Africa": [16, -36, 23, -31],
    "Asia and Middle East": [28, 14, 142, 46],
    "Australia and NZ": [134, -47, 177, -29],
  };

  // ---------- small helpers ----------

  const $ = (selector) => document.querySelector(selector);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const average = (items, key) => items.reduce((sum, w) => sum + w[key], 0) / items.length;
  const fmt = (v) => String(Math.round(v * 10) / 10);
  const span = ([a, b]) => (a === b ? String(a) : `${a}–${b}`);
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const plain = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  function setAttrs(node, attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "text") node.textContent = value;
      else if (key === "vars") for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? "" : value);
    }
    return node;
  }
  function el(tag, attrs = {}, ...kids) {
    const node = setAttrs(document.createElement(tag), attrs);
    node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
    return node;
  }
  function svg(tag, attrs = {}, ...kids) {
    const node = setAttrs(document.createElementNS("http://www.w3.org/2000/svg", tag), attrs);
    node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
    return node;
  }
  const ramp = (taste, value) => ({ "--h": TASTES[taste].hue, "--t": (clamp(value, 0, 10) / 10).toFixed(3) });
  // which text color to put on a ramp color of this strength
  const inkFor = (value) => (value > 4.5 ? "ink-c" : value > 3 ? "ink-b" : "ink-a");

  // ---------- prepare the data ----------

  function sweetScore(sugar) {
    // 0 to 10, with each of the five sweetness steps taking a fifth of the scale
    const points = [[0, 0], [9, 2], [18, 4], [45, 6], [120, 8], [300, 10]];
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      if (sugar <= x1) return y0 + ((sugar - x0) / (x1 - x0)) * (y1 - y0);
    }
    return 10;
  }

  function project(lon, lat) {
    // Natural Earth I, the same formula build_map.py uses for the outlines
    const lam = (lon * Math.PI) / 180;
    const phi = (lat * Math.PI) / 180;
    const p2 = phi * phi;
    const p4 = p2 * p2;
    const x = lam * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
    const y = phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
    return [(x + WORLD.xMax) * WORLD.scale, (WORLD.yTop - y) * WORLD.scale];
  }

  for (const w of WINES) {
    w.sugar = (w.rs[0] + w.rs[1]) / 2;
    w.sweet = Math.round(sweetScore(w.sugar) * 10) / 10;
    w.step = SWEET_STEPS.findIndex((s) => w.sugar < s.below);
    w.abvMid = (w.abv[0] + w.abv[1]) / 2;
    w.alcohol = clamp((w.abvMid - 5) / 1.6, 0, 10);
    w.family = w.type === "red" ? "red" : ["white", "rose", "orange"].includes(w.type) ? "white" : "other";
    w.xy = project(w.lon, w.lat);
    w.search = plain([w.name, w.region, w.country, TYPES[w.type], SWEET_STEPS[w.step].name, ...w.grapes, ...w.notes, ...w.food].join(" "));
  }
  const BY_ID = new Map(WINES.map((w) => [w.id, w]));
  const COUNTRIES = [...new Set(WINES.map((w) => w.country))].sort();

  // ---------- state and filtering ----------

  const defaults = () => ({
    taste: "all", type: "all", country: "all", query: "", note: null,
    colorBy: "sweet", view: "dots", selected: "amarone",
    compare: ["chablis", "amarone", "tokaji"],
    x: "sweet", y: "bitter",
    finder: {
      sweet: { v: 1, on: true }, bitter: { v: 6, on: true }, acid: { v: 5, on: false },
      tannin: { v: 5, on: false }, body: { v: 7, on: true }, fruit: { v: 7, on: false },
    },
    sort: { key: "sweet", dir: -1 },
  });
  let state = defaults();

  function passes(w, skip) {
    // "skip" leaves one filter out, so a chart can still show its other choices
    return (
      CHIPS.find((c) => c.id === state.taste).test(w) &&
      (skip === "type" || state.type === "all" || w.type === state.type) &&
      (skip === "country" || state.country === "all" || w.country === state.country) &&
      (skip === "note" || !state.note || w.notes.includes(state.note)) &&
      plain(state.query).split(/\s+/).every((word) => !word || w.search.includes(word))
    );
  }
  const visible = (skip) => WINES.filter((w) => passes(w, skip));
  const nothing = () => el("p", { class: "empty", text: "No wines match these filters. Select Reset to start over." });

  // ---------- tooltip ----------

  const tip = $("#tip");
  function showTip(title, lines, x, y) {
    tip.replaceChildren(el("strong", { text: title }), ...lines.map((text) => el("span", { text })));
    tip.hidden = false;
    const box = tip.getBoundingClientRect();
    const left = x + 14 + box.width > window.innerWidth - 8 ? x - box.width - 14 : x + 14;
    const top = y + 14 + box.height > window.innerHeight - 8 ? y - box.height - 14 : y + 14;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  }
  const hideTip = () => { tip.hidden = true; };
  function withTip(node, describe) {
    node.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "touch") showTip(...describe(), e.clientX, e.clientY);
    });
    node.addEventListener("pointerleave", hideTip);
    node.addEventListener("focus", () => {
      if (!node.matches(":focus-visible")) return;
      const box = node.getBoundingClientRect();
      showTip(...describe(), box.right, box.bottom);
    });
    node.addEventListener("blur", hideTip);
    return node;
  }
  window.addEventListener("scroll", hideTip, { passive: true, capture: true });

  const wineTip = (w) => [w.name, [
    `${w.region}, ${w.country}`,
    `${SWEET_STEPS[w.step].name}, ${span(w.rs)} g/L of sugar`,
    `Bitter ${w.bitter}, tart ${w.acid}, tannin ${w.tannin}, body ${w.body}`,
  ]];

  function pressable(node, action) {
    node.setAttribute("tabindex", "0");
    node.setAttribute("role", "button");
    node.addEventListener("click", action);
    node.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        action(e);
      }
    });
    return node;
  }

  // ---------- map ----------

  const world = $("#world");
  const map = { view: { cx: WORLD.width / 2, cy: WORLD.height / 2, w: WORLD.width }, pw: 900, ph: 560, anim: 0, list: [] };
  const landLayer = svg("g");
  const lineLayer = svg("g");
  const markLayer = svg("g");
  world.append(landLayer, lineLayer, markLayer);

  const countryPaths = new Map();
  for (const [name, d] of WORLD.countries) {
    const path = svg("path", { d, class: "land", "fill-rule": "evenodd" });
    countryPaths.set(name, path);
    landLayer.append(path);
  }
  const pathFor = (country) => countryPaths.get(MAP_NAMES[country] || country);

  for (const country of COUNTRIES) {
    const path = pathFor(country);
    path.classList.add("has-wine");
    withTip(path, () => {
      const mine = visible("country").filter((w) => w.country === country);
      if (!mine.length) return [country, ["No wines match the filters"]];
      return [country, [plural(mine.length, "wine"), averageText(mine, state.colorBy), "Select to zoom in"]];
    });
    path.addEventListener("click", () => {
      const all = WINES.filter((w) => w.country === country);
      if (state.view === "countries") setState({ country: state.country === country ? "all" : country });
      flyTo(fitPoints(all.map((w) => w.xy), WORLD.width / 14, 1.5));
    });
  }

  function averageText(items, taste) {
    if (taste === "alcohol") return `Average alcohol ${average(items, "abvMid").toFixed(1)}%`;
    return `Average ${TASTES[taste].label.toLowerCase()} ${fmt(average(items, taste))} of 10`;
  }

  function measure() {
    const box = world.getBoundingClientRect();
    map.pw = box.width || 900;
    map.ph = box.height || 560;
  }
  const widest = () => Math.max(WORLD.width, (WORLD.height * map.pw) / map.ph);

  function clampView(view) {
    view.w = clamp(view.w, WORLD.width / 45, widest());
    const h = (view.w * map.ph) / map.pw;
    view.cx = view.w >= WORLD.width ? WORLD.width / 2 : clamp(view.cx, view.w / 2, WORLD.width - view.w / 2);
    view.cy = h >= WORLD.height ? WORLD.height / 2 : clamp(view.cy, h / 2, WORLD.height - h / 2);
    return view;
  }

  function applyView(zoomChanged) {
    const { cx, cy, w } = clampView(map.view);
    const h = (w * map.ph) / map.pw;
    world.setAttribute("viewBox", `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
    // at world size a finger swipe should still scroll the page
    world.style.touchAction = w > widest() * 0.92 ? "pan-y" : "none";
    if (zoomChanged) drawMarkers();
  }

  function zoomAt(factor, clientX, clientY) {
    cancelAnimationFrame(map.anim);
    const box = world.getBoundingClientRect();
    const fx = clientX === undefined ? 0.5 : (clientX - box.left) / box.width;
    const fy = clientY === undefined ? 0.5 : (clientY - box.top) / box.height;
    const { cx, cy, w } = map.view;
    const h = (w * map.ph) / map.pw;
    const px = cx + (fx - 0.5) * w;
    const py = cy + (fy - 0.5) * h;
    const next = clamp(w / factor, WORLD.width / 45, widest());
    map.view = { w: next, cx: px - (fx - 0.5) * next, cy: py - (fy - 0.5) * ((next * map.ph) / map.pw) };
    applyView(true);
  }

  function flyTo(target) {
    cancelAnimationFrame(map.anim);
    const to = clampView({ ...target });
    const from = { ...map.view };
    if (calm.matches || document.hidden) {
      map.view = to;
      applyView(true);
      return;
    }
    const began = performance.now();
    const step = (now) => {
      const t = clamp((now - began) / 550, 0, 1);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      map.view = { w: from.w * (to.w / from.w) ** e, cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e };
      applyView(true);
      if (t < 1) map.anim = requestAnimationFrame(step);
    };
    map.anim = requestAnimationFrame(step);
  }

  function fitPoints(points, minWidth = WORLD.width / 16, pad = 1.35) {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: Math.max(minWidth, (x1 - x0) * pad, ((y1 - y0) * pad * map.pw) / map.ph) };
  }
  const worldView = () => ({ cx: WORLD.width / 2, cy: WORLD.height / 2, w: widest() });

  function regionView(box) {
    if (!box) return worldView();
    const [west, south, east, north] = box;
    const points = [];
    for (const lon of [west, (west + east) / 2, east]) for (const lat of [south, (south + north) / 2, north]) points.push(project(lon, lat));
    return fitPoints(points, 0, 1.04);
  }

  // Push circles apart until none overlap. Each point has a radius r in pixels.
  function spread(points, rounds = 90) {
    for (let round = 0; round < rounds; round++) {
      let moved = false;
      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
          const a = points[i];
          const b = points[j];
          const gap = a.r + b.r + 1;
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          if (d >= gap) continue;
          if (d < 0.01) {
            dx = Math.cos(i * 2.4 + j);
            dy = Math.sin(i * 2.4 + j);
            d = 1;
          }
          const push = (gap - d) / 2 + 0.05;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
          moved = true;
        }
      }
      if (!moved) break;
      if (round < rounds * 0.6) {
        for (const p of points) {
          p.x += (p.ax - p.x) * 0.03;
          p.y += (p.ay - p.y) * 0.03;
        }
      }
    }
    return points;
  }

  // Wines that would sit on top of each other share one numbered circle. Zoomed out
  // they are grouped widely, zoomed in only when they really overlap.
  function markerGroups(list) {
    const unit = map.view.w / map.pw; // map units in one screen pixel
    const zoom = WORLD.width / map.view.w;
    const reach = zoom < 4 ? 24 : zoom < 20 ? 12 : 0;
    const groups = [];
    for (const w of list) {
      const x = w.xy[0] / unit;
      const y = w.xy[1] / unit;
      const alone = zoom >= 4 && w.id === state.selected; // the chosen wine keeps its own dot
      const near = !alone && groups.find((g) => !g.alone && Math.hypot(g.ax - x, g.ay - y) < reach);
      if (!near) {
        groups.push({ x, y, ax: x, ay: y, items: [w], alone });
        continue;
      }
      near.items.push(w);
      near.ax += (x - near.ax) / near.items.length;
      near.ay += (y - near.ay) / near.items.length;
      Object.assign(near, { x: near.ax, y: near.ay });
    }
    for (const g of groups) g.r = g.items.length > 1 ? 12 : 7.5;
    return spread(groups);
  }

  function drawMarkers() {
    const hadFocus = markLayer.contains(document.activeElement) && document.activeElement.dataset.id;
    markLayer.replaceChildren();
    lineLayer.replaceChildren();
    if (state.view !== "dots") return;
    const unit = map.view.w / map.pw;
    const taste = state.colorBy;
    for (const g of markerGroups(map.list)) {
      const x = g.x * unit;
      const y = g.y * unit;
      const n = g.items.length;
      const value = average(g.items, taste);
      const chosen = g.items.some((w) => w.id === state.selected);
      if (n === 1 && Math.hypot(g.x - g.ax, g.y - g.ay) > 8) {
        lineLayer.append(svg("line", { class: "leader", x1: g.ax * unit, y1: g.ay * unit, x2: x, y2: y }));
        lineLayer.append(svg("circle", { class: "anchor", cx: g.ax * unit, cy: g.ay * unit, r: 2 * unit }));
      }
      const mark = svg("g", { class: "mark", transform: `translate(${x} ${y}) scale(${unit})`, "data-id": g.items[0].id });
      mark.append(svg("circle", { class: "hit", r: n > 1 ? 14 : 11 }));
      if (chosen) mark.append(svg("circle", { class: "halo", r: n > 1 ? 14.5 : 11 }));
      mark.append(svg("circle", { class: "dot ramp", r: n > 1 ? 11 : 7, vars: ramp(taste, value) }));
      if (n > 1) mark.append(svg("text", { class: `num ${inkFor(value)}`, dy: "0.36em", text: n }));
      if (n > 1) {
        mark.setAttribute("aria-label", `${n} wines close together. Zoom in.`);
        pressable(mark, () => {
          const fit = fitPoints(g.items.map((w) => w.xy), 0, 1.7);
          flyTo({ ...fit, w: clamp(fit.w, WORLD.width / 30, map.view.w / 2.2) }); // always zoom further in
        });
        withTip(mark, () => [`${n} wines`, [...g.items.slice(0, 6).map((w) => w.name), ...(n > 6 ? [`and ${n - 6} more`] : []), "Select to zoom in"]]);
      } else {
        const w = g.items[0];
        mark.setAttribute("aria-label", `${w.name}, ${w.country}`);
        pressable(mark, () => select(w.id));
        withTip(mark, () => wineTip(w));
      }
      // draw the chosen wine last so it sits on top
      markLayer.append(mark);
      if (hadFocus === g.items[0].id) mark.focus({ preventScroll: true });
    }
    const halo = markLayer.querySelector(".halo");
    if (halo) markLayer.append(halo.parentNode);
  }

  function renderMap(list) {
    map.list = list;
    const choropleth = state.view === "countries";
    for (const country of COUNTRIES) {
      const path = pathFor(country);
      const mine = list.filter((w) => w.country === country);
      path.classList.toggle("ramp", choropleth && mine.length > 0);
      path.classList.toggle("picked", state.country === country);
      if (mine.length) for (const [k, v] of Object.entries(ramp(state.colorBy, average(mine, state.colorBy)))) path.style.setProperty(k, v);
    }
    const t = TASTES[state.colorBy];
    $("#legend").setAttribute("aria-label", `${choropleth ? "Average " : ""}${t.label}, from ${t.low} to ${t.high}`);
    $("#legend").replaceChildren(
      el("span", { text: t.low }),
      el("span", { class: "ramp-bar", vars: { "--h": t.hue } }),
      el("span", { text: t.high }),
    );
    drawMarkers();
  }

  function setupMapControls() {
    const pointers = new Map();
    let drag = null;
    let hintTimer = 0;

    world.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      cancelAnimationFrame(map.anim);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      drag = { x: e.clientX, y: e.clientY, moved: false };
    });
    world.addEventListener("pointermove", (e) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const now = { x: e.clientX, y: e.clientY };
      if (pointers.size === 1) {
        if (!drag.moved && Math.hypot(now.x - drag.x, now.y - drag.y) < 6) return;
        if (!drag.moved) {
          drag.moved = true;
          world.setPointerCapture(e.pointerId); // also stops the drag from counting as a click
          hideTip();
        }
        map.view.cx -= ((now.x - last.x) * map.view.w) / map.pw;
        map.view.cy -= ((now.y - last.y) * map.view.w) / map.pw;
        applyView(false);
      } else if (pointers.size === 2) {
        const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
        const before = Math.hypot(last.x - other.x, last.y - other.y);
        const after = Math.hypot(now.x - other.x, now.y - other.y);
        drag.moved = true;
        if (before > 0 && after > 0) zoomAt(after / before, (now.x + other.x) / 2, (now.y + other.y) / 2);
      }
      pointers.set(e.pointerId, now);
    });
    const lift = (e) => pointers.delete(e.pointerId);
    world.addEventListener("pointerup", lift);
    world.addEventListener("pointercancel", lift);
    world.addEventListener("pointerleave", (e) => {
      if (!world.hasPointerCapture(e.pointerId)) pointers.delete(e.pointerId);
    });

    world.addEventListener("wheel", (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomAt(Math.exp(-clamp(e.deltaY, -50, 50) * 0.008), e.clientX, e.clientY);
        return;
      }
      $("#hint").hidden = false;
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => { $("#hint").hidden = true; }, 1400);
    }, { passive: false });

    world.addEventListener("dblclick", (e) => zoomAt(2, e.clientX, e.clientY));
    world.addEventListener("keydown", (e) => {
      if (e.target !== world) return;
      const step = map.view.w * 0.12;
      const pan = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (pan) {
        map.view.cx += pan[0];
        map.view.cy += pan[1];
        applyView(false);
      } else if (e.key === "+" || e.key === "=") zoomAt(1.6);
      else if (e.key === "-") zoomAt(1 / 1.6);
      else return;
      e.preventDefault();
    });

    $("#zin").addEventListener("click", () => zoomAt(1.7));
    $("#zout").addEventListener("click", () => zoomAt(1 / 1.7));
    for (const [name, box] of Object.entries(REGIONS)) {
      $("#regions").append(el("button", { type: "button", text: name, onclick: () => flyTo(regionView(box)) }));
    }
    for (const button of document.querySelectorAll("[data-view]")) {
      button.addEventListener("click", () => setState({ view: button.dataset.view }));
    }
  }

  // ---------- radar chart ----------

  function radar(series, { size = 150, labels = true, values = false } = {}) {
    const r = size / 2;
    const padX = labels ? (values ? 70 : 48) : 6;
    const padY = labels ? 24 : 6;
    const width = size + padX * 2;
    const height = size + padY * 2;
    const [cx, cy] = [width / 2, height / 2];
    const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / PROFILE.length;
    const at = (i, v) => [cx + (Math.cos(angle(i)) * r * v) / 10, cy + (Math.sin(angle(i)) * r * v) / 10];
    const ring = (level) => PROFILE.map((_, i) => at(i, level).join(",")).join(" ");
    const summary = series.map((s) => `${s.name}: ${PROFILE.map((k, i) => `${TASTES[k].short} ${fmt(s.values[i])}`).join(", ")}`).join(". ");
    const root = svg("svg", { class: "radar", viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": summary, style: `max-width:${width * 1.25}px` });
    for (const level of [2.5, 5, 7.5, 10]) root.append(svg("polygon", { class: "grid", points: ring(level) }));
    PROFILE.forEach((_, i) => {
      const [x, y] = at(i, 10);
      root.append(svg("line", { class: "grid", x1: cx, y1: cy, x2: x, y2: y }));
    });
    for (const s of series) {
      root.append(svg("polygon", { class: "shape", points: s.values.map((v, i) => at(i, v).join(",")).join(" "), vars: { "--series": s.color } }));
      s.values.forEach((v, i) => {
        const [x, y] = at(i, v);
        root.append(svg("circle", { class: "vertex", cx: x, cy: y, r: 3.5, vars: { "--series": s.color } }));
      });
    }
    if (labels) {
      PROFILE.forEach((k, i) => {
        const a = angle(i);
        const flat = Math.abs(Math.cos(a)) < 0.2;
        const text = svg("text", {
          class: "axis",
          x: cx + Math.cos(a) * (r + 10),
          y: cy + Math.sin(a) * (r + 10),
          dy: flat ? (Math.sin(a) < 0 ? "-0.1em" : "0.8em") : "0.35em",
          "text-anchor": flat ? "middle" : Math.cos(a) > 0 ? "start" : "end",
          text: TASTES[k].short,
        });
        if (values) text.append(svg("tspan", { class: "val", text: ` ${fmt(series[0].values[i])}` }));
        root.append(text);
      });
    }
    return root;
  }

  // ---------- selected wine ----------

  function sugarInAGlass(w) {
    const cubes = (w.sugar * 0.15) / 4; // a 150 ml glass, about 4 g of sugar in a cube
    if (cubes < 0.5) return "almost no sugar in a glass";
    return `about ${plural(Math.round(cubes), "sugar cube")} in a glass`;
  }

  function sweetMeter(w) {
    return el("div", {},
      el("div", { class: "meter", role: "img", "aria-label": `Sweetness: ${SWEET_STEPS[w.step].name}` },
        el("div", { class: "steps" }, [1, 3, 5, 7, 9].map((v) => el("span", { class: "ramp-bg", vars: ramp("sweet", v) }))),
        el("span", { class: "pin", vars: { left: `${clamp(w.sweet * 10, 2, 98)}%` } }),
        el("div", { class: "words" }, SWEET_STEPS.map((s, i) => el("span", { class: i === w.step && "on", text: s.name }))),
      ),
      el("p", { class: "small", text: `${span(w.rs)} g/L of sugar, ${sugarInAGlass(w)}.` }),
    );
  }

  const similar = (w) => WINES.filter((o) => o !== w)
    .map((o) => ({ o, d: PROFILE.reduce((sum, k) => sum + (o[k] - w[k]) ** 2, 0) + (o.family === w.family ? 0 : 4) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((s) => s.o);

  function renderDetail() {
    const w = BY_ID.get(state.selected) || WINES[0];
    const comparing = state.compare.includes(w.id);
    const tag = (text, onclick, pressed) => el("button", { type: "button", class: "tag", text, onclick, "aria-pressed": pressed });
    $("#detail").replaceChildren(
      el("p", { class: "where", text: `${w.region}, ${w.country}` }),
      el("h2", { text: w.name }),
      el("p", { class: "about", text: w.about }),
      el("div", { class: "pills" },
        el("span", { class: "pill", text: `${TYPES[w.type]} wine` }),
        el("span", { class: `pill ramp-bg ${inkFor(w.sweet)}`, vars: ramp("sweet", w.sweet), text: SWEET_STEPS[w.step].name }),
        el("span", { class: "pill", text: `${span(w.abv)}% alcohol` }),
      ),
      sweetMeter(w),
      radar([{ name: w.name, color: "var(--accent)", values: PROFILE.map((k) => w[k]) }], { size: 140, values: true }),
      el("dl", { class: "facts" },
        el("dt", { text: w.grapes.length > 1 ? "Grapes" : "Grape" }), el("dd", { text: w.grapes.join(", ") }),
        el("dt", { text: "Tastes of" }),
        el("dd", { class: "tags" }, w.notes.map((n) => tag(n, () => setState({ note: state.note === n ? null : n }), String(state.note === n)))),
        el("dt", { text: "Goes with" }), el("dd", { text: w.food.join(", ") }),
      ),
      el("div", { class: "actions" },
        el("button", { type: "button", class: "btn", text: "Show on map", onclick: () => showOnMap(w) }),
        el("button", { type: "button", class: "btn ghost", text: comparing ? "Remove from compare" : "Add to compare", onclick: () => toggleCompare(w.id) }),
      ),
      el("div", {},
        el("h3", { text: "Tastes similar" }),
        el("div", { class: "tags" }, similar(w).map((o) => tag(o.name, () => select(o.id)))),
      ),
    );
  }

  function showOnMap(w) {
    if (state.view !== "dots" || !passes(w)) setState({ view: "dots", ...(passes(w) ? {} : { taste: "all", type: "all", country: "all", query: "", note: null }) });
    $("#mapSection").scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" });
    flyTo({ cx: w.xy[0], cy: w.xy[1], w: WORLD.width / 9 });
  }

  function toggleCompare(id) {
    const picks = [...state.compare];
    const at = picks.indexOf(id);
    if (at >= 0) picks[at] = "";
    else if (picks.includes("")) picks[picks.indexOf("")] = id;
    else picks.splice(0, 3, picks[1], picks[2], id);
    setState({ compare: picks });
  }

  // ---------- dry to sweet ----------

  function familyKey(target) {
    target.replaceChildren(...Object.entries(FAMILIES).map(([k, label]) => el("span", {}, el("i", { vars: { background: `var(--fam-${k})` } }), label)));
  }

  // Write each wine's name beside its dot, in the first spot that covers no other dot
  // or name. The chart has to be on the page already, so the text can be measured.
  function nameDots(root, leaders, wanted, dots, [left, top, right, bottom]) {
    const h = 13;
    const used = [...root.querySelectorAll(".corner")].map((node) => node.getBBox());
    const hits = (o, x, y, w) => (o.x - clamp(o.x, x, x + w)) ** 2 + (o.y - clamp(o.y, y, y + h)) ** 2 < (o.r + 1) ** 2;
    for (const dot of new Set(wanted)) {
      const label = svg("text", { class: "label", text: dot.name });
      root.append(label);
      const w = label.getComputedTextLength() || dot.name.length * 6.5;
      let best = null;
      search: for (const away of [3, 14, 28, 44, 62, 82, 104, 130]) {
        const d = dot.r + away;
        for (const [sx, sy] of [[0, -1], [1, 0], [-1, 0], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]]) {
          const x = sx ? dot.x + sx * d - (sx < 0 ? w : 0) : clamp(dot.x - w / 2, left, right - w);
          const y = dot.y + sy * d - (sy < 0 ? h : sy > 0 ? 0 : h / 2);
          if (x < left || y < top || x + w > right || y + h > bottom) continue;
          const covered = dots.filter((o) => o !== dot && hits(o, x, y, w)).length
            + 10 * used.filter((u) => x < u.x + u.width && u.x < x + w && y < u.y + u.height && u.y < y + h).length;
          if (!best || covered < best.covered) best = { x, y, covered, apart: away > 3 || (sx !== 0 && sy !== 0) };
          if (!covered) break search;
        }
      }
      if (!best) {
        label.remove();
        continue;
      }
      used.push({ x: best.x, y: best.y, width: w, height: h });
      setAttrs(label, { x: best.x, y: best.y + h - 3 });
      if (best.apart) {
        const tx = clamp(dot.x, best.x, best.x + w);
        const ty = clamp(dot.y, best.y, best.y + h);
        leaders.append(svg("line", { class: "leader", x1: dot.x, y1: dot.y, x2: tx, y2: ty }));
      }
    }
  }

  function renderSpectrum(list) {
    const box = $("#spectrum");
    if (!list.length) return box.replaceChildren(nothing());
    const width = Math.max(280, box.clientWidth);
    const narrow = width < 620;
    const r = narrow ? 4.5 : 6;
    const [left, right] = [10, 10];
    const [lo, hi] = [Math.log10(0.6), Math.log10(500)];
    const x = (sugar) => left + ((Math.log10(clamp(sugar, 0.6, 500)) - lo) / (hi - lo)) * (width - left - right);

    const placed = [];
    const gap = r * 2 + 1;
    for (const w of [...list].sort((a, b) => a.sugar - b.sugar || a.name.localeCompare(b.name))) {
      const px = x(Math.max(w.sugar, 0.8));
      let py = 0;
      for (let k = 0; k < 400; k++) {
        py = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * gap * 0.5;
        if (!placed.some((q) => (q.x - px) ** 2 + (q.y - py) ** 2 < gap * gap)) break;
      }
      placed.push({ x: px, y: py, w });
    }
    const half = Math.max(44, ...placed.map((p) => Math.abs(p.y) + r)) + 18;
    const top = narrow ? 40 : 44;
    const height = top + half * 2 + 36;
    const mid = top + half;

    const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": "Wines from dry to very sweet" });
    const edges = [0.6, 9, 18, 45, 120, 500];
    SWEET_STEPS.forEach((step, i) => {
      const [a, b] = [x(edges[i]), x(edges[i + 1])];
      root.append(svg("rect", { class: i % 2 ? "band alt" : "band", x: a, y: top, width: b - a, height: half * 2 }));
      const cx = (a + b) / 2;
      root.append(svg("text", { class: "strong", x: cx, y: narrow && i % 2 ? 32 : 16, "text-anchor": i === 4 ? "end" : "middle", dx: i === 4 ? (b - a) / 2 : 0, text: step.name }));
      if (!narrow) {
        const range = i === 0 ? "under 9 g/L" : i === 4 ? "over 120 g/L" : `${edges[i]} to ${edges[i + 1]}`;
        root.append(svg("text", { class: "quiet", x: cx, y: 32, "text-anchor": "middle", text: range }));
      }
    });
    const axisY = top + half * 2;
    root.append(svg("line", { class: "gridline", x1: left, x2: width - right, y1: axisY, y2: axisY }));
    for (const tick of [1, 3, 9, 18, 45, 120, 400]) {
      root.append(svg("text", { class: "quiet", x: x(tick), y: axisY + 15, "text-anchor": "middle", text: tick }));
    }
    root.append(svg("text", { class: "quiet", x: width / 2, y: axisY + 31, "text-anchor": "middle", text: "grams of sugar in a litre" }));

    const leaders = svg("g");
    root.append(leaders);
    const dots = [];
    for (const p of placed) {
      const chosen = p.w.id === state.selected;
      dots.push({ id: p.w.id, name: p.w.name, x: p.x, y: mid + p.y, r: chosen ? r + 2 : r });
      const dot = svg("circle", { class: `point${chosen ? " on" : ""}`, cx: p.x, cy: mid + p.y, r: chosen ? r + 2 : r, vars: { "--fam": `var(--fam-${p.w.family})` }, "aria-label": `${p.w.name}, ${SWEET_STEPS[p.w.step].name}`, "data-id": p.w.id });
      pressable(dot, () => select(p.w.id));
      withTip(dot, () => wineTip(p.w));
      root.append(dot);
    }
    box.replaceChildren(root);
    // name the chosen wine and the sweetest one
    const chosenDot = dots.find((d) => d.id === state.selected);
    nameDots(root, leaders, [chosenDot, dots[dots.length - 1]].filter(Boolean), dots, [0, top, width, axisY]);
  }

  // ---------- taste map (scatter) ----------

  function renderScatter(list) {
    const box = $("#scatter");
    if (!list.length) return box.replaceChildren(nothing());
    const width = clamp(box.clientWidth, 280, 940);
    const narrow = width < 560;
    const height = Math.round(narrow ? width * 1.08 : width * 0.6);
    const m = { l: 40, r: 12, t: 12, b: 42 };
    const X = (v) => m.l + (v / 10) * (width - m.l - m.r);
    const Y = (v) => height - m.b - (v / 10) * (height - m.t - m.b);
    const tx = TASTES[state.x];
    const ty = TASTES[state.y];
    const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": `${tx.label} against ${ty.label}`, vars: { "max-width": `${width}px`, margin: "0 auto" } });

    for (const v of [0, 2.5, 5, 7.5, 10]) {
      root.append(svg("line", { class: "gridline", x1: X(v), x2: X(v), y1: Y(0), y2: Y(10) }));
      root.append(svg("line", { class: "gridline", x1: X(0), x2: X(10), y1: Y(v), y2: Y(v) }));
    }
    for (const v of [0, 5, 10]) {
      root.append(svg("text", { class: "quiet", x: X(v), y: Y(0) + 16, "text-anchor": "middle", text: v }));
      root.append(svg("text", { class: "quiet", x: X(0) - 8, y: Y(v), dy: "0.35em", "text-anchor": "end", text: v }));
    }
    root.append(svg("text", { class: "strong", x: X(5), y: height - 8, "text-anchor": "middle", text: `${tx.label} →` }));
    root.append(svg("text", { class: "strong", transform: `translate(13 ${Y(5)}) rotate(-90)`, "text-anchor": "middle", text: `${ty.label} →` }));
    if (state.x !== state.y) {
      const corner = (vx, vy, xWord, yWord) => root.append(svg("text", { class: "quiet corner", x: X(vx) + (vx ? -6 : 6), y: Y(vy) + (vy ? 15 : -7), "text-anchor": vx ? "end" : "start", text: `${xWord} and ${yWord.toLowerCase()}` }));
      corner(0, 10, tx.lo, ty.hi);
      corner(10, 10, tx.hi, ty.hi);
      corner(0, 0, tx.lo, ty.lo);
      corner(10, 0, tx.hi, ty.lo);
    }

    const r = narrow ? 4.5 : 5.5;
    const points = list.map((w) => ({ w, r, x: X(w[state.x]), y: Y(w[state.y]), ax: X(w[state.x]), ay: Y(w[state.y]) }));
    spread(points, 60);
    const leaders = svg("g");
    root.append(leaders);
    const dots = [];
    for (const p of points) {
      p.x = clamp(p.x, m.l + r, width - m.r - r);
      p.y = clamp(p.y, m.t + r, height - m.b - r);
      const chosen = p.w.id === state.selected;
      dots.push({ id: p.w.id, name: p.w.name, x: p.x, y: p.y, r: chosen ? r + 2.5 : r });
      const dot = svg("circle", { class: `point${chosen ? " on" : ""}`, cx: p.x, cy: p.y, r: chosen ? r + 2.5 : r, vars: { "--fam": `var(--fam-${p.w.family})` }, "aria-label": `${p.w.name}: ${tx.short} ${fmt(p.w[state.x])}, ${ty.short} ${fmt(p.w[state.y])}`, "data-id": p.w.id });
      pressable(dot, () => select(p.w.id));
      withTip(dot, () => [p.w.name, [`${p.w.region}, ${p.w.country}`, `${tx.label} ${fmt(p.w[state.x])}`, `${ty.label} ${fmt(p.w[state.y])}`]]);
      root.append(dot);
    }
    box.replaceChildren(root);
    const named = [state.selected, ...(narrow ? [] : state.compare)].map((id) => dots.find((d) => d.id === id)).filter(Boolean);
    nameDots(root, leaders, named, dots, [m.l, m.t, width - m.r, height - m.b]);
  }

  // ---------- find your wine ----------

  function finderWord(k, v) {
    if (k === "sweet") return SWEET_STEPS[Math.min(4, Math.floor(v / 2))].name;
    return ["Very low", "Low", "Medium", "High", "Very high"][Math.min(4, Math.floor(v / 2.2))];
  }

  function syncFinder() {
    for (const k of PROFILE) {
      const { v, on } = state.finder[k];
      const row = $(`#sliders [data-k="${k}"]`);
      row.classList.toggle("off", !on);
      row.querySelector('input[type="checkbox"]').checked = on;
      row.querySelector('input[type="range"]').value = v;
      row.querySelector("output").textContent = on ? finderWord(k, v) : "Any";
    }
  }

  function buildFinder() {
    for (const k of PROFILE) {
      const change = (patch) => {
        state.finder = { ...state.finder, [k]: { ...state.finder[k], ...patch } };
        syncFinder();
        renderFinder(visible());
      };
      $("#sliders").append(el("div", { class: "slider", "data-k": k },
        el("label", { for: `on-${k}` }, el("input", { type: "checkbox", id: `on-${k}`, onchange: (e) => change({ on: e.target.checked }) }), TASTES[k].short),
        el("input", { type: "range", id: `find-${k}`, min: 0, max: 10, step: 1, "aria-label": `How much ${TASTES[k].label.toLowerCase()} you want`, oninput: (e) => change({ v: Number(e.target.value), on: true }) }),
        el("output", { for: `find-${k}` }),
      ));
    }
  }

  function renderFinder(list) {
    const active = PROFILE.filter((k) => state.finder[k].on);
    const target = $("#matches");
    if (!list.length) return target.replaceChildren(el("li", {}, nothing()));
    if (!active.length) return target.replaceChildren(el("li", { class: "empty", text: "Tick at least one taste to see matches." }));
    const ranked = list
      .map((w) => ({ w, miss: Math.sqrt(active.reduce((sum, k) => sum + (w[k] - state.finder[k].v) ** 2, 0) / active.length) }))
      .sort((a, b) => a.miss - b.miss || a.w.name.localeCompare(b.w.name))
      .slice(0, 5);
    target.replaceChildren(...ranked.map(({ w, miss }) => {
      const match = Math.round(Math.max(0, 1 - miss / 10) * 100);
      return el("li", {}, el("button", { type: "button", onclick: () => { select(w.id); showOnMap(w); } },
        el("span", {}, el("strong", { text: w.name }), el("small", { text: `${w.region}, ${w.country} · ${SWEET_STEPS[w.step].name.toLowerCase()}` })),
        el("span", { class: "pct", text: `${match}%` }),
        el("span", { class: "track", "aria-hidden": "true" }, el("i", { vars: { width: `${match}%` } })),
      ));
    }));
  }

  // ---------- compare ----------

  function buildCompare() {
    const sorted = [...WINES].sort((a, b) => a.name.localeCompare(b.name));
    for (let i = 0; i < 3; i++) {
      const select_ = el("select", { id: `cmp${i}`, onchange: (e) => setState({ compare: state.compare.map((id, j) => (j === i ? e.target.value : id)) }) },
        el("option", { value: "", text: "None" }),
        sorted.map((w) => el("option", { value: w.id, text: `${w.name} (${w.country})` })),
      );
      $("#compareSels").append(el("label", { for: `cmp${i}` }, el("span", { class: "key" }, el("span", {}, el("i", { class: "line", vars: { background: `var(--s${i + 1})` } }))), select_));
    }
  }

  function renderCompare() {
    state.compare.forEach((id, i) => { $(`#cmp${i}`).value = id; });
    const picks = state.compare.map((id, i) => ({ w: BY_ID.get(id), i })).filter((p) => p.w);
    if (!picks.length) {
      $("#compareRadar").replaceChildren(el("p", { class: "empty", text: "Choose a wine above to draw its shape." }));
      $("#compareTable").replaceChildren();
      return;
    }
    $("#compareRadar").replaceChildren(radar(picks.map((p) => ({ name: p.w.name, color: `var(--s${p.i + 1})`, values: PROFILE.map((k) => p.w[k]) })), { size: 220 }));
    const row = (label, cell) => el("tr", {}, el("th", { scope: "row", text: label }), picks.map((p) => el("td", { text: cell(p.w) })));
    $("#compareTable").replaceChildren(el("table", { class: "compare" },
      el("thead", {}, el("tr", {}, el("td"), picks.map((p) => el("th", { scope: "col" },
        el("span", { class: "key" }, el("span", {}, el("i", { class: "line", vars: { background: `var(--s${p.i + 1})` } }), p.w.name)))))),
      el("tbody", {},
        row("Sweetness", (w) => SWEET_STEPS[w.step].name),
        row("Sugar, g/L", (w) => span(w.rs)),
        row("Alcohol", (w) => `${span(w.abv)}%`),
        PROFILE.filter((k) => k !== "sweet").map((k) => row(TASTES[k].short, (w) => fmt(w[k]))),
        row("Goes with", (w) => w.food.join(", ")),
      ),
    ));
  }

  // ---------- countries ----------

  function renderCountries() {
    const list = visible("country");
    const taste = state.colorBy;
    const t = TASTES[taste];
    $("#avgName").textContent = `Average ${t.label.toLowerCase()}`;
    const groups = COUNTRIES.map((country) => ({ country, wines: list.filter((w) => w.country === country) })).filter((g) => g.wines.length);
    if (!groups.length) {
      $("#avgBars").replaceChildren(nothing());
      $("#mixBars").replaceChildren();
      return;
    }
    const pick = (country) => () => setState({ country: state.country === country ? "all" : country });
    const barRow = (g, bars, number, label) => el("button", { type: "button", class: "barrow", "aria-pressed": String(state.country === g.country), onclick: pick(g.country), "aria-label": label },
      el("span", { text: g.country }), el("span", { class: "bar" }, bars), el("span", { class: "num", text: number }));

    const scored = groups.map((g) => ({ ...g, score: average(g.wines, taste) })).sort((a, b) => b.score - a.score || a.country.localeCompare(b.country));
    $("#avgBars").replaceChildren(...scored.map((g) => {
      const number = taste === "alcohol" ? `${average(g.wines, "abvMid").toFixed(1)}%` : fmt(g.score);
      const node = barRow(g, el("i", { class: "ramp-bg", vars: { ...ramp(taste, 6), width: `${g.score * 10}%` } }), number, `${g.country}: ${averageText(g.wines, taste)}, ${plural(g.wines.length, "wine")}`);
      return withTip(node, () => [g.country, [averageText(g.wines, taste), plural(g.wines.length, "wine")]]);
    }));

    const most = Math.max(...groups.map((g) => g.wines.length));
    $("#sweetKey").replaceChildren(...SWEET_STEPS.map((s, i) => el("span", {}, el("i", { class: "ramp-bg", vars: ramp("sweet", i * 2.5) }), s.name)));
    $("#mixBars").replaceChildren(...[...groups].sort((a, b) => b.wines.length - a.wines.length || a.country.localeCompare(b.country)).map((g) => {
      const counts = SWEET_STEPS.map((_, i) => g.wines.filter((w) => w.step === i).length);
      const parts = counts.map((n, i) => (n ? el("i", { class: "ramp-bg", vars: { ...ramp("sweet", i * 2.5), width: `${(n / most) * 100}%` } }) : null));
      const words = counts.map((n, i) => (n ? `${n} ${SWEET_STEPS[i].name.toLowerCase()}` : "")).filter(Boolean);
      const node = barRow(g, parts, g.wines.length, `${g.country}: ${words.join(", ")}`);
      return withTip(node, () => [g.country, words]);
    }));
  }

  // ---------- wine types ----------

  function renderTypes() {
    const list = visible("type");
    const cards = Object.entries(TYPES).map(([type, label]) => {
      const mine = list.filter((w) => w.type === type);
      if (!mine.length) return null;
      const shape = PROFILE.map((k) => average(mine, k));
      const lead = PROFILE.map((k, i) => ({ k, more: shape[i] - average(WINES, k) })).sort((a, b) => b.more - a.more)[0];
      return el("button", { type: "button", class: "typecard", "aria-pressed": String(state.type === type), onclick: () => setState({ type: state.type === type ? "all" : type }) },
        el("strong", { text: label }),
        el("small", { text: plural(mine.length, "wine") }),
        radar([{ name: label, color: "var(--accent)", values: shape }], { size: 90 }),
        el("small", { text: lead.more > 0.4 ? `More ${TASTES[lead.k].label.toLowerCase()} than average` : "Close to average" }),
      );
    }).filter(Boolean);
    $("#types").replaceChildren(...(cards.length ? cards : [nothing()]));
  }

  // ---------- flavor wheel ----------

  function renderWheel() {
    const list = visible("note");
    const counts = new Map();
    for (const w of list) for (const n of w.notes) counts.set(n, (counts.get(n) || 0) + 1);
    const families = FLAVORS
      .map((f, i) => ({ ...f, color: `var(--w${i + 1})`, present: f.notes.filter((n) => counts.has(n)).sort((a, b) => counts.get(b) - counts.get(a)) }))
      .filter((f) => f.present.length);
    const box = $("#wheel");
    const listBox = $("#flavorList");
    if (!families.length) {
      box.replaceChildren(nothing());
      listBox.replaceChildren();
      return;
    }
    const pick = (note) => setState({ note: state.note === note ? null : note });
    const total = families.reduce((sum, f) => sum + f.present.length, 0);
    const most = Math.max(...counts.values());
    const labels = box.clientWidth >= 480;
    const size = labels ? 640 : 400;
    const [r0, r1, reach] = labels ? [96, 124, 96] : [72, 100, 92];
    const root = svg("svg", { viewBox: `${-size / 2} ${-size / 2} ${size} ${size}`, role: "group", "aria-label": "Flavor wheel", vars: { "max-width": "700px", margin: "0 auto" } });
    const at = (r, a) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
    const slice = (inner, outer, a0, a1) => {
      const big = a1 - a0 > Math.PI ? 1 : 0;
      return `M${at(outer, a0)}A${outer} ${outer} 0 ${big} 1 ${at(outer, a1)}L${at(inner, a1)}A${inner} ${inner} 0 ${big} 0 ${at(inner, a0)}Z`;
    };
    const familyGap = 0.02;
    const each = (Math.PI * 2 - familyGap * families.length) / total;
    let angle = 0;
    families.forEach((f, fi) => {
      const end = angle + each * f.present.length;
      const arc = svg("path", { d: slice(r0, r1, angle, end), vars: { fill: f.color } });
      withTip(arc, () => [f.name, [plural(f.present.length, "flavor")]]);
      root.append(arc);
      const length = (end - angle) * ((r0 + r1) / 2);
      if (labels && length > f.short.length * 6.4) {
        const mid = (angle + end) / 2;
        const flip = mid > Math.PI / 2 && mid < Math.PI * 1.5;
        const radius = (r0 + r1) / 2 + (flip ? 4 : -4);
        const [from, to] = flip ? [end, angle] : [angle, end];
        const id = `arc${fi}`;
        root.append(svg("path", { id, fill: "none", d: `M${at(radius, from)}A${radius} ${radius} 0 ${end - angle > Math.PI ? 1 : 0} ${flip ? 0 : 1} ${at(radius, to)}` }));
        root.append(svg("text", { class: "ring" }, svg("textPath", { href: `#${id}`, startOffset: "50%", "text-anchor": "middle", text: f.short })));
      }
      f.present.forEach((note, i) => {
        const a0 = angle + each * i;
        const a1 = a0 + each;
        const outer = r1 + 8 + (counts.get(note) / most) * reach;
        const fade = state.note && state.note !== note ? " fade" : "";
        const petal = svg("path", { class: `petal${fade}`, d: slice(r1 + 3, outer, a0, a1), vars: { fill: f.color }, "aria-label": `${note}, ${plural(counts.get(note), "wine")}`, "aria-pressed": String(state.note === note) });
        pressable(petal, () => pick(note));
        withTip(petal, () => [note, [plural(counts.get(note), "wine")]]);
        root.append(petal);
        if (labels) {
          const mid = (a0 + a1) / 2;
          const left = mid > Math.PI;
          const turn = (mid * 180) / Math.PI - 90 + (left ? 180 : 0);
          const x = (outer + 5) * (left ? -1 : 1);
          const text = svg("text", { class: `note${state.note === note ? " on" : ""}`, transform: `rotate(${turn})`, x, dy: "0.35em", "text-anchor": left ? "end" : "start", text: note });
          text.addEventListener("click", () => pick(note));
          root.append(text);
        }
      });
      angle = end + familyGap;
    });
    root.append(svg("text", { class: "core", "text-anchor": "middle", y: -4, text: state.note || "Flavors" }));
    root.append(svg("text", { class: "quiet", "text-anchor": "middle", y: 18, text: state.note ? plural(counts.get(state.note) || 0, "wine") : `${total} in all` }));
    box.replaceChildren(root);

    const chosen = state.note ? list.filter((w) => w.notes.includes(state.note)) : [];
    listBox.replaceChildren(
      ...families.map((f) => el("div", { class: "family" },
        el("h3", {}, el("i", { vars: { background: f.color } }), f.name),
        el("div", { class: "tags" }, f.present.map((n) => el("button", { type: "button", class: "tag", "aria-pressed": String(state.note === n), onclick: () => pick(n) }, n, el("b", { text: counts.get(n) })))),
      )),
      ...(chosen.length ? [el("div", { class: "found" },
        el("h3", { text: `Wines with ${state.note}` }),
        el("div", { class: "tags" }, chosen.map((w) => el("button", { type: "button", class: "tag", text: w.name, onclick: () => { select(w.id); showOnMap(w); } }))),
      )] : []),
    );
  }

  // ---------- table ----------

  const COLUMNS = [
    { key: "name", label: "Wine" },
    { key: "type", label: "Type" },
    ...PROFILE.map((k) => ({ key: k, label: TASTES[k].short, heat: true })),
    { key: "sugar", label: "Sugar g/L", show: (w) => span(w.rs) },
    { key: "abvMid", label: "Alcohol", show: (w) => `${span(w.abv)}%` },
  ];

  function renderTable(list) {
    const wrap = $("#tableWrap");
    if (!list.length) return wrap.replaceChildren(nothing());
    const { key, dir } = state.sort;
    const rows = [...list].sort((a, b) => {
      const [p, q] = [a[key], b[key]];
      const order = typeof p === "string" ? p.localeCompare(q) : p - q;
      return order * dir || a.name.localeCompare(b.name);
    });
    const keep = [wrap.scrollTop, wrap.scrollLeft];
    const focused = wrap.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const head = COLUMNS.map((c) => el("th", { scope: "col", "aria-sort": key === c.key ? (dir > 0 ? "ascending" : "descending") : "none" },
      el("button", {
        type: "button",
        "data-key": `col-${c.key}`,
        text: `${c.label}${key === c.key ? (dir > 0 ? " ↑" : " ↓") : ""}`,
        onclick: () => {
          state.sort = { key: c.key, dir: key === c.key ? -dir : c.key === "name" || c.key === "type" ? 1 : -1 };
          renderTable(visible());
        },
      })));
    const body = rows.map((w) => el("tr", { class: w.id === state.selected && "is-selected" },
      el("th", { scope: "row" }, el("button", { type: "button", "data-key": w.id, onclick: () => select(w.id) }, w.name, el("small", { text: w.country }))),
      COLUMNS.slice(1).map((c) => (c.heat
        ? el("td", { class: `heat ramp-bg ${inkFor(w[c.key])}`, vars: ramp(c.key, w[c.key]), text: fmt(w[c.key]) })
        : el("td", { text: c.key === "type" ? TYPES[w.type] : c.show(w) }))),
    ));
    wrap.replaceChildren(el("table", {}, el("thead", {}, el("tr", {}, head)), el("tbody", {}, body)));
    [wrap.scrollTop, wrap.scrollLeft] = keep;
    if (focused) wrap.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  }

  // ---------- filter bar ----------

  function buildBar() {
    for (const chip of CHIPS) {
      $("#chips").append(el("button", {
        type: "button",
        class: "chip",
        "data-chip": chip.id,
        onclick: () => setState({ taste: chip.id, ...(chip.taste ? { colorBy: chip.taste } : {}) }),
      }, chip.taste && el("span", { class: "sw ramp-bg", vars: ramp(chip.taste, chip.t * 10) }), chip.label));
    }
    const options = (select_, entries) => select_.append(...entries.map(([value, text]) => el("option", { value, text })));
    options($("#typeSel"), [["all", "All types"], ...Object.entries(TYPES)]);
    options($("#countrySel"), [["all", "All countries"], ...COUNTRIES.map((c) => [c, c])]);
    const tastes = EVERY_TASTE.map((k) => [k, TASTES[k].label]);
    options($("#colorBy"), tastes);
    options($("#xSel"), tastes);
    options($("#ySel"), tastes);

    $("#typeSel").addEventListener("change", (e) => setState({ type: e.target.value }));
    $("#countrySel").addEventListener("change", (e) => {
      const country = e.target.value;
      setState({ country });
      flyTo(country === "all" ? worldView() : fitPoints(WINES.filter((w) => w.country === country).map((w) => w.xy), WORLD.width / 14, 1.5));
    });
    $("#search").addEventListener("input", (e) => setState({ query: e.target.value }));
    $("#colorBy").addEventListener("change", (e) => setState({ colorBy: e.target.value }));
    $("#xSel").addEventListener("change", (e) => setState({ x: e.target.value }));
    $("#ySel").addEventListener("change", (e) => setState({ y: e.target.value }));
    $("#noteChip").addEventListener("click", () => setState({ note: null }));
    $("#reset").addEventListener("click", () => {
      const fresh = defaults();
      setState({ ...fresh, selected: state.selected });
      syncFinder();
      flyTo(worldView());
    });
    $("#stats").textContent = `${WINES.length} wines from ${COUNTRIES.length} countries`;
  }

  function renderBar(list) {
    for (const button of $("#chips").children) button.setAttribute("aria-pressed", String(button.dataset.chip === state.taste));
    for (const button of document.querySelectorAll("[data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === state.view));
    $("#count").textContent = `${list.length} of ${WINES.length} wines`;
    $("#typeSel").value = state.type;
    $("#countrySel").value = state.country;
    $("#colorBy").value = state.colorBy;
    $("#xSel").value = state.x;
    $("#ySel").value = state.y;
    if ($("#search").value !== state.query) $("#search").value = state.query;
    $("#noteChip").hidden = !state.note;
    $("#noteChip").textContent = state.note ? `Flavor: ${state.note} ✕` : "";
  }

  // ---------- putting it together ----------

  function update() {
    const list = visible();
    hideTip();
    renderBar(list);
    renderMap(list);
    renderDetail();
    renderSpectrum(list);
    renderScatter(list);
    renderFinder(list);
    renderCompare();
    renderCountries();
    renderTypes();
    renderWheel();
    renderTable(list);
  }

  function setState(patch) {
    Object.assign(state, patch);
    update();
  }

  function select(id) {
    // keep keyboard focus on the same wine after the page redraws
    const active = document.activeElement;
    const chart = active && active.closest && active.closest("#spectrum, #scatter");
    setState({ selected: id });
    if (chart) chart.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
  }

  function start(saved) {
    if (saved && saved.state) state = { ...defaults(), ...saved.state };
    buildBar();
    buildFinder();
    buildCompare();
    setupMapControls();
    familyKey($("#famKey1"));
    familyKey($("#famKey2"));
    syncFinder();
    measure();
    map.view = worldView();
    applyView(false);
    update();

    let width = document.body.clientWidth;
    let timer = 0;
    new ResizeObserver(() => {
      if (document.body.clientWidth === width) return;
      width = document.body.clientWidth;
      clearTimeout(timer);
      timer = setTimeout(() => {
        measure();
        applyView(false);
        update();
      }, 120);
    }).observe(document.body);
  }

  // keep the visitor's choices if the published page is updated while open
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ state }));
  if (hot && hot.ready) hot.ready(start);
  else start((hot && hot.data) || {});
})();
