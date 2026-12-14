import { describe, expect, it } from "vitest"

import type { SuburbProperties } from "@/types/suburb"

import {
  coastDistanceKm,
  createEstimator,
  type StationReading,
  temperatureBreaks,
  temperatureHeatmap,
} from "./temperature"

const PENRITH: StationReading = {
  name: "Penrith",
  lat: -33.72,
  lon: 150.68,
  temp: 36,
  time: "2026-12-14T00:30:00.000Z",
}

const AIRPORT: StationReading = {
  name: "Sydney Airport",
  lat: -33.95,
  lon: 151.17,
  temp: 26,
  time: "2026-12-14T00:20:00.000Z",
}

const OLYMPIC_PARK: StationReading = {
  name: "Sydney Olympic Park",
  lat: -33.83,
  lon: 151.07,
  temp: 31,
  time: "2026-12-14T00:30:00.000Z",
}

function suburb(id: string, lx: number, ly: number): SuburbProperties {
  return { id, name: id, lga: "Test", lx, ly }
}

describe("coastDistanceKm", () => {
  it("is near zero on the beach and grows inland", () => {
    expect(coastDistanceKm(151.277, -33.892)).toBeLessThan(1)
    expect(coastDistanceKm(150.68, -33.72)).toBeGreaterThan(50)
  })
})

describe("createEstimator", () => {
  it("matches a station's reading right beside it", () => {
    const estimate = createEstimator([PENRITH, AIRPORT, OLYMPIC_PARK])

    expect(estimate(150.68, -33.72)).toBeCloseTo(36, 0)
  })

  it("follows the inland warming between stations", () => {
    const estimate = createEstimator([PENRITH, AIRPORT, OLYMPIC_PARK])
    const west = estimate(150.85, -33.8) ?? 0
    const east = estimate(151.25, -33.9) ?? 0

    expect(west).toBeGreaterThan(east)
  })

  it("has nothing to say without stations", () => {
    expect(createEstimator([])(151, -33.8)).toBeNull()
  })
})

describe("temperatureBreaks", () => {
  it("steps by whole degrees across the range", () => {
    expect(temperatureBreaks([25.5, 30])).toStrictEqual([26, 27, 28, 29, 30])
  })

  it("widens the steps to fit a big range in eight colours", () => {
    expect(temperatureBreaks([20, 40])).toStrictEqual([23, 26, 29, 32, 35, 38])
  })

  it("has no edges without readings", () => {
    expect(temperatureBreaks([])).toStrictEqual([])
  })
})

describe("temperatureHeatmap", () => {
  it("labels each suburb in whole degrees and dates the readings", () => {
    const map = temperatureHeatmap(
      [PENRITH, AIRPORT],
      [suburb("west", 150.68, -33.72), suburb("east", 151.17, -33.95)],
    )

    expect(map.layers.values).toStrictEqual(
      new Map([
        ["west", "36°"],
        ["east", "26°"],
      ]),
    )
    expect(map.source).toBe(
      "Bureau of Meteorology, 2 weather stations at 11:30 am, estimated between them",
    )
  })

  it("greys every suburb without readings", () => {
    const map = temperatureHeatmap([], [suburb("a", 151, -33.8)])

    expect(map.hasNoData).toBeTruthy()
    expect(map.layers.values?.size).toBe(0)
  })
})
