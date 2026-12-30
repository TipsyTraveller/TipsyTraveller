import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber/native';
import * as THREE from 'three';
import { CHRISTMAS_ENABLED } from '../../shared/christmas/christmas';
import { MAP_RELIEF_DEPTH, MAP_Z } from '../constants/mapCoordinates';
import {
  CHRISTMAS_LAND_PROPS,
  CHRISTMAS_OCEAN_PROPS,
  CHRISTMAS_PROP_PALETTE as P,
} from '../constants/christmasProps';

const LAND_Z = MAP_Z + MAP_RELIEF_DEPTH + 0.005;
const SHADOW_Z = LAND_Z + 0.0015;
const OCEAN_Z = MAP_Z + 0.003;
const NOOP_RAYCAST = () => null;
const UP_ROTATION_X = Math.PI / 2;

const tempPos = new THREE.Vector3();
const tempQuat = new THREE.Quaternion();
const tempEuler = new THREE.Euler();
const tempScale = new THREE.Vector3();
const tempColor = new THREE.Color();

const composeMatrix = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  tempPos.set(x, y, z);
  tempEuler.set(rx, ry, rz);
  tempQuat.setFromEuler(tempEuler);
  tempScale.set(sx, sy, sz);
  return new THREE.Matrix4().compose(tempPos, tempQuat, tempScale);
};

const composeTransform = (x, y, z, rx = 0, ry = 0, rz = 0) => composeMatrix(x, y, z, rx, ry, rz, 1, 1, 1);

const createGablePrismGeometry = () => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(0.5, 0);
  shape.lineTo(0, 1);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  // Extrude runs along +Z in shape XY; rotate so prism spans X (-0.5..0.5),
  // triangle base spans Y (-0.5..0.5), and peak rises along +Z (0..1).
  geometry.translate(0, 0, -0.5);
  geometry.rotateY(Math.PI / 2);
  geometry.rotateX(Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
};

/**
 * Merges positioned BufferGeometries into a single BufferGeometry so the whole
 * seasonal decoration layer renders in a handful of draw calls on Expo GL.
 */
