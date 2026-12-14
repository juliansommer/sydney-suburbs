import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import app from "../index.js"
import {
  clearTemperatureCache,
  parseStations,
  type TemperatureResponse,
} from "../temperature.js"

const NOW = new Date("2026-12-14T00:40:00Z")

function station(
  description: string,
  lat: number,
  lon: number,
  temp: string | null,
  time = "2026-12-14T00:30:00+00:00",
) {
  const element =
    temp === null
      ? ""
      : `<element units="Celsius" type="air_temperature">${temp}</element>`

  return `<station wmo-id="1" stn-name="X" type="AWS" lat="${lat}" lon="${lon}" description="${description}">
      <period index="0" time-utc="${time}" time-local="x">
        <level index="0" type="surface">
          <element units="Celsius" type="apparent_temp">99</element>
          ${element}
        </level>
      </period>
    </station>`
}

const XML = `<?xml version="1.0"?><product><observations>
  ${station("Penrith", -33.7195, 150.6783, "35.8")}
  ${station("Sydney Airport", -33.9465, 151.1731, "25.5")}
  ${station("Canberra", -35.3106, 149.197, "30.1")}
  ${station("North Head", -33.8152, 151.2986, null)}
  ${station("Parramatta", -33.7917, 151.0181, "29.0", "2026-12-13T22:00:00+00:00")}
  ${station("PORTABLE RFSNSW01", -33.5902, 151.0066, "31.8")}
</observations></product>`

describe("parseStations", () => {
  it("keeps fresh Sydney readings with an air temperature", () => {
    expect(parseStations(XML, NOW)).toStrictEqual([
      {
        name: "Penrith",
        lat: -33.7195,
        lon: 150.6783,
        temp: 35.8,
        time: "2026-12-14T00:30:00.000Z",
      },
      {
        name: "Sydney Airport",
        lat: -33.9465,
        lon: 151.1731,
        temp: 25.5,
        time: "2026-12-14T00:30:00.000Z",
      },
    ])
  })
})

describe("GET /api/temperature", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
    clearTemperatureCache()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("serves the stations with a shared cache header", async () => {
    const bom = vi.fn(async () => new Response(XML))
    vi.stubGlobal("fetch", bom)

    const res = await app.request("/api/temperature")
    // SAFETY: the route returns c.json<TemperatureResponse>.
    const body = (await res.json()) as TemperatureResponse

    expect(res.status).toBe(200)
    expect(body.stations).toHaveLength(2)
    expect(res.headers.get("Cache-Control")).toMatch(/^public, /u)

    await app.request("/api/temperature")

    expect(bom).toHaveBeenCalledOnce()
  })

  it("falls back to the last readings while BOM is down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(XML)),
    )
    await app.request("/api/temperature")

    vi.setSystemTime(NOW.getTime() + 15 * 60 * 1000)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 })),
    )
    const res = await app.request("/api/temperature")

    expect(res.status).toBe(200)
  })

  it("502s with no readings to fall back on", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 })),
    )

    const res = await app.request("/api/temperature")

    expect(res.status).toBe(502)
    expect(res.headers.get("Cache-Control")).toBe("no-store")
  })
})
