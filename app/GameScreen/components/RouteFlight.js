import { Suspense, useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber/native';
import * as THREE from 'three';
import BadgeText from './BadgeText';
import CountryMarkers from './CountryMarkers';
import { setRoadWindow, TouringRoadMesh, useTouringRoad } from './TouringRoad';
import { ROUTE_FLIGHT_SECONDS } from '../constants/camera';
import { MAP_RELIEF_DEPTH, MAP_Z } from '../constants/mapCoordinates';
import { TOURING_GOLD } from '../constants/touringPalette';
import { useTranslation } from '../../shared/i18n/useTranslation';

const FADE_SECONDS = 0.25;
const ROAD_START = 0.25;
const ROAD_SECONDS = ROUTE_FLIGHT_SECONDS * 0.66;
const FINISH_SIGN_START = ROAD_START + ROAD_SECONDS - 0.15;
const MARKER_SCALE = 1.75;
const MARKER_POP = 0.03;
// A slow first frame should delay the flight instead of skipping part of it.
const MAX_FRAME_DELTA = 0.1;

const { clamp } = THREE.MathUtils;
const plate = new THREE.PlaneGeometry(1, 1);
const signMaterial = (color) => new THREE.MeshBasicMaterial({
  color, depthTest: false, toneMapped: false, transparent: true,
});
const black = signMaterial('#111111');
const white = signMaterial('#FFFFFF');
const green = signMaterial('#117A74');
const gold = signMaterial(TOURING_GOLD);
const post = new THREE.MeshBasicMaterial({ color: '#8A8F96', toneMapped: false });

/** Eased growth from 0 to 1 with a small overshoot halfway. */
const pop = (value) => {
  const amount = clamp(value, 0, 1);
  return amount * amount * (3 - 2 * amount) * (1 + 0.25 * Math.sin(Math.PI * amount));
};

const RouteSign = ({ finish = false, flightTimeRef, left = false, number, position, startsAt, stop }) => {
  const sign = useRef(null);
  const board = useRef(null);
  const { tc } = useTranslation();
  const label = `${number} ${tc(stop.name).toUpperCase()}`;
  const width = label.length * 0.1 + 0.16;

  useFrame(({ camera }) => {
    const size = pop((flightTimeRef.current - startsAt) / 0.35);
    // The sign keeps a readable size while the camera climbs.
    const distanceScale = clamp(camera.position.distanceTo(position) / 5.2, 0.75, 2);
    sign.current.visible = size > 0;
    sign.current.scale.setScalar(Math.max(size * distanceScale, 0.01));
    board.current.quaternion.copy(camera.quaternion);
  });

  return (
    <group ref={sign} position={[position.x, position.y, MAP_Z + MAP_RELIEF_DEPTH]} visible={false}>
      {finish ? null : (
        <mesh dispose={null} material={post} position={[0, 0, 0.23]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.46, 10]} />
        </mesh>
      )}
      {/* The finish sign stands beside the road, so the last stretch stays visible. */}
      <group ref={board} position={finish ? [(width / 2 + 0.17) * (left ? -1 : 1), 0, 0.05] : [0, 0, 0.52]}>
        <mesh dispose={null} geometry={plate} material={black} renderOrder={20} scale={[width + 0.06, 0.27, 1]} />
        <mesh
          dispose={null}
          geometry={plate}
          material={finish ? gold : green}
          position={[0, 0, 0.001]}
          renderOrder={21}
          scale={[width + 0.02, 0.23, 1]}
        />
        <Suspense fallback={null}>
          <BadgeText fontSize={0.1} material={finish ? black : white} position={[0, 0, 0.004]} renderOrder={22}>
            {label}
          </BadgeText>
        </Suspense>
      </group>
    </group>
  );
};

/** Draws the route of this game from start to finish while CameraController flies over it. */
export default function RouteFlight({ flightTimeRef, routeModel }) {
  const road = useTouringRoad(routeModel, 'flight', true);
  const markers = useRef(null);
  const last = routeModel.finalStopIndex;

  useLayoutEffect(() => {
    // The slide fades out first.
    flightTimeRef.current = -FADE_SECONDS;
  }, [flightTimeRef, routeModel]);

  useFrame((_state, delta) => {
    flightTimeRef.current += Math.min(delta, MAX_FRAME_DELTA);
    const linear = clamp((flightTimeRef.current - ROAD_START) / ROAD_SECONDS, 0, 1);
    const head = THREE.MathUtils.lerp(linear, THREE.MathUtils.smoothstep(linear, 0, 1), 0.55);
    setRoadWindow(road, 0, head);
    // CountryMarkers renders one group per stop, in route order.
    markers.current.children.forEach((marker, index) => {
      const reachedAt = Math.min(routeModel.stopProgress[index], 1 - MARKER_POP);
      const size = pop((head - reachedAt) / MARKER_POP);
      marker.visible = size > 0;
      marker.scale.setScalar(Math.max(size * MARKER_SCALE, 0.01));
    });
  });

  return (
    <group>
      <TouringRoadMesh road={road} />
      <group ref={markers}>
        <CountryMarkers currentLeg={0} routeModel={routeModel} targetLeg={-1} />
      </group>
      <RouteSign
        flightTimeRef={flightTimeRef}
        number={1}
        position={routeModel.route[0]}
        startsAt={0.15}
        stop={routeModel.countryStops[0]}
      />
      <RouteSign
        finish
        flightTimeRef={flightTimeRef}
        left={routeModel.route[last - 1].x > routeModel.route[last].x}
        number={last + 1}
        position={routeModel.route[last]}
        startsAt={FINISH_SIGN_START}
        stop={routeModel.countryStops[last]}
      />
    </group>
  );
}
