import { isChristmasGame } from './christmasEvent';

export const MODEL_OPTIONS = [
  {
    id: 'barrel_roadster',
    label: 'Barrel Roadster',
    source: require('../../../assets/models/barrel_roadster.glb'),
    image: require('../../../assets/images/vehicles/barrel_roadster.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
  },
  {
    id: 'crate_cruiser',
    label: 'Crate Cruiser',
    source: require('../../../assets/models/crate_cruiser.glb'),
    image: require('../../../assets/images/vehicles/crate_cruiser.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
  },
  {
    id: 'party_cooler_cart',
    label: 'Party Cooler Cart',
    source: require('../../../assets/models/party_cooler_cart.glb'),
    image: require('../../../assets/images/vehicles/party_cooler_cart.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
  },
  {
    id: 'tuk_tuk_taproom',
    label: 'Tuk Tuk Taproom',
    source: require('../../../assets/models/tuk_tuk_taproom.glb'),
    image: require('../../../assets/images/vehicles/tuk_tuk_taproom.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
  },
  {
    id: 'vw_camper_van',
    label: 'VW Camper Van',
    source: require('../../../assets/models/vw_camper_van.glb'),
    image: require('../../../assets/images/vehicles/vw_camper_van.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
  },
  {
    id: 'reindeer_quad',
    label: 'Reindeer Quad',
    source: require('../../../assets/models/reindeer_quad.glb'),
    image: require('../../../assets/images/vehicles/reindeer_quad.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
    christmas: true,
  },
  {
    id: 'sleigh_hotrod',
    label: 'Sleigh Hot Rod',
    source: require('../../../assets/models/sleigh_hotrod.glb'),
    image: require('../../../assets/images/vehicles/sleigh_hotrod.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
    christmas: true,
  },
  {
    id: 'gluhwein_truck',
    label: 'Glühwein Truck',
    source: require('../../../assets/models/gluhwein_truck.glb'),
    image: require('../../../assets/images/vehicles/gluhwein_truck.png'),
    preserveMaterials: true,
    yaw: Math.PI / 2,
    christmas: true,
  },
];

export const CHRISTMAS_MODEL_OPTIONS = MODEL_OPTIONS.filter((model) => model.christmas);

export const getModelOptionsForGame = (gameData) => (
  isChristmasGame(gameData) ? CHRISTMAS_MODEL_OPTIONS : MODEL_OPTIONS
);

export const getModelOption = (modelId) => (
  MODEL_OPTIONS.find((model) => model.id === modelId) || MODEL_OPTIONS[0]
);

export const getDefaultModelOption = (teamIndex, gameData) => {
  const options = getModelOptionsForGame(gameData);
  return isChristmasGame(gameData)
    ? options[(teamIndex || 0) % options.length]
    : options[0];
};
