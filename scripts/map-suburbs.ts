// The map's suburbs, read from its TopoJSON file.

import { readFile } from "node:fs/promises"

import { mergeArcs } from "topojson-client"
import type {
  GeometryCollection,
  MultiPolygon,
  Polygon,
  Topology,
} from "topojson-specification"
import { array, object, parse, string } from "valibot"

import { root } from "./download.ts"

export const topoPath = `${root}public/sydney-suburbs.topo.json`

const topoSuburbs = object({
  objects: object({
    suburbs: object({
      geometries: array(
        object({
          properties: object({
            id: string(),
            name: string(),
            lga: string(),
          }),
        }),
      ),
    }),
  }),
})

export interface MapSuburb {
  id: string
  name: string
  lga: string
}

// The map's suburbs, so the facts always cover exactly the same set.
export async function readMapSuburbs(): Promise<MapSuburb[]> {
  const topo = parse(topoSuburbs, JSON.parse(await readFile(topoPath, "utf-8")))

  return topo.objects.suburbs.geometries
    .map((g) => g.properties)
    .toSorted((a, b) => a.id.localeCompare(b.id))
}

type SuburbArea = (Polygon | MultiPolygon) & { properties: { lga: string } }

// Merges every suburb into the land and each council's suburbs into its
// outline, so the browser doesn't redo it on every load. The merged shapes
// reuse the suburbs' arcs, so they add little to the file.
export function addOutlines(topoJson: string): string {
  // SAFETY: mapshaper writes the suburbs layer as polygons with these properties.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const topology = JSON.parse(topoJson) as Topology<{
    suburbs: GeometryCollection<{ lga: string }>
  }>

  const suburbs = topology.objects.suburbs.geometries.filter(
    (g): g is SuburbArea => g.type === "Polygon" || g.type === "MultiPolygon",
  )

  const byLga = new Map<string, SuburbArea[]>()

  for (const suburb of suburbs) {
    const { lga } = suburb.properties
    byLga.set(lga, [...(byLga.get(lga) ?? []), suburb])
  }

  return JSON.stringify({
    ...topology,
    objects: {
      ...topology.objects,
      land: {
        type: "GeometryCollection",
        geometries: [mergeArcs(topology, suburbs)],
      },
      councils: {
        type: "GeometryCollection",
        geometries: [...byLga].map(([lga, areas]) => ({
          ...mergeArcs(topology, areas),
          properties: { lga },
        })),
      },
    },
  })
}
