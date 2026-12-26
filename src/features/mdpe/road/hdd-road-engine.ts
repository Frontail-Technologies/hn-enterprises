/* eslint-disable */
// @ts-nocheck -- vendored from hdd-road-engine.js (plain JS geometry); typed through road-engine.ts.
/*
 * HDD road engine: the road between an HDD shot's entry and exit pits (from the map router, fetched
 * through the app's API), its length, bends, rod stations and junctions, and an SVG drawing of it.
 * Left / right always means: standing at the entry pit, looking towards the exit pit.
 */
export const HddRoad = (function () {
  'use strict';


  // Test server only. For the live app point this to your own OSRM server.
  const R = 6371008.8, RAD = Math.PI / 180;

  // ---------- geometry ----------
  function distance(a, b) {
    const dLat = (b.lat - a.lat) * RAD, dLng = (b.lng - a.lng) * RAD;
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const hyp = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  function projector(o) {
    const kx = R * RAD * Math.cos(o.lat * RAD), ky = R * RAD;
    return {
      toXY: p => ({ x: (p.lng - o.lng) * kx, y: (p.lat - o.lat) * ky }),
      toLatLng: p => ({ lat: o.lat + p.y / ky, lng: o.lng + p.x / kx })
    };
  }

  function parsePoint(lat, lng, name) {
    const blank = v => v === null || v === undefined || String(v).trim() === '';
    if (blank(lat) || blank(lng)) throw new Error(name + ': enter both lat and long.');
    const a = Number(lat), b = Number(lng);
    if (!isFinite(a) || !isFinite(b)) throw new Error(name + ': lat and long must be numbers.');
    if (a >= 68 && a <= 98 && b >= 6 && b <= 38) throw new Error(name + ': lat and long look swapped.');
    if (Math.abs(a) > 90 || Math.abs(b) > 180) throw new Error(name + ': lat or long is out of range.');
    return { lat: a, lng: b };
  }

  const turn = (a, b, c) => {            // + = left turn, degrees
    const d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
    return Math.atan2(Math.sin(d), Math.cos(d)) / RAD;
  };

  function simplify(p, tol) {            // Douglas-Peucker
    if (p.length < 3) return p.slice();
    const a = p[0], b = p[p.length - 1], L = hyp(a, b);
    let best = -1, at = 0;
    for (let i = 1; i < p.length - 1; i++) {
      let t = L ? ((p[i].x - a.x) * (b.x - a.x) + (p[i].y - a.y) * (b.y - a.y)) / (L * L) : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(p[i].x - a.x - t * (b.x - a.x), p[i].y - a.y - t * (b.y - a.y));
      if (d > best) { best = d; at = i; }
    }
    if (best <= tol) return [a, b];
    return simplify(p.slice(0, at + 1), tol).slice(0, -1).concat(simplify(p.slice(at), tol));
  }

  // Drops repeated points and the short back-and-forth spikes map data can contain.
  function clean(p) {
    const out = p.filter((q, i) => i === 0 || hyp(p[i - 1], q) > 0.05);
    for (let i = 1; i < out.length - 1;) {
      const spike = Math.abs(turn(out[i - 1], out[i], out[i + 1])) > 150 &&
        Math.min(hyp(out[i - 1], out[i]), hyp(out[i], out[i + 1])) < 12;
      if (spike) { out.splice(i, 1); i = Math.max(1, i - 1); } else i++;
    }
    return out;
  }

  // A pit near a junction can snap to the side street, which adds a false hook at the end.
  // Cut the hook and start the road beside the pit instead.
  function cutHook(p, pit) {
    if (p.length < 3 || hyp(p[0], p[1]) > 12 || Math.abs(turn(p[0], p[1], p[2])) < 50) return p;
    const a = p[1], b = p[2], L = hyp(a, b);
    const t = ((pit.x - a.x) * (b.x - a.x) + (pit.y - a.y) * (b.y - a.y)) / (L * L);
    if (t >= 0.95 || t * L < -12) return p;
    const s = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    return hyp(s, pit) <= hyp(p[0], pit) + 6 ? [s, ...p.slice(2)] : p;
  }

  // Side lanes at every junction on the route. Clockwise from the way we came to the way we go = left.
  function readJunctions(route) {
    const out = [], cw = (a, b) => (b - a + 360) % 360;
    (route.legs || []).forEach(l => (l.steps || []).forEach(s => (s.intersections || []).forEach(x => {
      if (x.in === undefined || x.out === undefined) return;
      const from = x.bearings[x.in], to = cw(from, x.bearings[x.out]);
      x.bearings.forEach((b, i) => {
        if (i === x.in || i === x.out) return;
        out.push({ lat: x.location[1], lng: x.location[0], bearing: b, side: cw(from, b) < to ? 'left' : 'right' });
      });
    })));
    return out;
  }

  // ---------- step 1: road from the map ----------
  // The router's answer (fetched through the app's API) -> the road between the pits.
  function processRoute(data, entry, exit) {
    if (!data || data.code !== 'Ok' || !data.routes || !data.routes.length) throw new Error('No road found between these two points.');
    const pts = data.routes[0].geometry.coordinates.map(c => ({ lat: c[1], lng: c[0] }));
    const pr = projector(entry);
    let xy = simplify(clean(pts.map(pr.toXY)), 0.6);
    xy = cutHook(xy, pr.toXY(entry));
    xy = cutHook(xy.reverse(), pr.toXY(exit)).reverse();
    if (xy.length < 2 || hyp(xy[0], xy[xy.length - 1]) < 1) throw new Error('Entry and exit fall on the same spot of the road.');
    return { source: 'map', points: xy.map(pr.toLatLng), junctions: readJunctions(data.routes[0]) };
  }

  // Fallback when the map has no road: straight line, user bends it by hand.
  const straightRoad = (entry, exit) => ({ source: 'manual', points: [entry, exit], junctions: [] });

  // ---------- step 2: measurements ----------
  function buildPlan(points, opt) {
    const { entry, exit } = opt, rodLength = Number(opt.rodLength) || 1;
    const pr = projector(entry), xy = points.map(pr.toXY);
    const cum = [0];
    for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + hyp(xy[i - 1], xy[i]));
    const length = cum[cum.length - 1];

    const at = ch => {                   // position + direction at a chainage
      ch = Math.max(0, Math.min(length, ch));
      let i = 1;
      while (i < cum.length - 1 && cum[i] < ch) i++;
      const a = xy[i - 1], b = xy[i], L = cum[i] - cum[i - 1] || 1, t = (ch - cum[i - 1]) / L;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx: (b.x - a.x) / L, ty: (b.y - a.y) / L };
    };

    // Bends: heading change summed over a curve, small wiggles ignored.
    const s = simplify(xy, 1.5), raw = [];
    let run = 0;
    for (let i = 1; i < s.length; i++) {
      run += hyp(s[i - 1], s[i]);
      if (i < s.length - 1) raw.push({ chainage: run, angle: turn(s[i - 1], s[i], s[i + 1]) });
    }
    const groups = [];
    raw.forEach(b => {
      const g = groups[groups.length - 1];
      if (g && Math.sign(g.angle) === Math.sign(b.angle) && b.chainage - g.end < 12) {
        g.angle += b.angle; g.end = b.chainage;
      } else groups.push({ start: b.chainage, end: b.chainage, angle: b.angle });
    });
    const k = run ? length / run : 1;    // simplified length -> true chainage
    const bends = groups.filter(g => Math.abs(g.angle) >= 15).map((g, i) => ({
      no: i + 1, chainage: (g.start + g.end) / 2 * k, angle: Math.abs(g.angle), side: g.angle > 0 ? 'left' : 'right'
    }));
    const marks = [0, ...bends.map(b => b.chainage), length];
    const segments = marks.slice(1).map((m, i) => ({ from: marks[i], to: m, length: m - marks[i] }));

    // Junctions placed on this road; those off the line or at the very ends are left out.
    const junctions = (opt.junctions || []).map(j => {
      const q = pr.toXY(j); let best = { d: Infinity, ch: 0 };
      for (let i = 1; i < xy.length; i++) {
        const a = xy[i - 1], b = xy[i], L = cum[i] - cum[i - 1] || 1;
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (L * L)));
        const d = Math.hypot(a.x + t * (b.x - a.x) - q.x, a.y + t * (b.y - a.y) - q.y);
        if (d < best.d) best = { d, ch: cum[i - 1] + t * L };
      }
      return { ...j, chainage: best.ch, d: best.d };
    }).filter(j => j.d < 3 && j.chainage > 1 && j.chainage < length - 1);

    const stations = [];
    for (let n = 1; n * rodLength < length - 1e-6; n++) stations.push(n * rodLength);
    stations.push(length);
    const straight = distance(entry, exit);
    const entryGap = distance(entry, points[0]), exitGap = distance(exit, points[points.length - 1]);

    const warnings = [];
    if (entryGap > 15) warnings.push(`Entry pit is ${entryGap.toFixed(0)} m away from the nearest mapped road.`);
    if (exitGap > 15) warnings.push(`Exit pit is ${exitGap.toFixed(0)} m away from the nearest mapped road.`);
    if (length > straight * 1.6 && length > straight + 40)
      warnings.push(`Road is ${length.toFixed(0)} m but the pits are only ${straight.toFixed(0)} m apart. The map may be missing a lane, so check the route.`);

    return {
      entry, exit, points, xy, length, straight, rodLength, bends, segments, entryGap, exitGap, warnings, junctions,
      stations: stations.map((ch, i) => ({ no: i + 1, chainage: ch, ...pr.toLatLng(at(ch)) })),
      at, toXY: pr.toXY, toLatLng: pr.toLatLng
    };
  }

  // Lanes from the map as table entries, on the nearest rod. The map has no offset, so none is given.
  function suggestLandmarks(plan) {
    return plan.junctions.map(j => {
      const s = plan.stations.reduce((a, b) => Math.abs(b.chainage - j.chainage) < Math.abs(a.chainage - j.chainage) ? b : a);
      return { rod: s.no, dist: s.chainage, side: j.side, name: 'LANE' };
    });
  }

  // ---------- step 3: drawing ----------
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = n => n.toFixed(1);

  function makeView(plan, W, H, pad) {
    const all = plan.xy.concat(plan.toXY(plan.entry), plan.toXY(plan.exit));
    const xs = all.map(p => p.x), ys = all.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min((W - 2 * pad) / Math.max(x1 - x0, 1), (H - 2 * pad - 60) / Math.max(y1 - y0, 1), 40);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const my = H / 2 + 8;                // room for the title above and the legend below
    return { W, H, s,
      to: p => ({ x: W / 2 + (p.x - cx) * s, y: my - (p.y - cy) * s }),
      from: q => ({ x: (q.x - W / 2) / s + cx, y: (my - q.y) / s + cy }) };
  }

  function offsetPath(p, d) {            // d px, + = left of travel (screen coords)
    return p.map((q, i) => {
      const a = p[i - 1] || q, b = p[i + 1] || q;
      const n = (u, v) => { const L = hyp(u, v) || 1; return { x: (v.y - u.y) / L, y: -(v.x - u.x) / L }; };
      const n1 = i ? n(a, q) : n(q, b), n2 = i < p.length - 1 ? n(q, b) : n1;
      const mx = n1.x + n2.x, my = n1.y + n2.y, L = Math.hypot(mx, my) || 1;
      const k = Math.min(d === 0 ? 0 : 1 / Math.max(0.5, (mx * n1.x + my * n1.y) / L), 2);
      return { x: q.x + mx / L * d * k, y: q.y + my / L * d * k };
    });
  }

  /* landmarks: [{ chainage, left, leftOffset, right, rightOffset }]
     tees:      [{ chainage, side: 'left' | 'right', offset }]   offset = length of the branch from the pipe
     showStraight: false hides the straight line between the pits */
  function renderSvg(plan, o = {}) {
    const W = o.width || 1000, H = o.height || 640, v = o.view || makeView(plan, W, H, 95);
    const roadM = Number(o.roadWidth) || 6;
    const lat = Math.max(v.s, 34 / roadM);              // px per metre across the road
    const half = roadM * lat / 2, exaggerated = lat > v.s * 1.05;
    const line = plan.xy.map(v.to);
    const d = p => 'M' + p.map(q => f(q.x) + ' ' + f(q.y)).join('L');
    const out = [], boxes = [{ x: 0, y: 0, w: 330, h: 60 }, { x: 0, y: H - 74, w: W, h: 74 }];
    // The road itself: no label on it.
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(hyp(a, b) / 8));
      for (let j = 0; j <= n; j++) {
        const x = a.x + (b.x - a.x) * j / n, y = a.y + (b.y - a.y) * j / n, r = half + 2;
        boxes.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r });
      }
    }

    // Label that steps away from the others, from the road and from the title / legend bands: first
    // outwards, then also sideways; if no spot is free, the one with the least overlap.
    const overlap = b => boxes.reduce((sum, q) => sum + Math.max(0, Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x)) * Math.max(0, Math.min(b.y + b.h, q.y + q.h) - Math.max(b.y, q.y)), 0);
    const place = (x, y, text, dx, dy, st) => {
      const w = text.length * st.size * 0.6 + 12, h = st.size + 8;
      const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, sx = -uy, sy = ux;
      let best = null, bestScore = Infinity;
      search: for (let k = 0; k < 40; k++) for (const side of [0, 1, -1, 2, -2, 3, -3]) {
        const cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, x + ux * (k * 9 + w / 2 * Math.abs(ux)) + sx * side * (h + 2)));
        const cy = Math.max(h / 2 + 2, Math.min(H - h / 2 - 2, y + uy * (k * 9 + h / 2 * Math.abs(uy)) + sy * side * (h + 2)));
        const b = { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
        const score = overlap(b);
        if (score < bestScore) { best = b; bestScore = score; }
        if (!score) break search;
      }
      const b = best;
      boxes.push(b);
      return `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(w)}" height="${h}" rx="4" fill="${st.bg}" stroke="${st.line || 'none'}"/>` +
        `<text x="${f(b.cx)}" y="${f(b.cy + st.size * 0.36)}" text-anchor="middle" font-size="${st.size}" font-weight="${st.weight || 600}" fill="${st.fg}">${esc(text)}</text>`;
    };
    const frame = ch => {                               // screen position + left normal
      const p = plan.at(ch), q = v.to(p);
      return { x: q.x, y: q.y, nx: -p.ty, ny: -p.tx };
    };

    const lanes = plan.junctions.map(j => {             // short stubs where side lanes meet the road
      const c = v.to(plan.at(j.chainage)), a = j.bearing * RAD, r = half + 34;
      return d([c, { x: c.x + Math.sin(a) * r, y: c.y - Math.cos(a) * r }]);
    });
    lanes.forEach(p => out.push(`<path d="${p}" stroke="#1d2733" stroke-width="22" fill="none"/>`));
    lanes.forEach(p => out.push(`<path d="${p}" stroke="#e9ebee" stroke-width="18" fill="none"/>`));
    out.push(`<path d="${d(line)}" fill="none" stroke="#1d2733" stroke-width="${f(2 * half + 4)}" stroke-linejoin="round"/>`,
      `<path d="${d(line)}" fill="none" stroke="#e9ebee" stroke-width="${f(2 * half)}" stroke-linejoin="round" stroke-linecap="butt"/>`,
      `<path d="${d(line)}" fill="none" stroke="#5b6675" stroke-width="1.4" stroke-dasharray="14 5 3 5"/>`);

    // pipeSides: [{ from, side }] from the entry pit on (the sheet's edge change / pages); else pipeSide.
    const spans = Array.isArray(o.pipeSides) && o.pipeSides.length ? [...o.pipeSides].sort((a, b) => a.from - b.from) : null;
    const sideAt = ch => {
      if (!spans) return o.pipeSide === 'left' ? 1 : -1;
      let s = spans[0].side;
      for (const span of spans) if (ch >= span.from - 1e-6) s = span.side;
      return s === 'left' ? 1 : -1;
    };
    let pipe;
    if (!spans || spans.length === 1) pipe = offsetPath(line, sideAt(0) * half * 0.68);
    else {                                              // one piece a side, joined across the road
      const cum = [0];
      for (let i = 1; i < plan.xy.length; i++) cum.push(cum[i - 1] + hyp(plan.xy[i - 1], plan.xy[i]));
      const cuts = spans.map(span => span.from).filter(c => c > 1e-6 && c < plan.length - 1e-6);
      pipe = [];
      let start = 0;
      for (const end of [...cuts, plan.length]) {
        const pts = [v.to(plan.at(start)), ...plan.xy.filter((p, i) => cum[i] > start + 1e-6 && cum[i] < end - 1e-6).map(v.to), v.to(plan.at(end))];
        pipe.push(...offsetPath(pts, sideAt((start + end) / 2) * half * 0.68));
        start = end;
      }
    }
    const pipeColour = o.pipeColour || '#0a9bdc';       // the pipe size's colour (pipe-colours.ts)
    out.push(`<path d="${d(pipe)}" fill="none" stroke="${pipeColour}" stroke-width="4" stroke-linejoin="round"/>`);

    const pit = (name, ll, end, color) => {
      const q = v.to(plan.toXY(ll));
      out.push(`<path d="${d([q, end])}" stroke="${color}" stroke-width="2" stroke-dasharray="4 3" fill="none"/>`,
        `<circle cx="${f(q.x)}" cy="${f(q.y)}" r="8" fill="${color}" stroke="#fff" stroke-width="2.5"/>`);
      boxes.push({ x: q.x - 9, y: q.y - 9, w: 18, h: 18 });
      return q;
    };
    const qe = pit('ENTRY PIT', plan.entry, pipe[0], '#15803d');
    const qx = pit('EXIT PIT', plan.exit, pipe[pipe.length - 1], '#c81e1e');
    const away = (q, inner) => { const L = hyp(inner, q) || 1; return { x: (q.x - inner.x) / L, y: (q.y - inner.y) / L }; };
    const pitLabel = (q, ch, t, bg) => {
      const a = away(q, v.to(plan.at(ch)));
      out.push(place(q.x + a.x * 14, q.y + a.y * 14, t, a.x, a.y, { size: 13, weight: 700, bg, fg: '#fff' }));
    };
    const inset = Math.min(plan.length / 2, 90 / v.s);
    pitLabel(qe, inset, 'ENTRY PIT', '#15803d');
    pitLabel(qx, plan.length - inset, 'EXIT PIT', '#c81e1e');

    // The straight line between the pits first: everything else is drawn over it.
    const straightOn = o.showStraight !== false;
    let straightAt = null;
    if (straightOn) {
      const a = v.to(plan.toXY(plan.entry)), b = v.to(plan.toXY(plan.exit)), L = hyp(a, b) || 1;
      const m = { x: a.x + (b.x - a.x) * 0.4, y: a.y + (b.y - a.y) * 0.4 }, r = v.to(plan.at(plan.length / 2));
      let nx = (b.y - a.y) / L, ny = -(b.x - a.x) / L;          // label goes to the side away from the road
      if ((r.x - m.x) * nx + (r.y - m.y) * ny > 0) { nx = -nx; ny = -ny; }
      out.push(`<path d="${d([a, b])}" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="9 6" fill="none"/>`);
      straightAt = { m, nx, ny };
    }

    // Each stretch's length next, right beside the road, in its own colour (before the landmarks take the room).
    plan.segments.forEach(g => {
      if (g.length * v.s < 60) return;
      const w2 = 28, free = t => { const q = frame(g.from + g.length * t);   // slide along the road to a free spot
        return !boxes.some(b => q.x - w2 < b.x + b.w && b.x < q.x + w2 && q.y - 10 < b.y + b.h && b.y < q.y + 10); };
      const c = frame(g.from + g.length * ([0.5, 0.42, 0.58, 0.34, 0.66, 0.25, 0.75].find(free) || 0.5));
      out.push(place(c.x + c.nx * (half + 3), c.y + c.ny * (half + 3), g.length.toFixed(1) + ' m', c.nx, c.ny, { size: 12, weight: 700, bg: '#f5f3ff', line: '#7c3aed', fg: '#5b21b6' }));
    });

    plan.bends.forEach(b => {
      const c = frame(b.chainage), sg = b.side === 'left' ? -1 : 1;   // outside of the bend
      out.push(`<circle cx="${f(c.x)}" cy="${f(c.y)}" r="6" fill="#fff" stroke="#f76b00" stroke-width="3"/>`,
        place(c.x + c.nx * sg * (half + 8), c.y + c.ny * sg * (half + 8), `Bend ${b.no} · ${b.angle.toFixed(0)}°`, c.nx * sg, c.ny * sg, { size: 12, bg: '#fff4ea', line: '#f76b00', fg: '#a34400' }));
    });

    // How far along the road (screen) a point is: labels of one side keep the landmarks' order.
    const cumScreen = [0];
    for (let i = 1; i < line.length; i++) cumScreen.push(cumScreen[i - 1] + hyp(line[i - 1], line[i]));
    const along = (px, py) => {
      let best = { d: Infinity, s: 0 };
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], L = hyp(a, b) || 1;
        const t = Math.max(0, Math.min(1, ((px - a.x) * (b.x - a.x) + (py - a.y) * (b.y - a.y)) / (L * L)));
        const dd = Math.hypot(a.x + t * (b.x - a.x) - px, a.y + t * (b.y - a.y) - py);
        if (dd < best.d) best = { d: dd, s: cumScreen[i - 1] + t * L };
      }
      return best.s;
    };

    // Landmarks typed by the user. Drawn at right angles to the road, so they follow every bend.
    // Their labels go outwards, else forwards along the road, never ahead of the next landmark's.
    const marks = [];
    (o.landmarks || []).forEach(m => {
      if (m.chainage > plan.length + 1e-6) return;
      const c = frame(m.chainage), p = plan.at(m.chainage);
      [['left', 1], ['right', -1]].forEach(([s, sg]) => {
        const name = (m[s] || '').trim(), raw = m[s + 'Offset'];
        const has = raw !== '' && raw !== null && raw !== undefined && isFinite(raw) && Number(raw) >= 0;
        if (!name && !has) return;
        const nx = c.nx * sg, ny = c.ny * sg, fromPipe = o.offsetFrom !== 'edge';
        const base = fromPipe ? sideAt(m.chainage) * sg * half * 0.68 : half + 2;       // where the tape starts
        const r1 = base, r2 = has ? base + Math.max(Number(raw) * lat, 6) : half + 14;
        marks.push({ side: s, chainage: m.chainage, nx, ny, tx: p.tx, ty: -p.ty, x1: c.x + nx * r1, y1: c.y + ny * r1, x2: c.x + nx * r2, y2: c.y + ny * r2,
          text: (name || 'Offset') + (has ? ' ' + Number(raw) : '') });
      });
    });
    const tapes = [], labels = [];
    marks.forEach(k => boxes.push({ x: k.x2 - 4, y: k.y2 - 4, w: 8, h: 8 }));
    ['left', 'right'].forEach(s => {
      let last = -Infinity;
      marks.filter(k => k.side === s).sort((a, b) => a.chainage - b.chainage).forEach(k => {
        const st = { size: 12, weight: 700, bg: '#fff', line: '#c9ced6', fg: '#111827' };
        const w = k.text.length * st.size * 0.6 + 12, h = st.size + 8;
        let pick = null, pickScore = Infinity, any = null, anyScore = Infinity;
        search: for (let step = 0; step < 40; step++) for (const shift of [0, 1, 2, 3, 4, -1, -2]) {
          const cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, k.x2 + k.nx * (8 + step * 9 + w / 2 * Math.abs(k.nx)) + k.tx * shift * (h + 2)));
          const cy = Math.max(h / 2 + 2, Math.min(H - h / 2 - 2, k.y2 + k.ny * (8 + step * 9 + h / 2 * Math.abs(k.ny)) + k.ty * shift * (h + 2)));
          const b = { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy }, score = overlap(b), inOrder = along(cx, cy) >= last - 2;
          if (score < anyScore) { any = b; anyScore = score; }
          if (inOrder && score < pickScore) { pick = b; pickScore = score; }
          if (inOrder && !score) break search;
        }
        const b = pick || any;
        boxes.push(b);
        last = Math.max(last, along(b.cx, b.cy));
        tapes.push(`<path d="M${f(k.x1)} ${f(k.y1)}L${f(k.x2)} ${f(k.y2)}" stroke="#111827" stroke-width="1.6"/>`);
        // A label moved off its point keeps a thin line back to it.
        const ex = Math.max(b.x, Math.min(k.x2, b.x + b.w)), ey = Math.max(b.y, Math.min(k.y2, b.y + b.h));
        if (Math.hypot(ex - k.x2, ey - k.y2) > 8) tapes.push(`<path d="M${f(k.x2)} ${f(k.y2)}L${f(ex)} ${f(ey)}" stroke="#6b7280" stroke-width="1"/>`);
        tapes.push(`<circle cx="${f(k.x2)}" cy="${f(k.y2)}" r="3" fill="#111827"/>`);
        labels.push(`<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(w)}" height="${h}" rx="4" fill="${st.bg}" stroke="${st.line}"/>` +
          `<text x="${f(b.cx)}" y="${f(b.cy + st.size * 0.36)}" text-anchor="middle" font-size="${st.size}" font-weight="${st.weight}" fill="${st.fg}">${esc(k.text)}</text>`);
      });
    });
    out.push(...tapes, ...labels);

    // Tee points: branch line at right angles to the pipe.
    const tees = (o.tees || []).filter(t => t.chainage <= plan.length + 1e-6);
    tees.forEach((t, i) => {
      const c = frame(t.chainage), sg = t.side === 'left' ? 1 : -1, off = Number(t.offset) || 0;
      const nx = c.nx * sg, ny = c.ny * sg, b0 = sideAt(t.chainage) * sg * half * 0.68, b1 = b0 + Math.max(off * lat, 26);
      const x = c.x + nx * b0, y = c.y + ny * b0;
      boxes.push({ x: x - 11, y: y - 11, w: 22, h: 22 });
      out.push(`<path d="M${f(x)} ${f(y)}L${f(c.x + nx * b1)} ${f(c.y + ny * b1)}" stroke="#1d4ed8" stroke-width="4"/>`,
        `<circle cx="${f(x)}" cy="${f(y)}" r="9" fill="#1d4ed8" stroke="#fff" stroke-width="2"/><text x="${f(x)}" y="${f(y + 4)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">T</text>`,
        place(c.x + nx * (b1 + 5), c.y + ny * (b1 + 5), `Tee ${i + 1} · ${off} m`, nx, ny, { size: 12, weight: 700, bg: '#e8effe', line: '#1d4ed8', fg: '#1a3fae' }));
    });

    if (straightAt) out.push(place(straightAt.m.x + straightAt.nx * 8, straightAt.m.y + straightAt.ny * 8, `Straight ${plan.straight.toFixed(1)} m`, straightAt.nx, straightAt.ny, { size: 12, bg: '#eff5ff', line: '#2563eb', fg: '#1a3fae' }));
    if (o.roadName) out.push(`<text x="20" y="32" font-size="18" font-weight="700" fill="#0b2545">${esc(o.roadName)}</text>`);
    out.push(`<text x="20" y="${o.roadName ? 52 : 30}" font-size="13" fill="#4b5563">Along road ${plan.length.toFixed(1)} m · Straight ${plan.straight.toFixed(1)} m</text>`);

    // legend: only what this drawing contains
    const dot = c => x => `<circle cx="${x + 9}" cy="${H - 54}" r="6" fill="${c}"/>`;
    const dash = (c, w, da) => x => `<path d="M${x} ${H - 54}h20" stroke="${c}" stroke-width="${w}"${da ? ` stroke-dasharray="${da}"` : ''}/>`;
    const ring = x => `<circle cx="${x + 9}" cy="${H - 54}" r="5" fill="#fff" stroke="#f76b00" stroke-width="3"/>`;
    let lx = 20;
    [['Entry pit', dot('#15803d'), 1], ['Exit pit', dot('#c81e1e'), 1], ['Pipe', dash(pipeColour, 4), 1], ['Straight line', dash('#2563eb', 2.5, '6 4'), straightOn],
      ['Bend', ring, plan.bends.length], ['Tee point', dot('#1d4ed8'), tees.length],
      ['Offset', dash('#111827', 1.6), (o.landmarks || []).some(m => (m.left || '').trim() || (m.right || '').trim())]]
      .filter(k => k[2]).forEach(([t, draw]) => {
        out.push(draw(lx), `<text x="${lx + 26}" y="${H - 50}" font-size="12" fill="#1d2733">${t}</text>`);
        lx += 26 + t.length * 7 + 22;
      });

    // north arrow + scale bar
    out.push(`<path d="M${W - 34} 20l9 26l-9 -6l-9 6z" fill="#0b2545"/><text x="${W - 34}" y="62" text-anchor="middle" font-size="13" font-weight="700" fill="#0b2545">N</text>`);
    const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].filter(n => n * v.s <= 160).pop() || 1;
    out.push(`<path d="M20 ${H - 26}v6h${f(nice * v.s)}v-6" fill="none" stroke="#1d2733" stroke-width="1.6"/><text x="${f(28 + nice * v.s)}" y="${H - 18}" font-size="12" fill="#1d2733">${nice} m</text>`);
    // Left, after the scale: clear of anything drawn over the page's bottom-right corner.
    out.push(`<text x="${f(110 + nice * v.s)}" y="${H - 18}" font-size="11" fill="#4b5563">${o.source === 'map' ? 'Road data © OpenStreetMap contributors' : ''}${exaggerated ? ' · Road width and offsets enlarged to be readable.' : ''}</text>`);

    if (o.editable) line.forEach((q, i) =>
      out.push(`<circle data-handle="${i}" cx="${f(q.x)}" cy="${f(q.y)}" r="9" fill="#f76b00" stroke="#fff" stroke-width="3" style="cursor:grab"/>`));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Inter,Arial,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>${out.join('')}</svg>`;
  }

  return { processRoute, straightRoad, buildPlan, suggestLandmarks, renderSvg, makeView, parsePoint, distance };
})();