const mergeParts = (parts, withColors = false) => {
  if (!parts.length) return null;

  let totalVertices = 0;
  const prepared = parts.map(({ geometry, matrix, color }) => {
    const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    nonIndexed.applyMatrix4(matrix);
    if (!nonIndexed.getAttribute('normal')) {
      nonIndexed.computeVertexNormals();
    }
    const count = nonIndexed.getAttribute('position').count;
    totalVertices += count;
    return { geometry: nonIndexed, count, color };
  });

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = withColors ? new Float32Array(totalVertices * 3) : null;

  let offset = 0;
  for (let i = 0; i < prepared.length; i += 1) {
    const { geometry, count, color } = prepared[i];
    positions.set(geometry.getAttribute('position').array, offset * 3);
    normals.set(geometry.getAttribute('normal').array, offset * 3);

    if (colors) {
      tempColor.set(color);
      for (let v = 0; v < count; v += 1) {
        const idx = (offset + v) * 3;
        colors[idx] = tempColor.r;
        colors[idx + 1] = tempColor.g;
        colors[idx + 2] = tempColor.b;
      }
    }

    offset += count;
    geometry.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  merged.computeBoundingSphere();
  return merged;
};

const createPrimitiveCache = () => ({
  box: new THREE.BoxGeometry(1, 1, 1),
  cone7: new THREE.ConeGeometry(1, 1, 7),
  cone6: new THREE.ConeGeometry(1, 1, 6),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  sphereLow: new THREE.SphereGeometry(1, 6, 4),
  sphereMid: new THREE.SphereGeometry(1, 8, 6),
  octa: new THREE.OctahedronGeometry(1, 0),
  disc: new THREE.CircleGeometry(1, 14),
  gable: createGablePrismGeometry(),
});

const disposePrimitiveCache = (cache) => {
  Object.values(cache).forEach((geometry) => geometry.dispose());
};

const createPartEmitter = (buckets, rootMatrix) => (
  (bucket, geometry, localMatrix, color) => {
    const worldMatrix = rootMatrix.clone().multiply(localMatrix);
    buckets[bucket].push({ geometry, matrix: worldMatrix, color });
  }
);

const addShadow = (buckets, prim, x, y, radius) => {
  buckets.shadow.push({
    geometry: prim.disc,
    matrix: composeMatrix(x, y, SHADOW_Z, 0, 0, 0, radius, radius, 1),
  });
};

const buildPine = (emit, prim, variant) => {
  const dark = variant === 1 ? P.pineMid : P.pineDark;
  const mid = variant === 1 ? P.pineLight : P.pineMid;
  const light = P.pineLight;

  // Trunk
  emit('matte', prim.cyl6, composeMatrix(0, 0, 0.032, UP_ROTATION_X, 0, 0, 0.022, 0.065, 0.022), P.trunk);

  // Three tiered snowy boughs
  const tiers = [
    { z: 0.145, r: 0.132, h: 0.185, color: dark, snowR: 0.105, snowH: 0.095, snowZ: 0.195 },
    { z: 0.255, r: 0.102, h: 0.16, color: mid, snowR: 0.082, snowH: 0.085, snowZ: 0.302 },
    { z: 0.352, r: 0.072, h: 0.135, color: light, snowR: 0.056, snowH: 0.082, snowZ: 0.386 },
  ];

  tiers.forEach((tier, idx) => {
    const twist = idx * 0.45;
    emit('matte', prim.cone7, composeMatrix(0, 0, tier.z, UP_ROTATION_X, twist, 0, tier.r, tier.h, tier.r), tier.color);
    emit('matte', prim.cone7, composeMatrix(0, 0, tier.snowZ, UP_ROTATION_X, twist, 0, tier.snowR, tier.snowH, tier.snowR), P.snow);
  });
};

const buildChristmasTree = (emit, prim) => {
  // Trunk
  emit('matte', prim.cyl8, composeMatrix(0, 0, 0.04, UP_ROTATION_X, 0, 0, 0.028, 0.08, 0.028), P.trunk);

  // Lush evergreen tiers with subtle snow-dusted tips
  const tiers = [
    { z: 0.175, r: 0.168, h: 0.22, color: P.pineDark, snowR: 0.118, snowH: 0.09, snowZ: 0.24 },
    { z: 0.305, r: 0.13, h: 0.195, color: P.pineMid, snowR: 0.092, snowH: 0.082, snowZ: 0.365 },
    { z: 0.42, r: 0.092, h: 0.16, color: P.pineLight, snowR: 0.062, snowH: 0.078, snowZ: 0.464 },
  ];

  tiers.forEach((tier, idx) => {
    const twist = idx * 0.5;
    emit('matte', prim.cone7, composeMatrix(0, 0, tier.z, UP_ROTATION_X, twist, 0, tier.r, tier.h, tier.r), tier.color);
    emit('matte', prim.cone7, composeMatrix(0, 0, tier.snowZ, UP_ROTATION_X, twist, 0, tier.snowR, tier.snowH, tier.snowR), P.snow);
  });

  // Glowing golden 3D star topper (two crossed faceted diamonds)
  emit('warmGlow', prim.octa, composeMatrix(0, 0, 0.525, 0, 0, 0, 0.044, 0.022, 0.052), P.goldBright);
  emit('warmGlow', prim.octa, composeMatrix(0, 0, 0.525, 0, 0, Math.PI / 2, 0.044, 0.022, 0.052), P.goldBright);

  // Spiral twinkling baubles across the 3 tiers
  const rings = [
    { count: 5, radius: 0.135, z: 0.13, phase: 0.1 },
    { count: 4, radius: 0.104, z: 0.265, phase: 0.6 },
    { count: 3, radius: 0.07, z: 0.385, phase: 1.1 },
  ];

  let baubleIndex = 0;
  rings.forEach((ring) => {
    for (let i = 0; i < ring.count; i += 1) {
      const angle = ring.phase + (i / ring.count) * Math.PI * 2;
      const bx = Math.cos(angle) * ring.radius;
      const by = Math.sin(angle) * ring.radius;
      const bucket = baubleIndex % 2 === 0 ? 'ornamentsA' : 'ornamentsB';
      emit(bucket, prim.sphereLow, composeMatrix(bx, by, ring.z, 0, 0, 0, 0.021, 0.021, 0.021));
      baubleIndex += 1;
    }
  });
};

const buildSnowman = (emit, prim, variant) => {
  // Three stacked snowballs
  emit('matte', prim.sphereMid, composeMatrix(0, 0, 0.078, 0, 0, 0, 0.09, 0.09, 0.082), P.snow);
  emit('matte', prim.sphereMid, composeMatrix(0, 0, 0.18, 0, 0, 0, 0.068, 0.068, 0.064), P.snow);
  emit('matte', prim.sphereMid, composeMatrix(0, 0, 0.262, 0, 0, 0, 0.05, 0.05, 0.048), P.snow);

  // Festive red scarf + dangling tail facing south (-Y)
  emit('matte', prim.cyl8, composeMatrix(0, 0, 0.22, UP_ROTATION_X, 0, 0, 0.056, 0.022, 0.056), P.festiveRed);
  emit('matte', prim.box, composeMatrix(0.036, -0.046, 0.182, 0.22, 0.15, -0.25, 0.024, 0.014, 0.074), P.festiveRed);

  // Carrot nose pointing forward (-Y)
  emit('matte', prim.cone6, composeMatrix(0, -0.064, 0.264, Math.PI, 0, 0, 0.012, 0.048, 0.012), P.carrot);

  // Coal eyes & buttons
  emit('matte', prim.sphereLow, composeMatrix(-0.018, -0.044, 0.278, 0, 0, 0, 0.008, 0.008, 0.008), P.charcoal);
  emit('matte', prim.sphereLow, composeMatrix(0.018, -0.044, 0.278, 0, 0, 0, 0.008, 0.008, 0.008), P.charcoal);
  emit('matte', prim.sphereLow, composeMatrix(0, -0.064, 0.194, 0, 0, 0, 0.009, 0.009, 0.009), P.charcoal);
  emit('matte', prim.sphereLow, composeMatrix(0, -0.066, 0.164, 0, 0, 0, 0.009, 0.009, 0.009), P.charcoal);

  // Stick arms
  emit('matte', prim.box, composeMatrix(-0.082, 0, 0.195, 0, -0.55, 0, 0.072, 0.01, 0.01), P.trunk);
  emit('matte', prim.box, composeMatrix(0.082, 0, 0.195, 0, 0.55, 0, 0.072, 0.01, 0.01), P.trunk);

  // Hat: variant 0 = classic top hat with red ribbon, variant 1 = Santa hat
  if (variant === 1) {
    emit('matte', prim.cyl8, composeMatrix(0, 0, 0.302, UP_ROTATION_X, 0, 0, 0.052, 0.016, 0.052), P.snow);
    emit('matte', prim.cone7, composeMatrix(0.008, 0, 0.348, UP_ROTATION_X, 0, -0.22, 0.044, 0.09, 0.044), P.festiveRed);
    emit('matte', prim.sphereLow, composeMatrix(0.024, 0, 0.39, 0, 0, 0, 0.016, 0.016, 0.016), P.snow);
  } else {
    emit('matte', prim.cyl8, composeMatrix(0, 0, 0.304, UP_ROTATION_X, 0, 0, 0.062, 0.012, 0.062), P.charcoal);
    emit('matte', prim.cyl8, composeMatrix(0, 0, 0.338, UP_ROTATION_X, 0, 0, 0.038, 0.062, 0.038), P.charcoal);
    emit('matte', prim.cyl8, composeMatrix(0, 0, 0.316, UP_ROTATION_X, 0, 0, 0.04, 0.014, 0.04), P.festiveRed);
  }
};

const addSingleGift = (emit, prim, x, y, w, d, h, rotZ, boxColor, ribbonColor) => {
  const base = composeMatrix(x, y, h / 2, 0, 0, rotZ);
  const emitLocal = (geometry, local, color) => {
    emit('matte', geometry, base.clone().multiply(local), color);
  };

  // Box body
  emitLocal(prim.box, composeMatrix(0, 0, 0, 0, 0, 0, w, d, h), boxColor);
  // Crossed ribbons
  emitLocal(prim.box, composeMatrix(0, 0, 0.002, 0, 0, 0, w * 0.24, d + 0.008, h + 0.006), ribbonColor);
  emitLocal(prim.box, composeMatrix(0, 0, 0.002, 0, 0, 0, w + 0.008, d * 0.24, h + 0.006), ribbonColor);
  // Cute bow loops on top
  emitLocal(prim.box, composeMatrix(-w * 0.16, 0, h / 2 + 0.014, 0, -0.45, 0, w * 0.3, d * 0.18, 0.022), ribbonColor);
  emitLocal(prim.box, composeMatrix(w * 0.16, 0, h / 2 + 0.014, 0, 0.45, 0, w * 0.3, d * 0.18, 0.022), ribbonColor);
};

const buildGiftCluster = (emit, prim, variant) => {
  if (variant === 1) {
    addSingleGift(emit, prim, -0.055, 0.02, 0.125, 0.115, 0.105, 0.25, P.ribbonGreen, P.gold);
    addSingleGift(emit, prim, 0.068, -0.015, 0.105, 0.105, 0.088, -0.35, P.festiveRed, P.snow);
    addSingleGift(emit, prim, -0.005, -0.075, 0.086, 0.082, 0.072, 0.6, P.giftBlue, P.gold);
    return;
  }

  addSingleGift(emit, prim, -0.045, 0.03, 0.135, 0.12, 0.11, -0.2, P.festiveRed, P.gold);
  addSingleGift(emit, prim, 0.075, 0.005, 0.1, 0.095, 0.09, 0.35, P.ribbonGreen, P.brightRed);
  addSingleGift(emit, prim, 0.01, -0.078, 0.09, 0.085, 0.074, -0.48, P.giftBlue, P.cabinTrim);
};

const buildCandyCane = (emit, prim) => {
  const radius = 0.026;
  const segLen = 0.044;
  // Straight vertical shaft (5 alternating red/white segments)
  for (let i = 0; i < 5; i += 1) {
    const color = i % 2 === 0 ? P.snow : P.brightRed;
    const z = segLen * 0.5 + i * segLen;
    emit('matte', prim.cyl8, composeMatrix(0, 0, z, UP_ROTATION_X, 0, 0, radius, segLen + 0.003, radius), color);
  }

  // Curved top hook in XZ plane (6 smooth segments forming a 180-degree candy-cane hook)
  const hookCenterX = 0.062;
  const hookCenterZ = 5 * segLen;
  const hookRadius = 0.062;
  const hookSteps = 6;
  for (let i = 0; i < hookSteps; i += 1) {
    const angle = ((i + 0.5) / hookSteps) * Math.PI;
    const x = hookCenterX - Math.cos(angle) * hookRadius;
    const z = hookCenterZ + Math.sin(angle) * hookRadius;
    const color = (i + 5) % 2 === 0 ? P.snow : P.brightRed;
    const segmentMatrix = composeTransform(x, 0, z, 0, angle, 0)
      .multiply(composeMatrix(0, 0, 0, UP_ROTATION_X, 0, 0, radius, 0.044, radius));
    emit('matte', prim.cyl8, segmentMatrix, color);
  }

  // Rounded tip cap at the end of the hook
  emit('matte', prim.sphereLow, composeMatrix(hookCenterX + hookRadius, 0, hookCenterZ - 0.006, 0, 0, 0, radius, radius, radius), P.snow);
};

const buildCabin = (emit, prim, variant) => {
  const wallColor = variant === 1 ? P.cabinRed : P.cabinWood;
  const w = 0.25;
  const d = 0.19;
  const h = 0.135;

  // Main cabin body
  emit('matte', prim.box, composeMatrix(0, 0, h / 2, 0, 0, 0, w, d, h), wallColor);

  // Corner cream trim posts
  const trimX = w / 2 - 0.008;
  const trimY = d / 2 - 0.008;
  [[-trimX, -trimY], [trimX, -trimY], [-trimX, trimY], [trimX, trimY]].forEach(([cx, cy]) => {
    emit('matte', prim.box, composeMatrix(cx, cy, h / 2, 0, 0, 0, 0.022, 0.022, h + 0.004), P.cabinTrim);
  });

  // Exact triangular gable fill meeting the two snow roof slopes cleanly
  const roofRise = 0.085;
  emit('matte', prim.gable, composeMatrix(0, 0, h - 0.002, 0, 0, 0, w - 0.004, d, roofRise), wallColor);

  // Steep snow-covered pitched roof slopes with overhanging eaves
  const roofW = w + 0.056;
  const roofSlopeLen = 0.162;
  const roofAngle = 0.73;
  const roofZ = h + 0.044;
  const roofOffsetY = 0.056;
  emit('matte', prim.box, composeMatrix(0, -roofOffsetY, roofZ, roofAngle, 0, 0, roofW, roofSlopeLen, 0.028), P.snow);
  emit('matte', prim.box, composeMatrix(0, roofOffsetY, roofZ, -roofAngle, 0, 0, roofW, roofSlopeLen, 0.028), P.snow);
  // Roof snow ridge cap
  emit('matte', prim.cyl6, composeMatrix(0, 0, h + roofRise + 0.012, 0, 0, Math.PI / 2, 0.018, roofW + 0.006, 0.018), P.snow);

  // Cozy brick chimney + tiny puff of chimney smoke
  emit('matte', prim.box, composeMatrix(0.068, 0.042, h + 0.105, 0, 0, 0, 0.036, 0.036, 0.095), P.chimney);
  emit('matte', prim.box, composeMatrix(0.068, 0.042, h + 0.154, 0, 0, 0, 0.044, 0.044, 0.014), P.snow);
  emit('matte', prim.sphereLow, composeMatrix(0.072, 0.045, h + 0.186, 0, 0, 0, 0.018, 0.018, 0.016), P.snowShade);
  emit('matte', prim.sphereLow, composeMatrix(0.086, 0.054, h + 0.214, 0, 0, 0, 0.024, 0.024, 0.02), P.snow);

  // Wooden front door (south -Y)
  emit('matte', prim.box, composeMatrix(-0.048, -d / 2 - 0.004, 0.044, 0, 0, 0, 0.044, 0.01, 0.082), P.trunk);

  // Warm glowing fireplace windows on front (-Y) and both sides (±X)
  emit('warmGlow', prim.box, composeMatrix(0.046, -d / 2 - 0.005, 0.068, 0, 0, 0, 0.052, 0.01, 0.046), P.goldBright);
  emit('warmGlow', prim.box, composeMatrix(-w / 2 - 0.005, 0, 0.068, 0, 0, 0, 0.01, 0.052, 0.044), P.goldBright);
  emit('warmGlow', prim.box, composeMatrix(w / 2 + 0.005, 0, 0.068, 0, 0, 0, 0.01, 0.052, 0.044), P.goldBright);
};

const buildIceberg = (emit, prim, variant) => {
  // Base glacial shelf sitting cleanly on the dark ocean surface
  emit('iceberg', prim.cyl6, composeMatrix(0, 0, 0.026, UP_ROTATION_X, 0.2, 0, 0.31, 0.052, 0.25), P.iceBase);
  emit('iceberg', prim.cyl6, composeMatrix(0.02, -0.01, 0.052, UP_ROTATION_X, 0.6, 0, 0.24, 0.036, 0.2), P.iceMid);

  // Faceted crisp white peaks
  const tallHeight = variant === 1 ? 0.24 : 0.2;
  emit('iceberg', prim.cone6, composeMatrix(-0.04, 0.02, 0.055 + tallHeight * 0.45, UP_ROTATION_X, 0.3, 0.12, 0.135, tallHeight, 0.12), P.iceTop);
  emit('iceberg', prim.cone6, composeMatrix(0.11, -0.03, 0.12, UP_ROTATION_X, 1.1, -0.15, 0.095, 0.145, 0.09), P.iceTop);
  emit('iceberg', prim.cone6, composeMatrix(-0.14, -0.06, 0.092, UP_ROTATION_X, 2.0, 0.18, 0.08, 0.105, 0.075), P.iceMid);
};

const SHADOW_RADIUS = {
  pine: 0.145,
  christmasTree: 0.19,
  snowman: 0.115,
  giftCluster: 0.155,
  candyCane: 0.085,
  cabin: 0.195,
};

const buildBoardChristmasGeometries = () => {
  const prim = createPrimitiveCache();
  const buckets = {
    matte: [],
    shadow: [],
    warmGlow: [],
    ornamentsA: [],
    ornamentsB: [],
    iceberg: [],
  };

  CHRISTMAS_LAND_PROPS.forEach((prop) => {
    const rootMatrix = composeMatrix(
      prop.x,
      prop.y,
      LAND_Z,
      0,
      0,
      prop.rotation,
      prop.scale,
      prop.scale,
      prop.scale
    );
    const emit = createPartEmitter(buckets, rootMatrix);

    addShadow(buckets, prim, prop.x, prop.y, (SHADOW_RADIUS[prop.type] || 0.13) * prop.scale);

    if (prop.type === 'pine') buildPine(emit, prim, prop.variant);
    else if (prop.type === 'christmasTree') buildChristmasTree(emit, prim);
    else if (prop.type === 'snowman') buildSnowman(emit, prim, prop.variant);
    else if (prop.type === 'giftCluster') buildGiftCluster(emit, prim, prop.variant);
    else if (prop.type === 'candyCane') buildCandyCane(emit, prim);
    else if (prop.type === 'cabin') buildCabin(emit, prim, prop.variant);
  });

  CHRISTMAS_OCEAN_PROPS.forEach((prop) => {
    const rootMatrix = composeMatrix(
      prop.x,
      prop.y,
      0,
      0,
      0,
      prop.rotation,
      prop.scale,
      prop.scale,
      prop.scale
    );
    const emit = createPartEmitter(buckets, rootMatrix);
    buildIceberg(emit, prim, prop.variant);
  });

  const geometries = {
    matte: mergeParts(buckets.matte, true),
    shadow: mergeParts(buckets.shadow, false),
    warmGlow: mergeParts(buckets.warmGlow, false),
    ornamentsA: mergeParts(buckets.ornamentsA, false),
    ornamentsB: mergeParts(buckets.ornamentsB, false),
    iceberg: mergeParts(buckets.iceberg, true),
  };

  disposePrimitiveCache(prim);
  return geometries;
};

const ChristmasBoardDecorations = memo(() => {
  const icebergsRef = useRef(null);

  const geometries = useMemo(() => (
    CHRISTMAS_ENABLED ? buildBoardChristmasGeometries() : null
  ), []);

  const materials = useMemo(() => {
    if (!CHRISTMAS_ENABLED) return null;
    return {
      matte: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.62,
        metalness: 0.04,
      }),
      shadow: new THREE.MeshBasicMaterial({
        color: P.shadow,
        opacity: 0.28,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
      warmGlow: new THREE.MeshStandardMaterial({
        color: P.goldBright,
        emissive: '#FFB703',
        emissiveIntensity: 0.85,
        roughness: 0.25,
        toneMapped: false,
      }),
      ornamentsA: new THREE.MeshStandardMaterial({
        color: '#F03E4D',
        emissive: '#E02438',
        emissiveIntensity: 0.55,
        roughness: 0.24,
        toneMapped: false,
      }),
      ornamentsB: new THREE.MeshStandardMaterial({
        color: '#5AD2FF',
        emissive: '#22B8CF',
        emissiveIntensity: 0.55,
        roughness: 0.24,
        toneMapped: false,
      }),
      iceberg: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.06,
      }),
    };
  }, []);

  useEffect(() => () => {
    if (geometries) {
      Object.values(geometries).forEach((geometry) => geometry?.dispose?.());
    }
    if (materials) {
      Object.values(materials).forEach((material) => material?.dispose?.());
    }
  }, [geometries, materials]);

  useFrame((state) => {
    if (!materials) return;
    const t = state.clock.getElapsedTime();
    // Soft festive twinkle across tree lights, stars and warm cabin windows.
    materials.warmGlow.emissiveIntensity = 0.72 + 0.24 * Math.sin(t * 2.1);
    materials.ornamentsA.emissiveIntensity = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.9));
    materials.ornamentsB.emissiveIntensity = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.9 + Math.PI));

    if (icebergsRef.current) {
      icebergsRef.current.position.z = OCEAN_Z + Math.sin(t * 0.95) * 0.008;
    }
  });

  if (!CHRISTMAS_ENABLED || !geometries || !materials) return null;

  return (
    <group name="christmas-board-decorations">
      {geometries.shadow && (
        <mesh
          geometry={geometries.shadow}
          material={materials.shadow}
          renderOrder={2}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      )}
      {geometries.matte && (
        <mesh
          geometry={geometries.matte}
          material={materials.matte}
          renderOrder={4}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      )}
      {geometries.warmGlow && (
        <mesh
          geometry={geometries.warmGlow}
          material={materials.warmGlow}
          renderOrder={5}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      )}
      {geometries.ornamentsA && (
        <mesh
          geometry={geometries.ornamentsA}
          material={materials.ornamentsA}
          renderOrder={5}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      )}
      {geometries.ornamentsB && (
        <mesh
          geometry={geometries.ornamentsB}
          material={materials.ornamentsB}
          renderOrder={5}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      )}
      {geometries.iceberg && (
        <mesh
          ref={icebergsRef}
          position={[0, 0, OCEAN_Z]}
          geometry={geometries.iceberg}
          material={materials.iceberg}
          renderOrder={3}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      )}
    </group>
  );
});

ChristmasBoardDecorations.displayName = 'ChristmasBoardDecorations';

export default ChristmasBoardDecorations;
