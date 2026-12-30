import AsyncStorage from '@react-native-async-storage/async-storage';
import { createChristmasPlan, createChristmasRoomSnapshot, validateChristmasPlan } from '../../GameScreen/constants/christmasPlan';

const PLAN_KEY = 'tipsytraveller_christmas_plan_v1';

export const loadChristmasPlan = async () => {
  const saved = await AsyncStorage.getItem(PLAN_KEY);
  return saved ? validateChristmasPlan(JSON.parse(saved)) : createChristmasPlan();
};

export const saveChristmasPlan = async (plan) => {
  const validated = validateChristmasPlan(plan);
  await AsyncStorage.setItem(PLAN_KEY, JSON.stringify(validated));
  return validated;
};

export const loadChristmasRoomSnapshot = async () => createChristmasRoomSnapshot(await loadChristmasPlan());
