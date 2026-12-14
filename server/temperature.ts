import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"

// Every NSW weather station's latest reading, refreshed by BOM every 10 min.
const BOM_URL = "https://reg.bom.gov.au/fwo/IDN60920.xml"

// Greater Sydney with a margin, so suburbs on the edge have stations
// on both sides of them.
const BOUNDS = { south: -34.35, north: -33.3, west: 150.4, east: 151.5 }

// A station that hasn't reported in this long is left out.
const MAX_AGE_MS = 60 * 60 * 1000

const CACHE_MS = 10 * 60 * 1000
const FETCH_TIMEOUT_MS = 10_000

export interface StationReading {
  name: string
  lat: number
  lon: number
  temp: number
  // ISO time of the reading.
  time: string
}

export interface TemperatureResponse {
  stations: StationReading[]
}

const STATION = /<station\s(?<attributes>[^>]*)>(?<body>[\s\S]*?)<\/station>/gu
const PERIOD_TIME = /<period\s[^>]*time-utc="(?<time>[^"]+)"/u
const AIR_TEMP = /<element[^>]*type="air_temperature"[^>]*>(?<temp>[^<]+)</u

function attribute(attributes: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="(?<value>[^"]*)"`, "u").exec(` ${attributes}`)
    ?.groups?.value
}

// The BOM file is flat and machine-written, so matching on its tags is enough
// without pulling in an XML parser.
export function parseStations(xml: string, now: Date): StationReading[] {
  return [...xml.matchAll(STATION)].flatMap(({ groups }) => {
    const { attributes = "", body = "" } = groups ?? {}
    const name = attribute(attributes, "description") ?? ""
    const lat = Number(attribute(attributes, "lat"))
    const lon = Number(attribute(attributes, "lon"))
    const time = PERIOD_TIME.exec(body)?.groups?.time
    const temp = Number(AIR_TEMP.exec(body)?.groups?.temp)

    const inSydney =
      lat >= BOUNDS.south &&
      lat <= BOUNDS.north &&
      lon >= BOUNDS.west &&
      lon <= BOUNDS.east

    // Portable stations move to fire grounds, which skews their neighbours.
    const portable = /^portable/iu.test(name)
    const fresh = time && now.getTime() - Date.parse(time) <= MAX_AGE_MS

    if (!inSydney || portable || !fresh || !Number.isFinite(temp)) {
      return []
    }

    return [{ name, lat, lon, temp, time: new Date(time).toISOString() }]
  })
}

let cached: { at: number; stations: StationReading[] } | undefined

async function fetchStations(): Promise<StationReading[]> {
  const res = await fetch(BOM_URL, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })

  if (!res.ok) {
    throw new Error(`BOM returned ${res.status}`)
  }

  return parseStations(await res.text(), new Date())
}

// For tests, so one test's readings don't carry into the next.
export function clearTemperatureCache() {
  cached = undefined
}

async function latestStations(): Promise<StationReading[]> {
  if (cached && Date.now() - cached.at <= CACHE_MS) {
    return cached.stations
  }

  try {
    cached = { at: Date.now(), stations: await fetchStations() }

    return cached.stations
  } catch (error) {
    // An hour-old reading beats none while BOM is down.
    if (cached && Date.now() - cached.at <= MAX_AGE_MS) {
      return cached.stations
    }

    throw new HTTPException(502, {
      message: "weather observations unavailable",
      cause: error,
    })
  }
}

export const temperature = new Hono().get("/", async (c) => {
  const stations = await latestStations()

  // The CDN serves everyone the same copy, so BOM sees one fetch per window.
  c.header(
    "Cache-Control",
    `public, max-age=60, s-maxage=${CACHE_MS / 1000}, stale-while-revalidate=300`,
  )

  return c.json<TemperatureResponse>({ stations })
})
