import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { pool } from '../db/pool';
import { HttpError } from '../utils/http';
import type { UserRow } from '../utils/mappers';

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function readToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (typeof payload === 'string' || typeof payload.sub !== 'string') return null;
    return payload.sub;
  } catch {
    return null;
  }
}

/** Reject requests without a valid token and attach the current user. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = readToken(req);
    if (!token) throw new HttpError(401, 'Authentication required');

    const userId = verifyToken(token);
    if (!userId) throw new HttpError(401, 'Invalid or expired token');

    const result = await pool.query<UserRow>('SELECT id, name, email, created_at FROM users WHERE id = $1', [userId]);
    const user = result.rows[0];
    if (!user) throw new HttpError(401, 'Invalid or expired token');

    req.auth = { id: user.id, name: user.name, email: user.email };
    next();
  } catch (error) {
    next(error);
  }
}

/** Attach the user when a valid token is present, but never reject the request. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = readToken(req);
  if (!token) {
    next();
    return;
  }
  const userId = verifyToken(token);
  if (!userId) {
    next();
    return;
  }
  try {
    const result = await pool.query<{ id: string }>('SELECT id FROM users WHERE id = $1', [userId]);
    if (result.rows[0]) req.auth = { id: result.rows[0].id };
  } catch {
    // Public endpoints still work when the token cannot be checked.
  }
  next();
}
