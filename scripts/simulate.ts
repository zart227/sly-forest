import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { simulateGame } from '../src/bots';
import type { BotLevel } from '../src/engine';

const levels: BotLevel[] = ['easy', 'medium', 'hard'];
const games = 1000;
const matrix: Record<string, number> = {};

for (const left of levels) {
  for (const right of levels) {
    let leftWins = 0;
    for (let seed = 1; seed <= games; seed += 1) {
      const result = simulateGame({
        seed: seed * 31 + levels.indexOf(left) * 7 + levels.indexOf(right),
        players: [
          { id: 'a', name: left, level: left },
          { id: 'b', name: right, level: right },
        ],
      });
      if (result.state.winnerId === 'a') {
        leftWins += 1;
      }
    }
    matrix[`${left}-vs-${right}`] = leftWins;
    console.log(`${left} vs ${right}: ${leftWins}/${games}`);
  }
}

const report = [
  '# Bot simulation',
  '',
  `Games per pair: ${games}`,
  '',
  '| Matchup | Wins for first |',
  '| --- | --- |',
  ...Object.entries(matrix).map(([key, wins]) => `| ${key} | ${wins}/${games} |`),
  '',
].join('\n');

writeFileSync(join(__dirname, '..', 'docs', 'bot-sim.md'), report);
console.log('Wrote docs/bot-sim.md');
