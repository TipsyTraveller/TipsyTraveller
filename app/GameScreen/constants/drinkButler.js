// Leaf constants of the Drink Butler card: no imports, so challenge lookup can use them.
export const DRINK_BUTLER_ID = 'drinkButler';
export const DRINK_BUTLER_KIND = 'drinkButler';
export const BUTLER_POINTS = 10;

// The card text is interface text (it names the butler), see `challenge.butler.*`.
export const DRINK_BUTLER_CHALLENGE = {
  id: DRINK_BUTLER_ID,
  kind: DRINK_BUTLER_KIND,
  title: 'De Drank-Butler',
  prompt: '',
  penaltySips: 1,
  drinkRules: { success: 'none', failure: 'wholeTeam' },
};
