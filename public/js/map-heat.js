export function buildHeatPoints(pins) {
  const cells = new Map();
  for (const pin of pins) {
    const lat = Number(pin.lat);
    const lon = Number(pin.lon);
    const count = pin.count === undefined ? 1 : Number(pin.count);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new TypeError('Map observations must have finite approximate coordinates.');
    }
    if (!Number.isInteger(count) || count < 1) {
      throw new TypeError('Map cell counts must be positive integers.');
    }
    const key = `${lat}:${lon}`;
    const cell = cells.get(key) ?? { lat, lon, count: 0 };
    cell.count += count;
    cells.set(key, cell);
  }

  const strongestCell = [...cells.values()].reduce((max, cell) => Math.max(max, cell.count), 1);
  return [...cells.values()].map((cell) => [
    cell.lat,
    cell.lon,
    Math.max(0.2, Math.pow(cell.count / strongestCell, 0.72))
  ]);
}
