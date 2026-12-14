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

// Closer than this, a suburb just takes the station's own reading.
const SAME_PLACE_KM = 0.5

// Most colours the key spreads the day's range across.
const MAX_BUCKETS = 8

const observedTime = new Intl.DateTimeFormat("en-AU", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Australia/Sydney",
})

// Flat-earth distance, close enough across one city.
function distanceKm(lon: number, lat: number, station: StationReading) {
  const dx =
    (lon - station.lon) * KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180)

  const dy = (lat - station.lat) * KM_PER_DEGREE

  return Math.hypot(dx, dy)
}

// Inverse distance weighting: nearer stations count for more, by the square
// of how much nearer they are.
export function interpolate(
  stations: readonly StationReading[],
  lon: number,
  lat: number,
): number | null {
  let weighted = 0
  let total = 0

  for (const station of stations) {
    const km = distanceKm(lon, lat, station)

    if (km < SAME_PLACE_KM) {
      return station.temp
    }

    const weight = 1 / km ** 2
    weighted += station.temp * weight
    total += weight
  }

  return total > 0 ? weighted / total : null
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
  const temps = new Map(
    suburbs.map((s) => [s.id, interpolate(stations, s.lx, s.ly)]),
  )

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
