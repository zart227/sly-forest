import { create } from 'zustand';

import { animationConfig } from '@/animations/animationConfig';
import { decide } from '@/bots';
import {
  applyAction,
  createGame,
  createRng,
  toBotView,
  type GameAction,
  type GameEvent,
  type GameState,
} from '@/engine';
import { parseMatch, serializeMatch, type SavedMatch } from '@/services/save';
import { playSound } from '@/services/feedback';
import { readValue, removeValue, storageKeys, writeValue } from '@/services/storage';
import { useSettings } from '@/store/settingsStore';
import { useStats } from '@/store/statsStore';
import { playersFromSetup } from '@/store/playersFromSetup';
import type { MatchMode, Setup } from '@/store/types';

type GameStore = {
  setup: Setup | null;
  state: GameState | null;
  events: readonly GameEvent[];
  inputLocked: boolean;
  covered: boolean;
  revealPending: boolean;
  dealPending: boolean;
  playSeq: number;
  errorCode: string | null;
  startGame: (setup: Setup) => void;
  dispatch: (action: GameAction) => void;
  acknowledgeReveal: () => void;
  finishDeal: () => void;
  uncover: () => void;
  resume: () => boolean;
  leave: () => void;
};

let timer: ReturnType<typeof setTimeout> | null = null;
let extraTimers: ReturnType<typeof setTimeout>[] = [];
let recorded = false;

function clearTimer(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  for (const extra of extraTimers) {
    clearTimeout(extra);
  }
  extraTimers = [];
}

function persist(match: SavedMatch | null): void {
  if (!match || match.state.phase !== 'playing') {
    removeValue(storageKeys.match);
    return;
  }
  writeValue(storageKeys.match, serializeMatch(match));
}

function playEvents(events: readonly GameEvent[], mode: MatchMode): void {
  const settings = useSettings.getState();
  for (const event of events) {
    if (event.type === 'CardsPlayed') {
      playSound('place', settings);
    }
    if (event.type === 'PileTaken' && !event.burned) {
      playSound('swoosh', settings);
    }
    if (event.type === 'QuadDiscarded') {
      playSound('quad', settings);
    }
    if (event.type === 'GameEnded') {
      const humanWon = mode === 'pass' || event.winnerId === 'p0';
      playSound(humanWon ? 'win' : 'lose', settings);
    }
  }
}

function scheduleResponses(state: GameState): void {
  const pending = state.pendingSpecial;
  if (!pending) {
    return;
  }
  const actors =
    pending.kind === 'slap'
      ? state.players.filter((player) => player.isBot && player.botLevel && !pending.slapped.includes(player.id))
      : pending.waitingFor.length > 0
        ? pending.waitingFor.flatMap((id) => {
            const player = state.players.find((candidate) => candidate.id === id);
            return player?.isBot && player.botLevel ? [player] : [];
          })
        : state.players.filter((player) => player.id === pending.playerId && player.isBot && player.botLevel);
  actors.forEach((actor, index) => {
    if (!actor.botLevel) {
      return;
    }
    const delay = animationConfig.bot.minDelayMs + index * 180;
    extraTimers.push(
      setTimeout(() => {
        const latest = useGame.getState().state;
        if (!latest || latest.phase !== 'playing' || !latest.pendingSpecial) {
          return;
        }
        const action = decide(
          actor.botLevel ?? 'medium',
          toBotView(latest, actor.id),
          createRng((latest.seed + latest.turnNumber * 997 + index) >>> 0),
        );
        commit(action, true);
      }, delay),
    );
  });
}

function queueOpponent(): void {
  clearTimer();
  const { state, setup, revealPending, covered } = useGame.getState();
  if (!state || !setup || state.phase !== 'playing' || revealPending || covered || setup.mode !== 'bots') {
    if (state && state.phase === 'playing' && !revealPending && !covered) {
      useGame.setState({ inputLocked: false });
    }
    return;
  }
  if (state.pendingSpecial) {
    useGame.setState({ inputLocked: false });
    scheduleResponses(state);
    return;
  }
  const player = state.players[state.currentPlayerIndex];
  if (!player?.isBot || !player.botLevel) {
    useGame.setState({ inputLocked: false });
    return;
  }
  useGame.setState({ inputLocked: true });
  const span = animationConfig.bot.maxDelayMs - animationConfig.bot.minDelayMs;
  const delay = animationConfig.bot.minDelayMs + Math.floor(Math.random() * (span + 1));
  timer = setTimeout(() => {
    const latest = useGame.getState().state;
    const actor = latest?.players[latest.currentPlayerIndex];
    if (!latest || !actor?.isBot || !actor.botLevel || latest.phase !== 'playing') {
      return;
    }
    const action = decide(
      actor.botLevel,
      toBotView(latest, actor.id),
      createRng((latest.seed + latest.turnNumber * 997) >>> 0),
    );
    commit(action, true);
  }, delay);
}

