export function buildHeatPoints(pins) {
  const cells = new Map();
  for (const pin of pins) {
    const lat = Number(pin.lat);
    const lon = Number(pin.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new TypeError('Map observations must have finite approximate coordinates.');
    }
    const key = `${lat}:${lon}`;
    const cell = cells.get(key) ?? { lat, lon, count: 0 };
    cell.count += 1;
    cells.set(key, cell);
  }

  const strongestCell = Math.max(...[...cells.values()].map((cell) => cell.count), 1);
  return [...cells.values()].map((cell) => [
    cell.lat,
    cell.lon,
    Math.max(0.2, Math.pow(cell.count / strongestCell, 0.72))
  ]);
}
