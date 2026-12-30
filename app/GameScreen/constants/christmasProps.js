import { svgPoint } from './mapCoordinates';

export const CHRISTMAS_PROP_PALETTE = {
  pineDark: '#165236',
  pineMid: '#1F6F49',
  pineLight: '#2A875A',
  snow: '#F8FBFF',
  snowShade: '#E1EEF7',
  trunk: '#7A4C2A',
  cabinWood: '#8B5A34',
  cabinRed: '#B8303A',
  cabinTrim: '#F4E6CC',
  chimney: '#7C433B',
  festiveRed: '#C8243B',
  brightRed: '#E63946',
  gold: '#F2B33D',
  goldBright: '#FFE066',
  ribbonGreen: '#1E7A50',
  giftBlue: '#2D7DD2',
  carrot: '#F28C28',
  charcoal: '#24303C',
  iceTop: '#F4FAFF',
  iceMid: '#BEE6F7',
  iceBase: '#89CCE8',
  shadow: '#8C7E65',
};

const landProp = (id, type, svgX, svgY, scale = 1, rotation = 0, variant = 0) => {
  const point = svgPoint(svgX, svgY);
  return {
    id,
    type,
    x: point.x,
    y: point.y,
    scale,
    rotation,
    variant,
  };
};

// Verified against assets/models/world-map-vector-mobile.glb so every land prop
// sits on solid land and stays clear of both the Christmas and default routes.
export const CHRISTMAS_LAND_PROPS = [
  // Iceland (start area & RouteFlight launch)
  landProp('iceland-tree', 'christmasTree', 470, 236, 1.02, 0.25, 0),
  landProp('iceland-snowman', 'snowman', 466, 233, 0.96, -0.35, 1),

  // Scotland / Northern UK
  landProp('scotland-pine', 'pine', 506, 274, 0.95, 0.4, 0),
  landProp('scotland-snowman', 'snowman', 508, 281, 0.92, 0.25, 0),

  // Lapland / Santa's Village (Northern Finland, Norway & Sweden)
  landProp('lapland-tree', 'christmasTree', 591, 232, 1.24, 0.15, 0),
  landProp('lapland-cabin', 'cabin', 599, 236, 1.15, -0.32, 1),
  landProp('lapland-gifts', 'giftCluster', 592, 239, 1.12, 0.4, 0),
  landProp('lapland-candycane', 'candyCane', 585, 224, 1.1, 0.3, 0),
  landProp('lapland-pine-1', 'pine', 603, 227, 1.15, 0.9, 1),
  landProp('lapland-pine-2', 'pine', 575, 223, 1.08, 1.7, 0),
  landProp('norway-cabin', 'cabin', 564, 234, 1.02, 0.28, 1),
  landProp('norway-pine', 'pine', 553, 245, 1.02, 2.2, 1),
  landProp('sweden-snowman', 'snowman', 566, 243, 1.02, -0.2, 1),

  // France & Iberia
  landProp('france-candycane', 'candyCane', 524, 307, 0.96, -0.45, 0),
  landProp('france-snowman', 'snowman', 525, 316, 0.95, 0.3, 0),
  landProp('france-pine', 'pine', 531, 319, 0.96, 1.1, 0),
  landProp('spain-tree', 'christmasTree', 506, 333, 1.08, -0.2, 0),
  landProp('spain-gifts', 'giftCluster', 500, 337, 1.0, 0.8, 1),
  landProp('spain-pine', 'pine', 511, 344, 0.95, 2.5, 1),

  // Alps & Central Europe (Heart of the European route loop)
  landProp('alps-cabin', 'cabin', 553, 307, 1.04, 0.22, 0),
  landProp('alps-pine-1', 'pine', 547, 303, 0.98, 0.5, 0),
  landProp('alps-pine-2', 'pine', 561, 309, 1.06, 1.9, 1),
  landProp('poland-tree', 'christmasTree', 568, 294, 1.16, 0.1, 0),
  landProp('poland-gifts', 'giftCluster', 575, 296, 1.05, -0.5, 0),
  landProp('poland-snowman', 'snowman', 563, 288, 0.98, 0.18, 1),
  landProp('czech-candycane', 'candyCane', 558, 298, 0.98, 0.55, 0),
  landProp('carpathian-cabin', 'cabin', 581, 309, 1.02, -0.28, 0),
  landProp('carpathian-pine', 'pine', 570, 315, 1.02, 2.8, 0),
  landProp('hungary-gifts', 'giftCluster', 574, 322, 0.96, 1.1, 1),

  // Eastern Europe & Karelia winter backdrop
  landProp('karelia-pine-1', 'pine', 610, 250, 1.14, 0.3, 1),
  landProp('karelia-cabin', 'cabin', 616, 260, 1.08, -0.35, 1),
  landProp('russia-pine-1', 'pine', 612, 274, 1.1, 1.4, 0),
  landProp('russia-tree', 'christmasTree', 618, 282, 1.14, -0.15, 0),
  landProp('russia-gifts', 'giftCluster', 626, 283, 1.02, 0.6, 1),
  landProp('russia-snowman', 'snowman', 615, 293, 1.0, -0.25, 0),
  landProp('ukraine-pine', 'pine', 622, 306, 1.04, 2.1, 1),

  // Balkans, Greece finish & Anatolia
  landProp('balkan-pine', 'pine', 577, 329, 0.92, 0.7, 0),
  landProp('finish-tree', 'christmasTree', 604, 344, 1.12, -0.22, 0),
  landProp('finish-gifts', 'giftCluster', 611, 346, 1.05, 0.35, 0),
  landProp('finish-candycane', 'candyCane', 618, 344, 1.02, -0.3, 0),
  landProp('anatolia-pine', 'pine', 624, 348, 1.0, 1.5, 1),
];

// Floating icebergs in open North Atlantic / Norwegian Sea water.
export const CHRISTMAS_OCEAN_PROPS = [
  landProp('iceberg-atlantic-1', 'iceberg', 485, 253, 1.05, 0.4, 0),
  landProp('iceberg-atlantic-2', 'iceberg', 513, 240, 1.18, 1.7, 1),
  landProp('iceberg-atlantic-3', 'iceberg', 466, 270, 0.96, 2.6, 0),
  landProp('iceberg-norwegian', 'iceberg', 520, 258, 0.92, -0.8, 1),
];
