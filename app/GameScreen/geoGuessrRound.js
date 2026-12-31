import { calculateBoardDistanceKm } from './constants/monumentPool';

export const getGeoPhotoDeadline = (round) => (
  Number(round.photoStartedAt) + Number(round.photoDurationSeconds) * 1000
);

export const getGeoPlayerPinDeadline = (round, player) => (
  (player.pinStartedAt || getGeoPhotoDeadline(round)) + Number(round.pinDurationSeconds) * 1000
);

export const getGeoRoundDeadline = (round) => {
  const players = Object.values(round.geoPlayers || {});
  const waiting = players.filter((player) => !player.guess);
  if (waiting.length) {
    return Math.max(...waiting.map((player) => getGeoPlayerPinDeadline(round, player)));
  }
  return players.length ? 0 : getGeoPhotoDeadline(round);
};

export const updateGeoPlayer = (round, playerId, teamId, action, now) => {
  const player = round.geoPlayers?.[playerId];
  if (!player || player.teamId !== teamId || player.guess) return undefined;
  const photoDeadline = getGeoPhotoDeadline(round);

  if (action.type === 'openGeoMap') {
    if (player.pinStartedAt || now >= photoDeadline) return undefined;
    return { ...player, pinStartedAt: now };
  }

  if (action.type === 'submitPin') {
    if ((!player.pinStartedAt && now < photoDeadline)
      || now >= getGeoPlayerPinDeadline(round, player)) return undefined;
    const { x, y } = action.position || {};
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    const position = { x, y };
    return {
      ...player,
      guess: {
        ...position,
        distanceKm: calculateBoardDistanceKm(position, round.targetPosition),
        lockedAt: now,
      },
    };
  }

  return undefined;
};

export const getBestGeoTeamGuesses = (players) => {
  const guesses = {};
  for (const { teamId, guess } of Object.values(players || {})) {
    if (guess && (!guesses[teamId] || guess.distanceKm < guesses[teamId].distanceKm)) {
      guesses[teamId] = guess;
    }
  }
  return guesses;
};

export const RESULT_MAP_MIN_ZOOM = 0.85;
export const RESULT_MAP_MAX_ZOOM = 20;
export const RESULT_MAP_SINGLE_POINT_ZOOM = 5;
// Keep all result pins inside the inner ~72% of the frame (~14% breathing room on every edge)
// so pins, target halo, and dashed lines stay cleanly visible without showing unnecessary map area.
export const RESULT_MAP_FIT_RATIO = 0.72;
const RESULT_MAP_EDGE_MARGIN = (1 - RESULT_MAP_FIT_RATIO) / 2;

export const getGeoMapViewportSize = ({
  zoom,
  layoutWidth,
  layoutHeight,
  mapAspectRatio = 1000 / 700,
}) => {
  const safeZoom = Math.max(0.01, Number(zoom) || 1);
  const hasMeasuredLayout = Number(layoutWidth) > 1 && Number(layoutHeight) > 1;
  const layoutAspectRatio = hasMeasuredLayout
    ? layoutWidth / layoutHeight
    : mapAspectRatio;
  return {
    width: Math.max(1, layoutAspectRatio / mapAspectRatio) / safeZoom,
    height: Math.max(1, mapAspectRatio / layoutAspectRatio) / safeZoom,
  };
};

const clampResultAxisCenter = (mid, minVal, maxVal, viewportSpan) => {
  const half = viewportSpan / 2;
  const mapMin = Math.min(0.5, half);
  const mapMax = Math.max(0.5, 1 - half);
  let center = Math.max(mapMin, Math.min(mapMax, mid));
  const edgeMargin = viewportSpan * RESULT_MAP_EDGE_MARGIN;
  const maxAllowed = minVal + half - edgeMargin;
  const minAllowed = maxVal - half + edgeMargin;
  if (minAllowed <= maxAllowed) {
    center = Math.max(minAllowed, Math.min(maxAllowed, center));
  } else {
    center = mid;
  }
  return center;
};

export const computeGeoResultMapView = ({
  points = [],
  layoutWidth = 1,
  layoutHeight = 1,
  mapAspectRatio = 1000 / 700,
}) => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let validCount = 0;

  for (const point of points) {
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) continue;
    validCount += 1;
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }

  if (!validCount) {
    return { centerX: 0.5, centerY: 0.5, zoom: 1.8 };
  }

  const baseViewport = getGeoMapViewportSize({
    zoom: 1,
    layoutWidth,
    layoutHeight,
    mapAspectRatio,
  });
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  let zoom;
  if (validCount === 1) {
    zoom = RESULT_MAP_SINGLE_POINT_ZOOM;
  } else if (spanX === 0 && spanY === 0) {
    zoom = RESULT_MAP_MAX_ZOOM;
  } else {
    const zoomX = spanX > 0 ? (baseViewport.width * RESULT_MAP_FIT_RATIO) / spanX : Infinity;
    const zoomY = spanY > 0 ? (baseViewport.height * RESULT_MAP_FIT_RATIO) / spanY : Infinity;
    zoom = Math.max(
      RESULT_MAP_MIN_ZOOM,
      Math.min(RESULT_MAP_MAX_ZOOM, zoomX, zoomY)
    );
  }

  const viewport = getGeoMapViewportSize({
    zoom,
    layoutWidth,
    layoutHeight,
    mapAspectRatio,
  });

  return {
    centerX: clampResultAxisCenter(midX, minX, maxX, viewport.width),
    centerY: clampResultAxisCenter(midY, minY, maxY, viewport.height),
    zoom,
  };
};
