import type { GameState } from '@/engine';
import { KEY_SALT_PREFIX, PBKDF2_ITERATIONS } from './constants';

const text = new TextEncoder();

function asBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function b64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function deriveBits(password: string, salt: Uint8Array, iterations: number, bits: number): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey('raw', asBuffer(text.encode(password)), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: asBuffer(salt), iterations, hash: 'SHA-256' },
    material,
    bits,
  );
  return new Uint8Array(derived);
}

export async function hashPassword(password: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveBits(password, salt, iterations, 256);
  return `pbkdf2$${iterations}$${bytesToB64(salt)}$${bytesToB64(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, rounds, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'pbkdf2' || !rounds || !saltB64 || !hashB64) {
    return false;
  }
  const iterations = Number(rounds);
  if (!Number.isInteger(iterations) || iterations < 1) {
    return false;
  }
  const actual = await deriveBits(password, b64ToBytes(saltB64), iterations, 256);
  const expected = b64ToBytes(hashB64);
  if (actual.length !== expected.length) {
    return false;
  }
  let diff = 0;
  for (let index = 0; index < actual.length; index += 1) {
    diff |= (actual[index] ?? 0) ^ (expected[index] ?? 0);
  }
  return diff === 0;
}

export async function deriveKey(password: string, roomId: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const bits = await deriveBits(password, text.encode(`${KEY_SALT_PREFIX}${roomId}`), iterations, 256);
  return bytesToB64(bits);
}

async function aesKey(keyB64: string, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', asBuffer(b64ToBytes(keyB64)), 'AES-GCM', false, [usage]);
}

export async function sealState(state: GameState, key: string, roomId: string, version: number): Promise<string> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: asBuffer(nonce), additionalData: asBuffer(text.encode(`${roomId}:${version}`)) },
      await aesKey(key, 'encrypt'),
      asBuffer(text.encode(JSON.stringify(state))),
    ),
  );
  const packed = new Uint8Array(nonce.length + cipher.length);
  packed.set(nonce, 0);
  packed.set(cipher, nonce.length);
  return bytesToB64(packed);
}

export async function openState(sealed: string, key: string, roomId: string, version: number): Promise<GameState | null> {
  try {
    const packed = b64ToBytes(sealed);
    const nonce = packed.slice(0, 12);
    const cipher = packed.slice(12);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: asBuffer(nonce), additionalData: asBuffer(text.encode(`${roomId}:${version}`)) },
      await aesKey(key, 'decrypt'),
      asBuffer(cipher),
    );
    const parsed: unknown = JSON.parse(new TextDecoder().decode(plain));
    if (!parsed || typeof parsed !== 'object' || !('players' in parsed) || !('seed' in parsed)) {
      return null;
    }
    return parsed as GameState;
  } catch {
    return null;
  }
}