// Two example reading tracks: one with branches, one simple list.
const track = (id, name, order, steps) => ({
  id: 'track-' + id,
  type: 'track',
  name,
  order,
  steps,
  ts: { name: 1, order: 1, steps: 1 },
});
const step = (name, sub, books) => ({ name, sub, books: books.map(([id, why]) => ['book-' + id, why]) });

export default [
  track('mind', 'How the mind works', 0, [
    step('Start here', '', [
      ['brain', 'A friendly tour of the brain, with pictures.'],
      ['tennis', 'What attention feels like from the inside.'],
    ]),
    step('Habits', 'How behaviour sticks', [
      ['atomic', 'Small steps and good systems.'],
      ['disc', 'Short, practical and direct.'],
    ]),
    step('People', 'Emotion and persuasion', [
      ['voss', 'Negotiation as listening.'],
      ['frankl', 'Meaning under extreme pressure.'],
    ]),
    step('Go deeper', '', [
      ['kahneman', 'The long one: how judgment works and fails.'],
      ['gpt', 'A different kind of mind.'],
    ]),
  ]),
  track('spanish', 'Novels in Spanish', 1, [
    step('', '', [
      ['problema', 'A light start: a classic mystery.'],
      ['revolucion', 'Adventure with history behind it.'],
      ['ines', 'The conquest of Chile, told by a woman.'],
      ['pascual', 'Short and hard.'],
    ]),
  ]),
];
