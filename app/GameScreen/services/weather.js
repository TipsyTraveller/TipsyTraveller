import { isValidTemperature } from '../partyActivity';

export const getCurrentTemperature = async ({ latitude, longitude }, signal) => {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m&temperature_unit=celsius`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Weather request failed');
  const { current } = await response.json();
  if (!isValidTemperature(current?.temperature_2m)) throw new Error('Weather response has no temperature');
  return current.temperature_2m;
};
