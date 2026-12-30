import * as THREE from 'three';
import { MAP_Z } from './mapCoordinates';

export const DONE_POS = new THREE.Vector3(-0.55, -6.6, 4.6);
export const DONE_LOOK = new THREE.Vector3(0, -0.2, MAP_Z);
export const FOLLOW_OFFSET = DONE_POS.clone().sub(DONE_LOOK).multiplyScalar(0.38);

const OVERVIEW_BASE_SCALE = 0.58;
const OVERVIEW_MAX_SCALE = 0.82;
const OVERVIEW_SPREAD_SCALE = 0.035;
const WEST_OCEAN_THRESHOLD = -4.0;
const DESIRED_WEST_MARGIN = 0.85;
const HALF_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(25));
const overviewBaseOffset = DONE_POS.clone().sub(DONE_LOOK);

export const setOverviewCameraPose = ({
  aspect = 2.0,
  cameraPosition,
  extraPositions = [],
  focusOffsetX = 0,
  lookAt,
  maxScale = OVERVIEW_MAX_SCALE,
  pieceRefs,
  scaleMultiplier = 1,
  targetPosition,
}) => {
  let minX = targetPosition?.x ?? Infinity;
  let maxX = targetPosition?.x ?? -Infinity;
  let minY = targetPosition?.y ?? Infinity;
  let maxY = targetPosition?.y ?? -Infinity;
  let z = targetPosition?.z ?? MAP_Z;
  let pointCount = targetPosition ? 1 : 0;

  for (const position of extraPositions) {
    if (!position) continue;
    minX = Math.min(minX, position.x);
    maxX = Math.max(maxX, position.x);
    minY = Math.min(minY, position.y);
    maxY = Math.max(maxY, position.y);
    z = Math.max(z, position.z ?? MAP_Z);
    pointCount += 1;
  }

  for (const pieceId in (pieceRefs || {})) {
    const position = pieceRefs[pieceId]?.current?.position;
    if (!position) continue;

    minX = Math.min(minX, position.x);
    maxX = Math.max(maxX, position.x);
    minY = Math.min(minY, position.y);
    maxY = Math.max(maxY, position.y);
    z = Math.max(z, position.z);
    pointCount += 1;
  }

  if (!pointCount) return false;

  const spread = Math.max(maxX - minX, maxY - minY);
  const scale = THREE.MathUtils.clamp(
    (OVERVIEW_BASE_SCALE + spread * OVERVIEW_SPREAD_SCALE) * scaleMultiplier,
    OVERVIEW_BASE_SCALE,
    maxScale
  );

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  let lookAtX = centerX;

  if (minX < WEST_OCEAN_THRESHOLD && !focusOffsetX) {
    const viewHalfHeight = overviewBaseOffset.z * scale * HALF_FOV_TAN;
    const viewHalfWidth = viewHalfHeight * aspect;
    const naturalLeftEdge = centerX - viewHalfWidth;
    const oceanMargin = minX - naturalLeftEdge;

    if (oceanMargin > DESIRED_WEST_MARGIN) {
      const excessOcean = oceanMargin - DESIRED_WEST_MARGIN;
      const maxShift = Math.max(0, viewHalfWidth - DESIRED_WEST_MARGIN - (maxX - centerX));
      const shift = Math.min(excessOcean, maxShift);
      lookAtX = centerX + shift;
    }
  }


  if (focusOffsetX) {
    const viewHalfHeight = overviewBaseOffset.z * scale * HALF_FOV_TAN;
    const viewHalfWidth = viewHalfHeight * aspect;
    lookAtX -= viewHalfWidth * focusOffsetX;
  }

  lookAt.set(lookAtX, centerY, z);
  cameraPosition.copy(overviewBaseOffset).multiplyScalar(scale).add(lookAt);
  return true;
};

export const ROUTE_FLIGHT_SECONDS = 5;

