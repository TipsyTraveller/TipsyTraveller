import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createRouteFlight, ROUTE_FLIGHT_SECONDS, setRouteFlightPose } from '../app/GameScreen/constants/camera.js';
import { buildChristmasRoute } from '../app/GameScreen/constants/christmasEvent.js';
import { DEFAULT_COUNTRY_STOPS } from '../app/GameScreen/constants/countryStops.js';
import { createRouteModel } from '../app/GameScreen/constants/route.js';

const pick = (...ids) => ids.map((id, order) => ({ ...DEFAULT_COUNTRY_STOPS.find((stop) => stop.id === id), order }));
const routes = {
  party: buildChristmasRoute(),
  reversed: buildChristmasRoute().reverse().map((stop, order) => ({ ...stop, order })),
  north: pick('norway', 'sweden', 'estonia'),
  wide: pick('iceland', 'ukraine', 'greece'),
};

const project = (route, aspect, seconds) => {
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.5, 40);
  const lookAt = new THREE.Vector3();
  setRouteFlightPose({ cameraPosition: camera.position, flight: createRouteFlight(route, aspect), lookAt, seconds });
  camera.up.set(0, 0, 1);
  camera.lookAt(lookAt);
  camera.updateMatrixWorld();
  return route.map((stop) => stop.clone().project(camera));
};

for (const [name, stops] of Object.entries(routes)) {
  test(`the route flight fits the ${name} route on every screen`, () => {
    const { route } = createRouteModel(stops);
    for (const aspect of [4 / 3, 16 / 9, 21 / 9]) {
      const [start] = project(route, aspect, 0);
      assert.ok(Math.abs(start.x) < 0.95 && Math.abs(start.y) < 0.95, `start at ${start.x}, ${start.y}`);
      for (const seconds of [ROUTE_FLIGHT_SECONDS, ROUTE_FLIGHT_SECONDS + 5]) {
        for (const stop of project(route, aspect, seconds)) {
          assert.ok(Math.abs(stop.x) <= 0.81 && stop.y <= 0.51 && stop.y >= -0.79 && stop.z < 1, `stop at ${stop.x}, ${stop.y}`);
        }
      }
    }
  });
}
