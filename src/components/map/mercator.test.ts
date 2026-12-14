import { readFileSync } from "node:fs"

import { geoMercator, geoPath } from "d3-geo"
import { describe, expect, it } from "vitest"

import { type MapTopology, toSuburbMap } from "@/queries/suburbs-topo"

import { projectBase } from "./project"

describe("projectBase on the real map", () => {
  it("draws byte for byte what d3's projection draws", () => {
    const topology: MapTopology = JSON.parse(
      readFileSync("public/sydney-suburbs.topo.json", "utf-8"),
    )

    const data = toSuburbMap(topology)

    const projection = geoMercator().fitSize([390, 700], {
      type: "FeatureCollection",
      features: data.suburbs,
    })

    const path = geoPath(projection)

    const projected = projectBase(data, 390, 700)

    expect(
      projected.suburbs.map((s) => [s.d, s.bounds, s.label]),
    ).toStrictEqual(
      data.suburbs.map((s) => [
        path(s),
        path.bounds(s),
        projection([s.properties.lx, s.properties.ly]),
      ]),
    )
    expect(projected.landuse.map((l) => l.d)).toStrictEqual(
      data.landuse.map((l) => path(l)),
    )
    expect(projected.surrounds).toBe(path(data.surrounds))
  })
})
