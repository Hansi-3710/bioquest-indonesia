// Location privacy. Exact GPS is stored encrypted; the clear-text cell is
// deliberately coarse (about 11 km), and 5x coarser for sensitive species.
const BOUNDS = { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 };
const LEGACY_INDONESIA_BOUNDS = { latMin: -13, latMax: 8, lonMin: 93, lonMax: 143 };

export function validCoords(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lon >= BOUNDS.lonMin && lon <= BOUNDS.lonMax;
}

export function cellFor(lat, lon, sensitive) {
  const step = sensitive ? 0.5 : 0.1;
  const maxLatIndex = Math.ceil(BOUNDS.latMax / step) - 1;
  const latIndex = Math.max(
    Math.floor(BOUNDS.latMin / step),
    Math.min(maxLatIndex, Math.floor(lat / step + 1e-9))
  );
  const cellLat = Math.round((latIndex * step + step / 2) * 1e4) / 1e4;
  const isLegacyIndonesiaCell = lat >= LEGACY_INDONESIA_BOUNDS.latMin
    && lat <= LEGACY_INDONESIA_BOUNDS.latMax
    && lon >= LEGACY_INDONESIA_BOUNDS.lonMin
    && lon <= LEGACY_INDONESIA_BOUNDS.lonMax;

  if (isLegacyIndonesiaCell) {
    const cellLon = Math.round((Math.floor(lon / step + 1e-9) * step + step / 2) * 1e4) / 1e4;
    return { cell_lat: cellLat, cell_lon: cellLon };
  }

  const longitudeSegments = Math.abs(lat) >= 89.9
    ? 1
    : Math.max(1, Math.round(360 * Math.cos(cellLat * Math.PI / 180) / step));
  const longitudeStep = 360 / longitudeSegments;
  const normalizedLon = ((lon + 180) % 360 + 360) % 360 - 180;
  const lonIndex = Math.min(longitudeSegments - 1, Math.floor((normalizedLon + 180) / longitudeStep));
  const cellLon = Math.round((-180 + (lonIndex + 0.5) * longitudeStep) * 1e4) / 1e4;
  return { cell_lat: cellLat, cell_lon: cellLon };
}
export const GEO_BOUNDS = BOUNDS;