const FLIGHT_START_DISTANCE = 3.6;
const FLIGHT_START_ELEVATION = THREE.MathUtils.degToRad(27);
const FLIGHT_END_ELEVATION = THREE.MathUtils.degToRad(58);
const FLIGHT_MAX_AZIMUTH = THREE.MathUtils.degToRad(52);
const FLIGHT_MIN_END_DISTANCE = 4;
// Part of each half screen the route may fill; the rest is for the title, the signs and the bars.
const FLIGHT_FILL_X = 0.8;
const FLIGHT_FILL_TOP = 0.5;
const FLIGHT_FILL_BOTTOM = 0.78;

/**
 * The flight over a route: it starts low at the first stop and climbs until every stop is in view.
 * Everything follows from the positions of the stops, so it fits any route.
 */
export const createRouteFlight = (route, aspect = 16 / 9) => {
  const bounds = new THREE.Box3().setFromPoints(route);
  const center = bounds.getCenter(new THREE.Vector3());
  const start = route[0];
  const toCenter = center.clone().sub(start);
  const startLook = start.clone().add(toCenter.clone().clampLength(0, 1.2));

  // Camera axes at the end of the flight, with north up.
  const up = new THREE.Vector3(0, Math.sin(FLIGHT_END_ELEVATION), Math.cos(FLIGHT_END_ELEVATION));
  const back = new THREE.Vector3(0, -Math.cos(FLIGHT_END_ELEVATION), Math.sin(FLIGHT_END_ELEVATION));
  const offset = new THREE.Vector3();
  const fitDistance = (look) => route.reduce((distance, stop) => {
    offset.copy(stop).sub(look);
    const depth = offset.dot(back);
    const height = offset.dot(up);
    return Math.max(
      distance,
      depth + Math.abs(offset.x) / (HALF_FOV_TAN * aspect * FLIGHT_FILL_X),
      depth + Math.abs(height) / (HALF_FOV_TAN * (height > 0 ? FLIGHT_FILL_TOP : FLIGHT_FILL_BOTTOM))
    );
  }, FLIGHT_MIN_END_DISTANCE);

  // Perspective and the title shift the best middle, so take the one that allows the closest view.
  const endLook = center.clone();
  let endDistance = fitDistance(endLook);
  const candidate = center.clone();
  for (let step = -20; step <= 20; step += 1) {
    candidate.y = center.y + step * 0.1;
    const distance = fitDistance(candidate);
    if (distance >= endDistance) continue;
    endDistance = distance;
    endLook.copy(candidate);
  }

  return {
    endDistance,
    endLook,
    startAzimuth: -THREE.MathUtils.clamp(
      Math.atan2(toCenter.x, Math.abs(toCenter.y)), -FLIGHT_MAX_AZIMUTH, FLIGHT_MAX_AZIMUTH
    ),
    startDistance: Math.min(FLIGHT_START_DISTANCE, endDistance * 0.7),
    startLook,
  };
};

export const setRouteFlightPose = ({ cameraPosition, flight, lookAt, seconds }) => {
  // The curve starts before zero, so the camera already moves in the first frame.
  const progress = THREE.MathUtils.smootherstep(
    seconds, -ROUTE_FLIGHT_SECONDS * 0.14, ROUTE_FLIGHT_SECONDS * 0.86
  );
  const { lerp } = THREE.MathUtils;
  const azimuth = lerp(flight.startAzimuth, 0, progress);
  const elevation = lerp(FLIGHT_START_ELEVATION, FLIGHT_END_ELEVATION, progress);
  const distance = lerp(flight.startDistance, flight.endDistance, progress);
  const ground = Math.cos(elevation) * distance;

  lookAt.lerpVectors(flight.startLook, flight.endLook, progress);
  cameraPosition.set(
    lookAt.x + Math.sin(azimuth) * ground,
    lookAt.y - Math.cos(azimuth) * ground,
    lookAt.z + Math.sin(elevation) * distance
  );
};
