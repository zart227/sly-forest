import { applyAction, createGame, createRng, toBotView, type BotLevel, type GameState, type RulesConfig } from '../engine';
import { createBot } from './createBot';

export type SimPlayer = {
  readonly id: string;
  readonly name: string;
  readonly level: BotLevel;
};

export type SimResult = {
  readonly state: GameState;
  readonly steps: number;
};

function hashId(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function simulateGame(options: {
  readonly seed: number;
  readonly players: readonly SimPlayer[];
  readonly rules?: Partial<RulesConfig>;
  readonly maxSteps?: number;
}): SimResult {
  const maxSteps = options.maxSteps ?? 4000;
  let state = createGame({
    seed: options.seed,
    rules: options.rules,
    players: options.players.map((player) => ({
      id: player.id,
      name: player.name,
      isBot: true,
      botLevel: player.level,
    })),
  });
  const bots = new Map(
    options.players.map((player) => [player.id, createBot(player.level, createRng(options.seed ^ hashId(player.id)))]),
  );

  let steps = 0;
  while (state.phase === 'playing') {
    if (steps >= maxSteps) {
      throw new Error(`Game seed ${options.seed} did not finish within ${maxSteps} steps.`);
    }
    const pending = state.pendingSpecial;
    const actorId =
      pending?.kind === 'slap'
        ? state.players.find((player) => !pending.slapped.includes(player.id))?.id
        : pending?.kind === 'fish'
          ? pending.waitingFor.length > 0
            ? pending.waitingFor[0]
            : pending.playerId
          : state.players[state.currentPlayerIndex]?.id;
    if (!actorId) {
      throw new Error('Current player is missing.');
    }
    const bot = bots.get(actorId);
    if (!bot) {
      throw new Error(`No bot for ${actorId}.`);
    }
    const action = bot.decide(toBotView(state, actorId));
    const result = applyAction(state, action);
    if (!result.ok) {
      throw new Error(`Bot ${actorId} (${bot.level}) played illegal ${action.type}: ${result.error.code}`);
    }
    state = result.state;
    steps += 1;
  }

  return { state, steps };
}
