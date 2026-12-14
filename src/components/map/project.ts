import type { Bounds } from "@/lib/zoom"
import type { MapLayers } from "@/types/map-layers"
import type { LanduseKind, SuburbMapData } from "@/types/suburb"

import {
  mercator,
  pathBounds,
  pathString,
  type Projection,
  type Drawable,
} from "./mercator"

export interface ProjectedSuburb {
  id: string
  name: string
  d: string
  bounds: Bounds
  width: number
  height: number
  label: [number, number]
}

export interface ProjectedCouncil {
  lga: string
  d: string
  bounds: Bounds
}

export interface ProjectedLanduse {
  kind: LanduseKind
  d: string
}

export interface ProjectedFill {
  key: string
  d: string
  className?: string
  color?: string
  image?: string
  // Each suburb's path on its own, for an image fill.
  parts: { id: string; d: string }[]
}

export interface ProjectedOutline {
  key: string
  d: string
}

export interface ProjectedMarker {
  key: string
  x: number
  y: number
  src: string
  label: string
}

export interface ProjectedLabel {
  key: string
  text: string
  x: number
  y: number
  // The room the label has, in unzoomed pixels.
  width: number
  height: number
}

export interface ProjectedBase {
  projection: Projection
  suburbs: ProjectedSuburb[]
  councils: ProjectedCouncil[]
  surrounds: string
  land: string
  landuse: ProjectedLanduse[]
}

export interface ProjectedLayers {
  fills: ProjectedFill[]
  outlines: ProjectedOutline[]
  markers: ProjectedMarker[]
  labels: ProjectedLabel[]
  values?: ReadonlyMap<string, string>
}

// d3's default scale, which fitting multiplies up from.
const BASE_SCALE = 150

// The same maths as d3's fitSize.
function fitMercator(
  drawable: Drawable,
  width: number,
  height: number,
): Projection {
  const [[x0, y0], [x1, y1]] = pathBounds(drawable, mercator(BASE_SCALE, 0, 0))
  const k = Math.min(width / (x1 - x0), height / (y1 - y0))

  return mercator(
    BASE_SCALE * k,
    (width - k * (x1 + x0)) / 2,
    (height - k * (y1 + y0)) / 2,
  )
}

// Fits the suburbs to the viewport and projects the base map to SVG path
// strings, bounding box sizes and label positions, all in unzoomed pixels.
export function projectBase(
  { suburbs, councils, surrounds, land, landuse }: SuburbMapData,
  width: number,
  height: number,
): ProjectedBase {
  const projection = fitMercator(
    { type: "FeatureCollection", features: suburbs },
    width,
    height,
  )

  const projectedSuburbs = suburbs.map((s) => {
    const bounds = pathBounds(s, projection)
    const [[x0, y0], [x1, y1]] = bounds

    return {
      id: s.properties.id,
      name: s.properties.name,
      d: pathString(s, projection),
      bounds,
      width: x1 - x0,
      height: y1 - y0,
      label: projection([s.properties.lx, s.properties.ly]),
    }
  })

  return {
    projection,
    suburbs: projectedSuburbs,
    councils: councils.map((c) => ({
      lga: c.properties.lga,
      d: pathString(c, projection),
      bounds: pathBounds(c, projection),
    })),
    surrounds: pathString(surrounds, projection),
    land: pathString(land, projection),
    landuse: landuse.map((l) => ({
      kind: l.properties.kind,
      d: pathString(l, projection),
    })),
  }
}

// Separate from the base so changing layers skips re-projecting every
// suburb. Fills reuse the projected suburb paths.
export function projectLayers(
  { fills, outlines, markers, labels = [], values }: MapLayers,
  { suburbs, projection }: ProjectedBase,
): ProjectedLayers {
  return {
    fills: fills.map((f) => {
      const parts = suburbs
        .filter((s) => f.ids.has(s.id))
        .map((s) => ({ id: s.id, d: s.d }))

      return {
        key: f.key,
        className: f.className,
        color: f.color,
        image: f.image,
        d: parts.map((p) => p.d).join(""),
        parts: f.image ? parts : [],
      }
    }),
    outlines: outlines.map((o) => ({
      key: o.key,
      d: pathString(o.feature, projection),
    })),
    markers: markers.map((m) => {
      const [x, y] = projection(m.coords)

      return { key: m.key, x, y, src: m.src, label: m.label }
    }),
    labels: labels.map((l) => {
      const [x, y] = projection(l.coords)
      const [x0, y1] = projection(l.bounds[0])
      const [x1, y0] = projection(l.bounds[1])

      return { key: l.key, text: l.text, x, y, width: x1 - x0, height: y1 - y0 }
    }),
    values,
  }
}
