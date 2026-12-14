import { bindSessionStore, type StringStore } from '../webSession';

function memoryStore(): StringStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe('web session store', () => {
  it('keeps two windows as two players', () => {
    const left = bindSessionStore(memoryStore(), 'sly:');
    const right = bindSessionStore(memoryStore(), 'sly:');
    left.set('online-room-id', 'room-a');
    right.set('online-room-id', 'room-b');

    expect(left.getString('online-room-id')).toBe('room-a');
    expect(right.getString('online-room-id')).toBe('room-b');
  });

  it('keeps a value in the same window and drops it on remove', () => {
    const bucket = bindSessionStore(memoryStore(), 'sly-secure:');
    bucket.set('online-room-key', 'secret');
    expect(bucket.getString('online-room-key')).toBe('secret');
    bucket.remove('online-room-key');
    expect(bucket.getString('online-room-key')).toBeUndefined();
  });
});
