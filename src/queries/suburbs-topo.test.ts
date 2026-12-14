import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { type MapTopology, mergeSuburbs, toSuburbMap } from "./suburbs-topo"

// SAFETY: the build script writes this file as a MapTopology.
const topology = JSON.parse(
  readFileSync("public/sydney-suburbs.topo.json", "utf-8"),
) as MapTopology

describe("toSuburbMap", () => {
  it("reads the same land and council outlines as merging the suburbs", () => {
    const data = toSuburbMap(topology)

    expect(data.land.geometry).toStrictEqual(
      mergeSuburbs(topology, () => "land").get("land"),
    )
    expect(
      new Map(data.councils.map((c) => [c.properties.lga, c.geometry])),
    ).toStrictEqual(mergeSuburbs(topology, (s) => s.lga))
  })
})
