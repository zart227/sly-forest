import type { PublicSeat } from '@/online/types';
import {
  isFatalRoomError,
  readReplacedSeen,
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
    ...patch,
  };
}

describe('online table labels and records', () => {
  it('translates an original bot from its slot and keeps a replaced name', () => {
    expect(seatTitle(seat({ slot: 2, name: 'Bot 2', isBot: true, replaced: false }), 'Бот 2')).toBe('Бот 2');
    expect(
      seatTitle(seat({ slot: 1, name: 'Ann', isBot: true, replaced: true, presence: 'replaced' }), 'Бот 1'),
    ).toBe('Ann ●');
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
