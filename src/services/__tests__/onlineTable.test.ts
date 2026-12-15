import type { PublicSeat } from '@/online/types';
import {
  formatReconnectCountdown,
  isFatalRoomError,
  readReplacedSeen,
  reconnectSeatLabel,
  rememberReplaced,
  seatTitle,
  unseenReplacedSeats,
} from '@/services/onlineApi';
import { readValue, removeValue, storageKeys } from '@/services/storage';
import { recordOnlineFinish, useStats } from '@/store/statsStore';

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    throw new Error('no native mmkv');
  },
}));

function seat(
  patch: Partial<PublicSeat> & Pick<PublicSeat, 'slot' | 'name' | 'isBot' | 'replaced'>,
): PublicSeat {
  return {
    presence: 'online',
    cardCount: 3,
    reconnectUntil: null,
    botLevel: null,
    ...patch,
  };
}

describe('online table labels and records', () => {
  it('marks replaced humans and original bots with a permanent bot label', () => {
    expect(seatTitle(seat({ slot: 2, name: '', isBot: true, replaced: false }), 'Бот 2', 'бот')).toBe(
      'Бот 2 (бот)',
    );
    expect(seatTitle(seat({ slot: 2, name: 'Bot 2', isBot: true, replaced: false }), 'Бот 2', 'бот')).toBe(
      'Бот 2 (бот)',
    );
    expect(
      seatTitle(
        seat({ slot: 1, name: 'Ann', isBot: true, replaced: true, presence: 'replaced' }),
        'Бот 1',
        'бот',
      ),
    ).toBe('Ann (бот)');
    expect(seatTitle(seat({ slot: 0, name: 'Bo', isBot: false, replaced: false }), 'Бот 0', 'бот')).toBe(
      'Bo',
    );
  });

  it('formats a reconnect countdown and shows it only while reconnecting', () => {
    const until = 75_000;
    expect(formatReconnectCountdown(until, 0)).toBe('1:15');
    expect(formatReconnectCountdown(until, 60_000)).toBe('0:15');
    expect(formatReconnectCountdown(until, 74_001)).toBe('0:01');
    expect(formatReconnectCountdown(until, 75_000)).toBe('0:00');
    expect(formatReconnectCountdown(until, 90_000)).toBe('0:00');
    expect(formatReconnectCountdown(null, 0)).toBeNull();
    const waiting = seat({
      slot: 0,
      name: 'Ann',
      isBot: false,
      replaced: false,
      presence: 'reconnecting',
      reconnectUntil: until,
    });
    expect(reconnectSeatLabel(waiting, 'Ann', 'Reconnecting', 60_000)).toBe('Ann · Reconnecting 0:15');
    expect(reconnectSeatLabel({ ...waiting, reconnectUntil: null }, 'Ann', 'Reconnecting', 0)).toBe(
      'Ann · Reconnecting',
    );
    expect(
      reconnectSeatLabel({ ...waiting, presence: 'online', reconnectUntil: null }, 'Ann', 'Reconnecting', 0),
    ).toBe('Ann');
  });

  it('remembers a replaced seat once on this device', () => {
    removeValue(storageKeys.replacedSeen);
    const roomId = 'room-replaced';
    const seats = [seat({ slot: 1, name: 'Ann', isBot: true, replaced: true, presence: 'replaced' })];
    expect(unseenReplacedSeats(roomId, seats, readReplacedSeen()).map((item) => item.slot)).toEqual([1]);
    rememberReplaced(roomId, 1);
    expect(unseenReplacedSeats(roomId, seats, readReplacedSeen())).toEqual([]);
    rememberReplaced(roomId, 1);
    expect([...readReplacedSeen()]).toEqual(['room-replaced:1']);
  });

  it('keeps an abandoned table and still leaves on close, kick, or a gone seat', () => {
    expect(isFatalRoomError('room.abandoned')).toBe(false);
    expect(isFatalRoomError('room.closed')).toBe(true);
    expect(isFatalRoomError('room.kicked')).toBe(true);
    expect(isFatalRoomError('room.seatGone')).toBe(true);
    expect(isFatalRoomError('room.seatGone', 'lobby')).toBe(true);
    expect(isFatalRoomError('room.seatGone', 'playing')).toBe(false);
    expect(isFatalRoomError('room.kicked', 'playing')).toBe(true);
  });

  it('records one finished online game and a win only when asked', () => {
    removeValue(storageKeys.stats);
    removeValue(storageKeys.recordedRooms);
    useStats.setState({ games: 0, wins: 0 });
    recordOnlineFinish('room-win', true);
    recordOnlineFinish('room-win', false);
    expect(useStats.getState().games).toBe(1);
    expect(useStats.getState().wins).toBe(1);
    recordOnlineFinish('room-loss', false);
    expect(useStats.getState().games).toBe(2);
    expect(useStats.getState().wins).toBe(1);
    expect(JSON.parse(readValue(storageKeys.stats) ?? '{}')).toEqual({ games: 2, wins: 1 });
  });
});
