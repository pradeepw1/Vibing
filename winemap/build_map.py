#!/usr/bin/env python3
"""Turn the world-atlas country outlines into SVG paths for the wine map.

You only need this if you want to rebuild map-data.js. Get the source file with
    npm pack world-atlas@2.0.2 && tar -xzf world-atlas-2.0.2.tgz
then run
    python3 build_map.py package/countries-50m.json
The outlines come from Natural Earth, which is public domain.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

WIDTH = 2000
LAT_TOP, LAT_BOTTOM = 84.0, -57.0  # Antarctica is left out: no vineyards there
SKIP = {"Antarctica"}
MIN_RING_AREA = 0.6  # drop specks smaller than this (in map units squared)
TOLERANCE = 0.2  # how far (map units) a line may move when points are removed


def natural_earth(lon: float, lat: float) -> tuple[float, float]:
    """Natural Earth I projection. app.js has the same formula for the wine dots."""
    lam, phi = math.radians(lon), math.radians(lat)
    p2 = phi * phi
    p4 = p2 * p2
    x = lam * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
    y = phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
    return x, y


X_MAX = natural_earth(180, 0)[0]
SCALE = WIDTH / (2 * X_MAX)
Y_TOP = natural_earth(0, LAT_TOP)[1]
HEIGHT = (Y_TOP - natural_earth(0, LAT_BOTTOM)[1]) * SCALE


def to_map(lon: float, lat: float) -> tuple[float, float]:
    x, y = natural_earth(lon, lat)
    return (x + X_MAX) * SCALE, (Y_TOP - y) * SCALE


def decode_arcs(topo: dict) -> list[list[tuple[float, float]]]:
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        points = []
        for dx, dy in arc:
            x += dx
            y += dy
            points.append((x * sx + tx, y * sy + ty))
        arcs.append(points)
    return arcs


def ring_points(indexes: list[int], arcs: list) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    for i in indexes:
        arc = arcs[i] if i >= 0 else arcs[~i][::-1]
        points.extend(arc[1:] if points else arc)
    return points


def split_at_date_line(ring: list[tuple[float, float]]) -> list[list[tuple[float, float]]]:
    """Cut rings that cross 180 degrees (Russia, Alaska, Fiji), or they draw lines across the map."""
    offset = 0.0
    unwrapped = [ring[0]]
    for (x0, _), (x1, y1) in zip(ring, ring[1:]):
        if x1 - x0 > 180:
            offset -= 360
        elif x0 - x1 > 180:
            offset += 360
        unwrapped.append((x1 + offset, y1))
    if all(-180 <= x <= 180 for x, _ in unwrapped):
        return [unwrapped]
    pieces = []
    for shift in (0, 360, -360):
        piece = [(x + shift, y) for x, y in unwrapped]
        for limit, side in ((180, 1), (-180, -1)):
            piece = clip(piece, limit, side)
        if len(piece) > 2:
            pieces.append(piece)
    return pieces


def clip(ring: list[tuple[float, float]], limit: float, side: int) -> list[tuple[float, float]]:
    """Keep the part of a ring on one side of a meridian."""
    kept = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        a_in, b_in = (limit - a[0]) * side >= 0, (limit - b[0]) * side >= 0
        if a_in:
            kept.append(a)
        if a_in != b_in:
            kept.append((limit, a[1] + (b[1] - a[1]) * (limit - a[0]) / (b[0] - a[0])))
    return kept


def simplify(points: list[tuple[float, float]], tolerance: float = TOLERANCE) -> list[tuple[float, float]]:
    """Douglas-Peucker: drop points that barely change the shape."""
    if len(points) < 8:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        (ax, ay), (bx, by) = points[first], points[last]
        length = math.hypot(bx - ax, by - ay)
        worst, at = 0.0, 0
        for i in range(first + 1, last):
            px, py = points[i]
            if length:
                dist = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length
            else:  # closed ring: first and last are the same point
                dist = math.hypot(px - ax, py - ay)
            if dist > worst:
                worst, at = dist, i
        if worst > tolerance:
            keep[at] = True
            stack += [(first, at), (at, last)]
    return [p for p, k in zip(points, keep) if k]


def area(points: list[tuple[float, float]]) -> float:
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1]))) / 2


def path_of(points: list[tuple[float, float]]) -> str:
    """Compact path: absolute start, then relative steps in tenths."""
    tenths = [(round(x * 10), round(y * 10)) for x, y in points]
    steps = []
    px, py = tenths[0]
    for x, y in tenths[1:]:
        if (x, y) != (px, py):
            steps.append(f"{_num(x - px)} {_num(y - py)}")
            px, py = x, y
    if len(steps) < 2:
        return ""
    return f"M{_num(tenths[0][0])} {_num(tenths[0][1])}l{' '.join(steps)}z"


def _num(tenth: int) -> str:
    text = f"{tenth / 10:.1f}"
    if text.endswith(".0"):
        text = text[:-2]
    return text.replace("0.", ".", 1) if text.startswith(("0.", "-0.")) else text


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    topo = json.loads(Path(sys.argv[1]).read_text("utf-8"))
    arcs = decode_arcs(topo)
    countries = []
    for geometry in topo["objects"]["countries"]["geometries"]:
        name = geometry.get("properties", {}).get("name", "")
        if name in SKIP or "arcs" not in geometry:
            continue
        polygons = geometry["arcs"] if geometry["type"] == "MultiPolygon" else [geometry["arcs"]]
        rings = []
        for polygon in polygons:
            for indexes in polygon:
                for piece in split_at_date_line(ring_points(indexes, arcs)):
                    pts = [to_map(lon, max(lat, LAT_BOTTOM - 3)) for lon, lat in piece]
                    rings.append((area(pts), pts))
        if not rings:
            continue
        biggest = max(rings, key=lambda r: r[0])
        keep = [r for r in rings if r[0] >= MIN_RING_AREA or r is biggest]
        d = "".join(path_of(simplify(pts)) for _, pts in keep)
        if d:
            countries.append([name, d])

    out = Path(__file__).with_name("map-data.js")
    meta = {"width": WIDTH, "height": round(HEIGHT, 1), "scale": SCALE, "xMax": X_MAX, "yTop": Y_TOP}
    body = ",\n".join(json.dumps(c, ensure_ascii=False, separators=(",", ":")) for c in countries)
    out.write_text(
        "// Built by build_map.py from Natural Earth outlines (public domain). Do not edit by hand.\n"
        f"window.WORLD = Object.assign({json.dumps(meta)}, {{ countries: [\n{body}\n] }});\n",
        "utf-8",
    )
    print(f"{len(countries)} countries, {out.stat().st_size / 1024:.0f} KB -> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
