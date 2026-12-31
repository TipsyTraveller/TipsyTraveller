import * as THREE from 'three';
import { DEFAULT_COUNTRY_STOPS, normalizeCountryStops } from './countryStops';

export const getPathRevealDuration = (moveCount) => (
  moveCount > 0 ? 0.36 + moveCount * 0.18 : 0
);

const getTangentAngle = (curve, progress, lookWindow = 0.005) => {
  const clamped = THREE.MathUtils.clamp(progress, 0, 1);
  const back = curve.getPointAt(Math.max(0, clamped - lookWindow * 0.4));
  const ahead = curve.getPointAt(Math.min(1, clamped + lookWindow * 0.6));
  return Math.atan2(ahead.y - back.y, ahead.x - back.x);
};

export const createRouteModel = (countryStops) => {
  const stops = normalizeCountryStops(countryStops);
  const route = stops.map((stop) => new THREE.Vector3(stop.position.x, stop.position.y, -0.92));
  const curve = new THREE.CatmullRomCurve3(route, false, 'centripetal', 0.35);
  const lastControlIndex = route.length - 1;
  // Sample each stop exactly so a distance-based arrival lands on its badge.
  const samplesPerLeg = Math.ceil(1400 / lastControlIndex);
  curve.arcLengthDivisions = samplesPerLeg * lastControlIndex;
  curve.updateArcLengths();
  const length = curve.getLength();
  const arcLengths = curve.getLengths(curve.arcLengthDivisions);
  const stopProgress = route.map((_stop, index) => {
    if (index === 0) return 0;
    if (index === lastControlIndex) return 1;
    if (length <= Number.EPSILON) return index / lastControlIndex;

    return arcLengths[index * samplesPerLeg] / length;
  });

  return {
    countryStops: stops,
    route,
    markers: route,
    curve,
    length,
    stopProgress,
    stopDistances: stopProgress.map((progress) => progress * length),
    stopNames: stops.map((stop) => stop.name),
    finalStopIndex: route.length - 1,
    getTangentAngle: (progress, lookWindow) => getTangentAngle(curve, progress, lookWindow),
  };
};

const createCurveRouteModel = (countryStops, curve, stopDistances = null) => {
  const stops = normalizeCountryStops(countryStops);
  const route = stops.map((stop) => new THREE.Vector3(stop.position.x, stop.position.y, -0.92));
  curve.arcLengthDivisions = 1400;
  curve.updateArcLengths();
  const length = curve.getLength();
  const cumulative = stopDistances || route.reduce((distances, point, index) => (
    index === 0
      ? [0]
      : [...distances, distances[index - 1] + route[index - 1].distanceTo(point)]
  ), []);
  const stopProgress = cumulative.map((distance, index) => (
    index === route.length - 1 ? 1 : distance / (length || 1)
  ));
  return {
    countryStops: stops,
    route,
    markers: route,
    curve,
    length,
    stopProgress,
    stopDistances: cumulative,
    stopNames: stops.map((stop) => stop.name),
    finalStopIndex: route.length - 1,
    getTangentAngle: (progress, lookWindow) => getTangentAngle(curve, progress, lookWindow),
  };
};

// Bounded line/bezier pieces round corners without Catmull-Rom overshoot.
// Optional approachStops guide the first leg along the main route to the branch stop
// without shifting logical stop indices (0 = fromStop, 1..N = checkpoints, N+1 = target).
export const createDetourRouteModel = (countryStops, approachStops = []) => {
  const stops = normalizeCountryStops(countryStops);
  const stopPoints = stops.map((stop) => new THREE.Vector3(stop.position.x, stop.position.y, -0.92));
  const viaPoints = (Array.isArray(approachStops) ? approachStops : [])
    .filter((stop) => Number.isFinite(Number(stop?.position?.x)) && Number.isFinite(Number(stop?.position?.y)))
    .map((stop) => new THREE.Vector3(Number(stop.position.x), Number(stop.position.y), -0.92));
  const points = viaPoints.length && stopPoints.length >= 2
    ? [stopPoints[0], ...viaPoints, ...stopPoints.slice(1)]
    : stopPoints;
  if (points.length < 3) return createRouteModel(stops);
  const tangents = points.map((point, index) => {
    if (index === 0) return points[1].clone().sub(point).normalize();
    if (index === points.length - 1) return point.clone().sub(points[index - 1]).normalize();
    const incoming = point.clone().sub(points[index - 1]).normalize();
    const outgoing = points[index + 1].clone().sub(point).normalize();
    const blended = incoming.add(outgoing);
    return blended.lengthSq() > 0.01 ? blended.normalize() : outgoing;
  });
  const curve = new THREE.CurvePath();
  const pointCumulative = [0];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const controlLength = start.distanceTo(end) * 0.22;
    const segment = new THREE.CubicBezierCurve3(
      start,
      start.clone().add(tangents[index].clone().multiplyScalar(controlLength)),
      end.clone().sub(tangents[index + 1].clone().multiplyScalar(controlLength)),
      end
    );
    curve.add(segment);
    pointCumulative.push(pointCumulative[index] + segment.getLength());
  }
  const cumulative = viaPoints.length
    ? [pointCumulative[0], ...pointCumulative.slice(1 + viaPoints.length)]
    : pointCumulative;
  return createCurveRouteModel(stops, curve, cumulative);
};

export const DEFAULT_ROUTE_MODEL = createRouteModel(DEFAULT_COUNTRY_STOPS);
export const ROUTE = DEFAULT_ROUTE_MODEL.route;
export const MARKERS = DEFAULT_ROUTE_MODEL.markers;
export const DRIVE_CURVE = DEFAULT_ROUTE_MODEL.curve;
export const DRIVE_LENGTH = DEFAULT_ROUTE_MODEL.length;
export const STOP_PROGRESS = DEFAULT_ROUTE_MODEL.stopProgress;
export const STOP_DISTANCES = DEFAULT_ROUTE_MODEL.stopDistances;
export const STOP_NAMES = DEFAULT_ROUTE_MODEL.stopNames;
export const DRIVE_LEGS = ROUTE.slice(1).map((stop, index) => [ROUTE[index], stop]);
export const getSmoothRouteTangentAngle = (progress, lookWindow) => DEFAULT_ROUTE_MODEL.getTangentAngle(progress, lookWindow);
