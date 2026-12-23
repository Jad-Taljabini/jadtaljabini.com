// Jingle Bells (James Lord Pierpont, 1857). In C, its first three notes are E E E: the same three that end the name DANIELE.
export const BEAT = .3;
export const SONG = 2.45; // seconds from the first letter to the first bar
export const LETTERS = [0, .66, 1.27, 1.84, SONG, SONG + BEAT, SONG + 2 * BEAT];
export const CHORUS = 64; // beats
// The name once more, alone, slower and slower
export const CODA = [0, 1, 2, 3, 4, 5, 6].map(index => SONG + (2 * CHORUS + 1) * BEAT + index * .46 + index * index * .035);

const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const key = number => 440 * 2 ** ((number - 69) / 12);
const frequency = (letter, octave) => key(PITCH[letter] + 12 * (octave + 1));
const TUNE = 'E1 E1 E2|E1 E1 E2|E1 G1 C1.5 D.5|E4|F1 F1 F1.5 F.5|F1 E1 E1 E.5 E.5|E1 D1 D1 E1|D2 G2|E1 E1 E2|E1 E1 E2|E1 G1 C1.5 D.5|E4|F1 F1 F1.5 F.5|F1 E1 E1 E.5 E.5|G1 G1 F1 D1|C4'
  .split('|').map(bar => bar.split(' ').map(note => [note[0], +note.slice(1)]));
const CHORDS = { C: [48, 43, [64, 67, 72]], F: [41, 48, [65, 69, 72]], D: [50, 45, [66, 69, 72]], G: [43, 50, [65, 67, 71]] }; // bass, the other bass, and the chord in between
const HARMONY = 'CCCCFCDGCCCCFCGC';
const SILENT = 11; // the bar in which nobody dares to breathe

export const score = () => {
  const list = [];
  ['D', 'A', 'G', 'B'].forEach((letter, index) => list.push({ time: LETTERS[index], voice: 'box', frequency: frequency(letter, 5), velocity: 1 }));
  for (let round = 0; round < 2; round++) {
    const soft = round ? .55 : 1;
    TUNE.forEach((bar, number) => {
      const from = SONG + (round * CHORUS + number * 4) * BEAT, scared = !round && number === SILENT, begun = round || number > 0;
      let beat = 0;
      for (const [letter, long] of bar) {
        const time = from + beat * BEAT, velocity = (beat % 2 ? .82 : 1) * (round ? .62 : 1);
        list.push({ time, voice: 'box', frequency: frequency(letter, 6), velocity, pan: .12 });
        if (begun) list.push({ time, voice: 'box', frequency: frequency(letter, 5), velocity: velocity * .7, pan: -.12 });
        beat += long;
      }
      if (scared) return;
      const [root, fifth, chord] = CHORDS[HARMONY[number]];
      for (let count = begun ? 0 : 2; count < 4; count++) {
        const time = from + count * BEAT;
        if (count % 2) chord.forEach((number, index) => list.push({ time: time + index * .004, voice: 'box', frequency: key(number), velocity: .24 * soft, pan: (index - 1) * .5 }));
        else list.push({ time, voice: 'low', frequency: key(count ? fifth : root), velocity: .8 * soft });
        list.push({ time, voice: 'bells', velocity: (count % 2 ? .7 : 1) * soft });
        list.push({ time: time + BEAT / 2, voice: 'bells', velocity: .4 * soft });
      }
      if (number === 7 && !round) list.push({ time: from + 3 * BEAT, voice: 'whip' });
    });
  }
  const end = CODA[0];
  [['D', 5], ['A', 5], ['G', 5], ['B', 5], ['E', 6], ['E', 6], ['E', 6]].forEach(([letter, octave], index) => list.push({ time: CODA[index], voice: 'box', frequency: frequency(letter, octave), velocity: .7 - index * .05 }));
  list.push({ time: end + 5.6, voice: 'box', frequency: frequency('C', 5), velocity: .5 }, { time: end + 5.62, voice: 'box', frequency: frequency('G', 5), velocity: .32 }, { time: end + 5.64, voice: 'box', frequency: frequency('C', 6), velocity: .4 });
  return list.sort((a, b) => a.time - b.time);
};