function commit(action: GameAction, fromBot: boolean): void {
  const { state, setup, inputLocked } = useGame.getState();
  if (!state || !setup || state.phase !== 'playing') {
    return;
  }
  if (inputLocked && !fromBot) {
    return;
  }
  const result = applyAction(state, action);
  if (!result.ok) {
    useGame.setState({ errorCode: result.error.code });
    return;
  }
  const challenged = result.events.some((event) => event.type === 'BluffCalled' || event.type === 'CardRevealed');
  const played = result.events.some((event) => event.type === 'CardsPlayed');
  const finished = result.state.phase === 'finished';
  const openSlap = result.state.pendingSpecial?.kind === 'slap';
  if (finished && !recorded) {
    recorded = true;
    useStats.getState().record(result.state);
  }
  persist(finished ? null : { setup, state: result.state });
  playEvents(result.events, setup.mode);
  useGame.setState({
    state: result.state,
    events: result.events,
    errorCode: null,
    revealPending: challenged,
    dealPending: false,
    playSeq: useGame.getState().playSeq + (played ? 1 : 0),
    covered: setup.mode === 'pass' && !finished && !challenged && !openSlap,
    inputLocked: fromBot || challenged || finished || (setup.mode === 'pass' && !openSlap),
  });
  if (!challenged && !finished && setup.mode === 'bots') {
    queueOpponent();
  }
}

export const useGame = create<GameStore>((set, get) => ({
  setup: null,
  state: null,
  events: [],
  inputLocked: false,
  covered: false,
  revealPending: false,
  dealPending: false,
  playSeq: 0,
  errorCode: null,
  startGame: (setup) => {
    clearTimer();
    recorded = false;
    const players = playersFromSetup(setup);
    const state = createGame({
      seed: Date.now() >>> 0,
      players,
      rules: { specialCardsEnabled: setup.specialCardsEnabled },
    });
    persist({ setup, state });
    playSound('deal', useSettings.getState());
    set({
      setup,
      state,
      events: [],
      errorCode: null,
      revealPending: false,
      dealPending: true,
      playSeq: 0,
      covered: setup.mode === 'pass',
      inputLocked: setup.mode === 'pass',
    });
    if (setup.mode === 'bots') {
      queueOpponent();
    }
  },
  dispatch: (action) => {
    commit(action, false);
  },
  acknowledgeReveal: () => {
    const { state, setup } = get();
    const finished = state?.phase === 'finished';
    set({
      revealPending: false,
      covered: setup?.mode === 'pass' && !finished,
      inputLocked: setup?.mode === 'pass' || finished,
    });
    if (!finished && setup?.mode === 'bots') {
      queueOpponent();
    }
  },
  finishDeal: () => {
    set({ dealPending: false });
  },
  uncover: () => {
    set({ covered: false, inputLocked: false });
  },
  resume: () => {
    const raw = readValue(storageKeys.match);
    const match = raw ? parseMatch(raw) : null;
    if (!match || match.state.phase !== 'playing') {
      return false;
    }
    clearTimer();
    recorded = false;
    set({
      setup: match.setup,
      state: match.state,
      events: [],
      errorCode: null,
      revealPending: false,
      dealPending: false,
      covered: match.setup.mode === 'pass' && match.state.pendingSpecial?.kind !== 'slap',
      inputLocked: match.setup.mode === 'pass' && match.state.pendingSpecial?.kind !== 'slap',
    });
    if (match.setup.mode === 'bots') {
      queueOpponent();
    }
    return true;
  },
  leave: () => {
    clearTimer();
    persist(null);
    set({
      setup: null,
      state: null,
      events: [],
      errorCode: null,
      revealPending: false,
      dealPending: false,
      covered: false,
      inputLocked: false,
    });
  },
}));
