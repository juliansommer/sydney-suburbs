import { array, number, object, string } from "valibot"

import { apiFetch } from "@/lib/api"
import type { Heatmap } from "@/lib/heatmap"
import { temperatureHeatmap } from "@/lib/temperature"
import type { SuburbProperties } from "@/types/suburb"

// BOM reports every 10 minutes, and the API caches for as long.
export const TEMPERATURE_REFRESH_MS = 10 * 60 * 1000

const temperatureSchema = object({
  stations: array(
    object({
      name: string(),
      lat: number(),
      lon: number(),
      temp: number(),
      time: string(),
    }),
  ),
})

// Fetched fresh each time, since the readings change through the day.
export async function getTemperatureHeatmap(
  suburbs: readonly SuburbProperties[],
): Promise<Heatmap> {
  const { stations } = await apiFetch("/api/temperature", temperatureSchema)

  return temperatureHeatmap(stations, suburbs)
}
