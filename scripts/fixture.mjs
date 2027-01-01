// Writes tests/fixtures/library.json, the 20-book library the tests use.
import fs from 'fs';
import records from '../tests/fixtures/records.js';
import tracks from '../tests/fixtures/tracks.js';

const out = { app: 'book-notes', version: 1, records: [...records(), ...tracks] };
fs.writeFileSync('tests/fixtures/library.json', JSON.stringify(out));
console.log(out.records.length, 'records');
