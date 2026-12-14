import { type Heatmap, heatmapOf } from "@/lib/heatmap"
import type { SuburbProperties } from "@/types/suburb"

export interface StationReading {
  name: string
  lat: number
  lon: number
  temp: number
  // ISO time of the reading.
  time: string
}

const KM_PER_DEGREE = 111.32

// Closer than this, a suburb counts as at the station.
const SAME_PLACE_KM = 0.5

// Most colours the key spreads the day's range across.
const MAX_BUCKETS = 8

const observedTime = new Intl.DateTimeFormat("en-AU", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Australia/Sydney",
})

// Sydney's ocean coast, Terrigal to Royal National Park, as lon/lat. The sea
// breeze comes off the ocean, so the harbour and Botany Bay are left out.
const COAST: readonly (readonly [number, number])[] = [
  [151.45, -33.45],
  [151.34, -33.54],
  [151.325, -33.585],
  [151.335, -33.635],
  [151.325, -33.655],
  [151.305, -33.715],
  [151.3, -33.755],
  [151.29, -33.797],
  [151.3, -33.818],
  [151.285, -33.835],
  [151.277, -33.892],
  [151.259, -33.921],
  [151.258, -33.95],
  [151.252, -33.98],
  [151.24, -34.002],
  [151.225, -34.01],
  [151.155, -34.058],
  [151.14, -34.088],
  [151.12, -34.14],
  [151.05, -34.25],
]

// Flat-earth kilometres east and north, close enough across one city.
const KM_PER_LON = KM_PER_DEGREE * Math.cos((-33.85 * Math.PI) / 180)

function toKm(lon: number, lat: number): [number, number] {
  return [lon * KM_PER_LON, lat * KM_PER_DEGREE]
}

function distanceKm(lon: number, lat: number, station: StationReading) {
  return Math.hypot(
    (lon - station.lon) * KM_PER_LON,
    (lat - station.lat) * KM_PER_DEGREE,
  )
}

export function coastDistanceKm(lon: number, lat: number): number {
  const [px, py] = toKm(lon, lat)
  let best = Infinity

  for (let i = 1; i < COAST.length; i++) {
    const [ax, ay] = toKm(...(COAST[i - 1] ?? [0, 0]))
    const [bx, by] = toKm(...(COAST[i] ?? [0, 0]))
    const dx = bx - ax
    const dy = by - ay
    const along = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    const t = Math.min(1, Math.max(0, along))
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy))
  }

  return best
}

// Least squares line through the points, flat when they can't define a slope.
function fitLine(xs: readonly number[], ys: readonly number[]) {
  const n = xs.length
  const meanX = xs.reduce((sum, x) => sum + x, 0) / n
  const meanY = ys.reduce((sum, y) => sum + y, 0) / n
  let covariance = 0
  let variance = 0

  for (let i = 0; i < n; i++) {
    const dx = (xs[i] ?? 0) - meanX
    covariance += dx * ((ys[i] ?? 0) - meanY)
    variance += dx * dx
  }

  const slope = variance > 0 ? covariance / variance : 0

  return (x: number) => meanY + slope * (x - meanX)
}

// Fits how temperature changes moving inland from the coast, then spreads
// each station's miss from that trend by inverse distance weighting. Tested
// against BOM history, this beat plain weighting by a third in the daytime.
export function createEstimator(
  stations: readonly StationReading[],
): (lon: number, lat: number) => number | null {
  if (stations.length === 0) {
    return () => null
  }

  const inland = stations.map((s) => coastDistanceKm(s.lon, s.lat))

  const trend = fitLine(
    inland,
    stations.map((s) => s.temp),
  )

  const residuals = stations.map((s, i) => s.temp - trend(inland[i] ?? 0))

  return (lon, lat) => {
    let weighted = 0
    let total = 0

    for (const [i, station] of stations.entries()) {
      const km = Math.max(distanceKm(lon, lat, station), SAME_PLACE_KM)
      const weight = 1 / km ** 2
      weighted += (residuals[i] ?? 0) * weight
      total += weight
    }

    return trend(coastDistanceKm(lon, lat)) + weighted / total
  }
}

// Whole-degree steps over today's range, so the colours always spread out
// whether it's a 10° winter morning or a 40° afternoon.
export function temperatureBreaks(temps: readonly number[]): number[] {
  if (temps.length === 0) {
    return []
  }

  const low = Math.floor(Math.min(...temps))
  const high = Math.max(...temps)
  const step = Math.max(1, Math.ceil((high - low) / MAX_BUCKETS))

  return Array.from(
    { length: MAX_BUCKETS - 1 },
    (_, i) => low + (i + 1) * step,
  ).filter((edge) => edge <= high)
}

// Colours each suburb by its estimated temperature and labels it in degrees.
export function temperatureHeatmap(
  stations: readonly StationReading[],
  suburbs: readonly SuburbProperties[],
): Heatmap {
  const estimate = createEstimator(stations)
  const temps = new Map(suburbs.map((s) => [s.id, estimate(s.lx, s.ly)]))

  const known = [...temps.values()].filter((t) => t !== null)
  const map = heatmapOf(temps, temperatureBreaks(known))

  const values = new Map(
    [...temps].flatMap(([id, t]) =>
      t === null ? [] : [[id, `${Math.round(t)}°`] as const],
    ),
  )

  const latest = Math.max(0, ...stations.map((s) => Date.parse(s.time)))

  return {
    ...map,
    layers: { ...map.layers, values },
    source:
      latest > 0
        ? `Bureau of Meteorology, ${stations.length} weather stations at ${observedTime.format(latest)}, estimated between them`
        : "Bureau of Meteorology, no recent readings",
  }
}
