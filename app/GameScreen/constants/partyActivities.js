export const CHRISTMAS_CHALLENGE_POINTS = 10;
export const PARTY_ACTIVITY_TYPE = 'partyActivity';
export const CHARADES = 'charades';
export const SYNCHRONIZED_SIP = 'synchronizedSip';
export const HIVE_MIND = 'hiveMind';
export const WEATHER_SIPS = 'weatherSips';

export const PARTY_ACTIVITIES = {
  [CHARADES]: { durationSeconds: 30, successPoints: CHRISTMAS_CHALLENGE_POINTS },
  [SYNCHRONIZED_SIP]: { durationSeconds: 15, successPoints: CHRISTMAS_CHALLENGE_POINTS },
  [HIVE_MIND]: { successPoints: CHRISTMAS_CHALLENGE_POINTS },
  [WEATHER_SIPS]: {},
};
