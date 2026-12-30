import request from 'supertest';
import { pool } from '../src/db/pool';
import { app, auth, closePool, registerUser, resetUserData, TEST_PASSWORD } from './helpers';

beforeEach(resetUserData);
afterAll(closePool);

describe('Authentication', () => {
  test('registers a user, returns a token, and stores only a bcrypt hash', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Ada Lovelace',
      email: 'Ada@Example.com',
      password: TEST_PASSWORD,
    });

    expect(response.status).toBe(201);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.token.split('.')).toHaveLength(3);
    expect(response.body.user).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com' });
    expect(response.body.user.id).toEqual(expect.any(String));
    expect(response.body.user.createdAt).toEqual(expect.any(String));
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('password_hash');

    const stored = await pool.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE email = $1', [
      'ada@example.com',
    ]);
    expect(stored.rows[0].password_hash).not.toBe(TEST_PASSWORD);
    expect(stored.rows[0].password_hash).toMatch(/^\$2[aby]\$/);
  });

  test('rejects a duplicate email, including a different letter case', async () => {
    await registerUser('First User', 'dupe@example.com');
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Second User', email: 'DUPE@example.com', password: TEST_PASSWORD });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/already exists/i);
  });

  test.each([
    ['missing name', { email: 'a@example.com', password: TEST_PASSWORD }],
    ['short name', { name: 'A', email: 'a@example.com', password: TEST_PASSWORD }],
    ['invalid email', { name: 'Valid Name', email: 'not-an-email', password: TEST_PASSWORD }],
    ['short password', { name: 'Valid Name', email: 'a@example.com', password: 'short' }],
    ['empty body', {}],
  ])('rejects invalid registration input: %s', async (_label: string, payload: Record<string, unknown>) => {
    const response = await request(app).post('/api/auth/register').send(payload);
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
    expect(Array.isArray(response.body.details)).toBe(true);
    expect(response.body.details.length).toBeGreaterThan(0);
  });

  test('logs in with correct credentials and rejects wrong ones', async () => {
    const registered = await registerUser('Grace Hopper', 'grace@example.com');

    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: 'GRACE@example.com', password: TEST_PASSWORD });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.token).toBe('string');
    expect(ok.body.user).toMatchObject({ id: registered.user.id, name: 'Grace Hopper', email: 'grace@example.com' });

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'grace@example.com', password: 'WrongPassword1' });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error).toBe('Invalid email or password');

    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: TEST_PASSWORD });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error).toBe('Invalid email or password');

    const missingPassword = await request(app).post('/api/auth/login').send({ email: 'grace@example.com' });
    expect(missingPassword.status).toBe(400);
  });

  test('protects /me and /logout with a valid token', async () => {
    const registered = await registerUser();

    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth('not-a-real-token'))).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set({ Authorization: 'Basic abc' })).status).toBe(401);

    const me = await request(app).get('/api/auth/me').set(auth(registered.token));
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ id: registered.user.id, email: registered.user.email });

    expect((await request(app).post('/api/auth/logout')).status).toBe(401);
    const logout = await request(app).post('/api/auth/logout').set(auth(registered.token));
    expect(logout.status).toBe(200);
    expect(logout.body.message).toMatch(/logged out/i);
  });

  test('rejects malformed JSON with a clear error', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": "Broken"');
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid JSON body');
  });
});
