// Nigeria, as a grid of dots (the way the film shows it), with the cities the languages are shown
// around. The outline is drawn by hand from the country's border, simplified to about seventy
// points: right for a map of dots, not for anything that needs a surveyed border.
export type LonLat = readonly [number, number]

/** The border, clockwise from the coast at the Benin border (longitude east, latitude north). */
const OUTLINE: LonLat[] = [
  // West: the border with Benin, south to north.
  [2.72, 6.37], [2.79, 6.69], [2.73, 7.03], [2.78, 7.5], [2.75, 7.9], [2.72, 8.5], [2.78, 9.05], [3.1, 9.1], [3.15, 9.45], [3.58, 10.0], [3.78, 10.6], [3.6, 11.3], [3.6, 11.7],
  // North: the border with Niger, west to east.
  [3.68, 12.25], [3.65, 12.53], [3.95, 12.75], [4.1, 13.0], [4.14, 13.48], [4.9, 13.78], [5.5, 13.89], [6.15, 13.66], [6.8, 13.12], [7.0, 13.0], [7.35, 13.1], [7.8, 13.34], [8.4, 13.06], [8.95, 12.85], [9.65, 12.8], [10.2, 13.25], [10.7, 13.37], [11.45, 13.37], [12.0, 13.15], [12.5, 13.07], [12.9, 13.35], [13.35, 13.7], [13.63, 13.71],
  // North-east: across Lake Chad, then the border with Cameroon, north to south.
  [14.08, 13.08], [14.2, 12.5], [14.55, 12.22], [14.63, 11.6], [14.2, 11.25], [13.75, 11.0], [13.45, 10.2], [13.25, 9.6], [12.9, 9.0], [12.75, 8.7], [12.3, 8.4], [12.2, 7.95], [11.85, 7.4], [11.75, 7.05], [11.35, 6.55], [11.1, 6.45], [10.6, 7.05], [10.2, 6.9], [9.8, 6.8], [9.6, 6.5], [9.3, 6.2], [9.0, 5.9], [8.85, 5.6], [8.9, 5.2], [8.6, 4.8], [8.5, 4.7],
  // South: the coast, east to west, round the Niger delta.
  [8.3, 4.55], [7.9, 4.5], [7.55, 4.45], [7.1, 4.4], [6.7, 4.3], [6.1, 4.28], [5.9, 4.35], [5.6, 4.75], [5.4, 5.15], [5.2, 5.55], [5.0, 5.85], [4.75, 6.15], [4.4, 6.33], [3.9, 6.42], [3.4, 6.4],
]

function inside([x, y]: LonLat): boolean {
  let within = false
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, yi] = OUTLINE[i]
    const [xj, yj] = OUTLINE[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) within = !within
  }
  return within
}

/** The map's own frame: 0–1 across and down, from longitude and latitude. */
const WEST = 2.4
const NORTH = 14.15
const SPAN = 12.6 // degrees across; the frame is as tall as it needs to be
export const MAP_RATIO = (NORTH - 4.0) / SPAN
export const place = ([lon, lat]: LonLat): [number, number] => [(lon - WEST) / SPAN, (NORTH - lat) / SPAN]

/** Every dot of the map: where it is in the frame, and how far north it is (0 at the coast, 1 at the top). */
export const DOTS: { x: number; y: number; north: number }[] = (() => {
  const dots = []
  const step = 0.3
  for (let lat = 4.3; lat <= 13.9; lat += step) {
    for (let lon = 2.7; lon <= 14.7; lon += step) {
      if (!inside([lon, lat])) continue
      const [x, y] = place([lon, lat])
      dots.push({ x, y, north: (lat - 4.3) / 9.6 })
    }
  }
  return dots
})()

export const CITIES = {
  lagos: [3.38, 6.52],
  ibadan: [3.9, 7.38],
  abuja: [7.49, 9.06],
  kano: [8.52, 12.0],
  enugu: [7.5, 6.45],
  portHarcourt: [7.01, 4.82],
  sokoto: [5.24, 13.06],
  maiduguri: [13.15, 11.83],
} satisfies Record<string, LonLat>

/** Every city must fall inside the outline: a quick check that the border is drawn in the right place. */
export const citiesInside = () => Object.entries(CITIES).filter(([, at]) => !inside(at as LonLat)).map(([name]) => name)
