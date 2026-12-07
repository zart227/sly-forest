import { createGame } from '@/engine';
import { PBKDF2_ITERATIONS } from '../constants';
import { deriveKey, hashPassword, openState, sealState, verifyPassword } from '../crypto';

const fast = 1_000;

describe('room crypto', () => {
  it('stores a verifier that is not the password and not the room key', async () => {
    const hash = await hashPassword('forest', fast);
    const key = await deriveKey('forest', 'room-1', fast);
    expect(hash).not.toBe('forest');
    expect(hash.includes(key)).toBe(false);
    expect(await verifyPassword('forest', hash)).toBe(true);
    expect(await verifyPassword('woods', hash)).toBe(false);
  });

  it('derives the same key for the same password and room', async () => {
    const first = await deriveKey('forest', 'room-1', fast);
    const second = await deriveKey('forest', 'room-1', fast);
    const otherRoom = await deriveKey('forest', 'room-2', fast);
    expect(first).toBe(second);
    expect(first).not.toBe(otherRoom);
  });

  it('seals the state so the stored blob is not the json and not the key', async () => {
    const state = createGame({
      seed: 4,
      players: [
        { id: 's0', name: 'Ann' },
        { id: 's1', name: 'Bo' },
      ],
    });
    const key = await deriveKey('forest', 'room-1', fast);
    const sealed = await sealState(state, key, 'room-1', 1);
    expect(sealed.includes(key)).toBe(false);
    expect(sealed.includes(JSON.stringify(state))).toBe(false);
    expect(await openState(sealed, key, 'room-1', 1)).toEqual(state);
    expect(await openState(sealed, key, 'room-1', 2)).toBeNull();
    expect(await openState(sealed, await deriveKey('other', 'room-1', fast), 'room-1', 1)).toBeNull();
  });

  it('uses 100000 iterations in production', () => {
    expect(PBKDF2_ITERATIONS).toBe(100_000);
  });
});