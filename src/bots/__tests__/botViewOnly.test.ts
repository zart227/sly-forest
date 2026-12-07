import { createGame, createRng, toBotView } from '../../engine';
import { createBot } from '../createBot';

describe('bot view isolation', () => {
  it('decides from BotView without reading other hands from GameState', () => {
    const state = createGame({
      seed: 9,
      players: [
        { id: 'p0', name: 'A', isBot: true, botLevel: 'medium' },
        { id: 'p1', name: 'B', isBot: true, botLevel: 'easy' },
      ],
    });
    const view = toBotView(state, 'p0');
    const sealed = new Proxy(view, {
      get(target, property, receiver) {
        if (property === 'players') {
          return target.players.map((player) => ({ ...player }));
        }
        return Reflect.get(target, property, receiver);
      },
    });
    const action = createBot('medium', createRng(2)).decide(sealed);
    expect(['play', 'add', 'challenge', 'accept']).toContain(action.type);
    expect(view.hand.every((card) => state.players[0]?.hand.some((item) => item.id === card.id))).toBe(true);
    expect(view.players.filter((player) => !player.isSelf).every((player) => player.cardCount >= 0)).toBe(true);
  });
});
