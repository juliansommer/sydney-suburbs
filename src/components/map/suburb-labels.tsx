import type { ZoomTransform } from "d3-zoom"
import { createMemo, For } from "solid-js"

import { labelFits, labelVisible, placeLabels, type Rect } from "@/lib/labels"
import { cn } from "@/lib/utils"

import type { ProjectedSuburb } from "./project"

const FONT_SIZE = 11
const HALO_WIDTH = 3

interface SuburbLabelsProps {
  suburbs: ProjectedSuburb[]
  transform: ZoomTransform
  width: number
  height: number
  // Screen space already taken, which labels give way to.
  obstacles?: readonly Rect[]
  // Faded, so names drawn over them win.
  dimmed?: boolean
  // A figure under each name, by suburb id. One that fits where its name
  // doesn't shows on its own.
  values?: ReadonlyMap<string, string>
}

// Drawn in screen space, outside the zoomed group, so text is never scaled
// and stays sharp. Labels off screen are skipped, and overlapping ones give
// way to higher priority neighbours.
export function SuburbLabels(props: SuburbLabelsProps) {
  const placed = createMemo(() => {
    const { transform, width, height } = props

    const candidates = props.suburbs.flatMap((s) => {
      if (!s.label) {
        return []
      }

      const value = props.values?.get(s.id)
      const showName = labelVisible(s, transform.k, FONT_SIZE)

      const showValue =
        value !== undefined &&
        (showName || labelFits(s, transform.k, value, FONT_SIZE))

      if (!showName && !showValue) {
        return []
      }

      const [x, y] = transform.apply(s.label)
      const offScreen = x < 0 || x > width || y < 0 || y > height

      if (offScreen) {
        return []
      }

      // The name sizes the label, or the figure when it shows alone.
      return [
        {
          ...s,
          x,
          y,
          name: showName ? s.name : (value ?? ""),
          title: showName ? s.name : undefined,
          value: showValue ? value : undefined,
          lines: showName && showValue ? 2 : 1,
        },
      ]
    })

    return placeLabels(candidates, FONT_SIZE, props.obstacles).flatMap(
      textLines,
    )
  })

  return (
    <g
      class={cn(
        "pointer-events-none fill-map-label stroke-map-halo [paint-order:stroke]",
        props.dimmed && "opacity-60",
      )}
      dominant-baseline="central"
      font-size={FONT_SIZE}
      stroke-linejoin="round"
      stroke-width={HALO_WIDTH}
      text-anchor="middle"
    >
      {/* Keyed by line, so a zoom frame only moves existing text. */}
      <For each={placed()} keyed={(l) => l.key}>
        {(l) => (
          <text font-weight={l().bold ? 600 : undefined} x={l().x} y={l().y}>
            {l().text}
          </text>
        )}
      </For>
    </g>
  )
}

interface TextLine {
  key: string
  text: string
  x: number
  y: number
  bold: boolean
}

interface PlacedLabel {
  id: string
  x: number
  y: number
  title: string | undefined
  value: string | undefined
}

// One plain text element per line keeps hundreds of labels cheap to move.
function textLines({ id, x, y, title, value }: PlacedLabel): TextLine[] {
  if (title === undefined) {
    return value === undefined
      ? []
      : [{ key: `${id}-value`, text: value, x, y, bold: true }]
  }

  if (value === undefined) {
    return [{ key: `${id}-name`, text: title, x, y, bold: false }]
  }

  return [
    { key: `${id}-name`, text: title, x, y: y - FONT_SIZE / 2, bold: false },
    { key: `${id}-value`, text: value, x, y: y + FONT_SIZE / 2, bold: true },
  ]
}
