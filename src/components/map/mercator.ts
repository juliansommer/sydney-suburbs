import type {
  Feature,
  FeatureCollection,
  MultiPolygon,
  Polygon,
  Position,
} from "geojson"

import type { Bounds } from "@/lib/zoom"

export type Projection = (point: Position) => [number, number]

type Area = Feature<Polygon | MultiPolygon>

export type Drawable = Area | FeatureCollection<Polygon | MultiPolygon>

const RADIANS = Math.PI / 180

// d3's Mercator maths, step for step, so points land on the same floats.
// The map never nears the antimeridian, so d3's longitude wrap is left out.
function mercatorY(phi: number) {
  return Math.log(Math.tan((Math.PI / 2 + phi) / 2))
}

export function mercator(k: number, x: number, y: number): Projection {
  // d3 recentres on (0, 0), whose y is a hair off zero in floating point.
  const dy = y - (0 - k * mercatorY(0))

  return ([lon = 0, lat = 0]) => [
    x + k * (lon * RADIANS),
    dy - k * mercatorY(lat * RADIANS),
  ]
}

function rings(drawable: Drawable): Position[][] {
  const areas =
    drawable.type === "FeatureCollection" ? drawable.features : [drawable]

  return areas.flatMap(({ geometry }) =>
    geometry.type === "Polygon"
      ? geometry.coordinates
      : geometry.coordinates.flat(),
  )
}

// Rounds like d3's geoPath, to three decimals.
function round(n: number) {
  return Math.round(n * 1000) / 1000
}

// The same SVG path string d3's geoPath draws. Each ring's closing point
// repeats its first, so it is skipped and the ring closed with Z instead.
export function pathString(drawable: Drawable, projection: Projection): string {
  let d = ""

  for (const ring of rings(drawable)) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [x, y] = projection(ring[i] ?? [0, 0])
      d += `${i === 0 ? "M" : "L"}${round(x)},${round(y)}`
    }

    d += "Z"
  }

  return d
}

export function pathBounds(drawable: Drawable, projection: Projection): Bounds {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity

  for (const ring of rings(drawable)) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [x, y] = projection(ring[i] ?? [0, 0])
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  }

  return [
    [x0, y0],
    [x1, y1],
  ]
}
