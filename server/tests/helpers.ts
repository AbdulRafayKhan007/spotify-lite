import request from 'supertest';
import { createApp } from '../src/app';
import { pool } from '../src/db/pool';

export const app = createApp();
export const TEST_PASSWORD = 'Password123!';

/** Remove all user-owned data between tests. The seeded catalogue stays. */
export async function resetUserData(): Promise<void> {
  await pool.query('TRUNCATE TABLE history, favorites, playlist_tracks, playlists, users RESTART IDENTITY CASCADE');
}

let userCounter = 0;

export async function registerUser(
  name = 'Test User',
  email?: string,
  password = TEST_PASSWORD,
): Promise<{ token: string; user: { id: string; name: string; email: string }; email: string; password: string }> {
  userCounter += 1;
  const finalEmail = email ?? `user${userCounter}-${Date.now()}@example.com`;
  const response = await request(app).post('/api/auth/register').send({ name, email: finalEmail, password });
  if (response.status !== 201) {
    throw new Error(`registerUser failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return { token: response.body.token as string, user: response.body.user, email: finalEmail, password };
}

export function auth(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export async function closePool(): Promise<void> {
  await pool.end();
}
