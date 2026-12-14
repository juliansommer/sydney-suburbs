import type { Feature, MultiPolygon, Polygon } from "geojson"

// Suburbs filled in one colour, drawn over the land use.
export interface FillLayer {
  key: string
  ids: ReadonlySet<string>
  // A Tailwind fill class, or a CSS colour for colours picked at runtime.
  className?: string
  color?: string
  // A picture covering each suburb in the layer, in place of the fill colour.
  image?: string
}

// A merged shape outlined over the suburb borders.
export interface OutlineLayer {
  key: string
  feature: Feature<Polygon | MultiPolygon>
}

// An image pinned to a lon/lat point, drawn at a fixed size on screen.
export interface MapMarker {
  key: string
  coords: [number, number]
  src: string
  label: string
}

// A name pinned to a lon/lat point, shown once the zoom gives it `bounds`
// (a lon/lat box) room enough for the text.
export interface MapLabel {
  key: string
  coords: [number, number]
  bounds: [[number, number], [number, number]]
  text: string
}

export interface MapLayers {
  fills: FillLayer[]
  outlines: OutlineLayer[]
  markers: MapMarker[]
  // Area names, drawn over the suburb names, which dim to let them read.
  labels?: MapLabel[]
  // A short figure shown under each suburb's name, e.g. "31°", by suburb id.
  values?: ReadonlyMap<string, string>
}
