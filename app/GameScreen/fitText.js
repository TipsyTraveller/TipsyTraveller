export const LINE_HEIGHT = 1.2;
// A second line must make the text at least this much larger.
const WRAP_GAIN = 1.15;

// Widest advance per character in dogicapixelbold, in em; dogicapixel is never wider.
const getCharacterWidth = (character) => {
  if (character === ' ') return 0.5;
  if (/[A-Za-z0-9]/.test(character)) return /[DMWmw]/.test(character) ? 1.25 : 1;
  return character.codePointAt(0) < 0x250 ? 1.25 : 1.5;
};

const getWidth = (text) => [...text].reduce((total, character) => total + getCharacterWidth(character), 0);

/** Largest font size at which the whole text fits the box, on one line or split evenly between two words. */
export const fitText = (text, { max, width, height = max * LINE_HEIGHT }) => {
  const words = String(text).trim().split(/\s+/);
  const layOut = (lines) => {
    const longest = Math.max(1, ...lines.map(getWidth));
    return {
      text: lines.join('\n'),
      lines: lines.length,
      longest,
      fontSize: Math.min(max, width / longest, height / (lines.length * LINE_HEIGHT)),
    };
  };
  const oneLine = layOut([words.join(' ')]);
  const [twoLines] = words.slice(1)
    .map((_, index) => layOut([words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')]))
    .sort((a, b) => a.longest - b.longest);
  const { longest, ...best } = twoLines?.fontSize > oneLine.fontSize * WRAP_GAIN ? twoLines : oneLine;
  return best;
};
