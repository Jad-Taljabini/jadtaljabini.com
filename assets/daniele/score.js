// The tune is not composed: every letter is a note. A to G are the English names of the notes,
// and after G the alphabet starts again, seven letters at a time (H is A again, I is B, …).
// Only octaves and timing are chosen here. 3/4, eight bars.
export const BEATS = 24;

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

const noteOf = letter => 'ABCDEFG'[(letter.charCodeAt(0) - 65) % 7];
export const nameOf = letter => NAMES[noteOf(letter)];

const line = parts => parts.map(([letter, octave, beat], index) => ({
  letter, beat, index,
  frequency: 440 * 2 ** ((SEMITONES[noteOf(letter)] - 9) / 12 + octave - 4),
}));

// Daniele Nicolia
export const FIRST = line([
  ['D', 5, 0], ['A', 5, 2], ['N', 5, 3], ['I', 5, 5], ['E', 6, 6], ['L', 6, 7], ['E', 6, 8],
  ['N', 5, 12], ['I', 5, 14], ['C', 6, 15], ['O', 5, 17], ['L', 6, 18], ['I', 5, 20], ['A', 5, 21],
]);

// Jad Taljabini: begins where the other name ends, and its D lands on the other D
export const SECOND = line([
  ['J', 4, 21], ['A', 4, 23], ['D', 4, 0],
  ['T', 4, 1], ['A', 4, 2], ['L', 4, 3], ['J', 4, 6], ['A', 3, 9], ['B', 3, 12], ['I', 4, 14], ['N', 4, 18], ['I', 3, 20],
]);
