import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { AuthResponse, UserResponse } from '../../../shared/types';
import { config } from '../config';
import { pool } from '../db/pool';
import { requireAuth, signToken } from '../middleware/auth';
import { HttpError, parse, pgErrorCode } from '../utils/http';
import { mapUser, type UserRow } from '../utils/mappers';

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name must be at most 60 characters'),
  email: z
    .string()
    .trim()
    .max(254, 'Email is too long')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
});

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').max(254),
  password: z.string().min(1, 'Password is required').max(72),
});

// Used to keep failed-login timing similar when the email does not exist.
const dummyHash = bcrypt.hashSync('timing-equalisation-placeholder', config.bcryptRounds);

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const body = parse(registerSchema, req.body);
  const email = body.email.toLowerCase();

  const existing = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
  if ((existing.rowCount ?? 0) > 0) {
    throw new HttpError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(body.password, config.bcryptRounds);
  try {
    const result = await pool.query<UserRow>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [body.name, email, passwordHash],
    );
    const user = mapUser(result.rows[0]);
    res.status(201).json({ token: signToken(user.id), user } satisfies AuthResponse);
  } catch (error) {
    if (pgErrorCode(error) === '23505') {
      throw new HttpError(409, 'An account with this email already exists');
    }
    throw error;
  }
});

authRouter.post('/login', async (req, res) => {
  const body = parse(loginSchema, req.body);
  const result = await pool.query<UserRow & { password_hash: string }>(
    'SELECT id, name, email, created_at, password_hash FROM users WHERE email = $1',
    [body.email.toLowerCase()],
  );
  const row = result.rows[0];
  const passwordOk = await bcrypt.compare(body.password, row ? row.password_hash : dummyHash);
  if (!row || !passwordOk) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const user = mapUser(row);
  res.json({ token: signToken(user.id), user } satisfies AuthResponse);
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const result = await pool.query<UserRow>('SELECT id, name, email, created_at FROM users WHERE id = $1', [
    req.auth!.id,
  ]);
  const row = result.rows[0];
  if (!row) throw new HttpError(401, 'Invalid or expired token');
  res.json({ user: mapUser(row) } satisfies UserResponse);
});

authRouter.post('/logout', requireAuth, (_req, res) => {
  // Tokens are stateless. The client deletes its copy on logout.
  res.json({ message: 'Logged out successfully' });
});
