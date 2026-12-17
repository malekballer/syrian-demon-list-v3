import { createHash, randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

const { SDL_X_CLIENT_ID, SDL_X_CLIENT_SECRET, SDL_X_STATE_DIR, SDL_X_REDIRECT_URI } = process.env;
if (!SDL_X_CLIENT_ID || !SDL_X_STATE_DIR || !SDL_X_REDIRECT_URI) {
  throw new Error('Set SDL_X_CLIENT_ID, SDL_X_STATE_DIR, and the registered SDL_X_REDIRECT_URI.');
}
const redirect = new URL(SDL_X_REDIRECT_URI);
const verifier = randomBytes(48).toString('base64url');
const state = randomBytes(24).toString('base64url');
const authorize = new URL('https://x.com/i/oauth2/authorize');
authorize.search = new URLSearchParams({
  response_type: 'code', client_id: SDL_X_CLIENT_ID, redirect_uri: SDL_X_REDIRECT_URI,
  scope: 'tweet.read tweet.write users.read offline.access', state,
  code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
}).toString();
console.log('Open this link while signed into the dedicated SDL account.\n' + authorize);
const input = createInterface({ input: process.stdin, output: process.stdout });
let callback;
try {
  callback = new URL(await input.question('Paste the redirected URL into this terminal: '));
} finally {
  input.close();
}
const code = callback.searchParams.get('code');
if (!code || callback.searchParams.get('state') !== state || callback.origin !== redirect.origin || callback.pathname !== redirect.pathname) {
  throw new Error('The authorization callback did not match this request.');
}
const response = await fetch('https://api.x.com/2/oauth2/token', {
  method: 'POST',
  headers: SDL_X_CLIENT_SECRET ? {
    Authorization: `Basic ${Buffer.from(`${SDL_X_CLIENT_ID}:${SDL_X_CLIENT_SECRET}`).toString('base64')}`,
  } : {},
  body: new URLSearchParams({ grant_type: 'authorization_code', client_id: SDL_X_CLIENT_ID,
    redirect_uri: SDL_X_REDIRECT_URI, code, code_verifier: verifier }),
  signal: AbortSignal.timeout(20_000),
});
if (!response.ok) throw new Error(`X authorization returned HTTP ${response.status}.`);
const token = (await response.json()).refresh_token;
if (!token) throw new Error('X did not grant offline access.');
await mkdir(SDL_X_STATE_DIR, { recursive: true, mode: 0o700 });
await writeFile(join(SDL_X_STATE_DIR, 'refresh-token'), token, { flag: 'wx', mode: 0o600 });
console.log('X authorization saved to the private bot state directory.');
