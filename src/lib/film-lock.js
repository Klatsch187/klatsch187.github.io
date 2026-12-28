/**
 * The lock on the films. The repository is public, so it only holds film
 * addresses that are encrypted: anybody can lock a film with the public key in
 * src/data/film-lock.json, only the password opens the private key next to it.
 * Runs in the browser and in Node.
 */
const RSA = { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const ROUNDS = 600_000; // makes every guess at the password slow
const PREFIX = 'locked:';

const toText = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function passwordKey(password, salt, rounds) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC').trim()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** A new lock for a password. The result may be public. */
export async function createLock(password, rounds = ROUNDS) {
  const pair = await crypto.subtle.generateKey(RSA, true, ['encrypt', 'decrypt']);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await passwordKey(password, salt, rounds);
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  return { rounds, salt: toText(salt), iv: toText(iv), publicKey: toText(await crypto.subtle.exportKey('spki', pair.publicKey)), privateKey: toText(secret) };
}

export const isLocked = (value) => /^locked:[A-Za-z0-9+/]{342}==$/.test(value);

/** Locks the id of a film. Needs no password. */
export async function lockFilm(id, lock) {
  const key = await crypto.subtle.importKey('spki', toBytes(lock.publicKey), RSA, false, ['encrypt']);
  return PREFIX + toText(await crypto.subtle.encrypt(RSA, key, new TextEncoder().encode(id)));
}

/** The key that opens the films, as text. Null if the password is wrong. */
export async function openLock(password, lock) {
  const key = await passwordKey(password, toBytes(lock.salt), lock.rounds);
  try {
    return toText(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(lock.iv) }, key, toBytes(lock.privateKey)));
  } catch {
    return null;
  }
}

/** The id of a locked film. Throws if the key belongs to another lock. */
export async function openFilm(value, secret) {
  const key = await crypto.subtle.importKey('pkcs8', toBytes(secret), RSA, false, ['decrypt']);
  return new TextDecoder().decode(await crypto.subtle.decrypt(RSA, key, toBytes(value.slice(PREFIX.length))));
}
