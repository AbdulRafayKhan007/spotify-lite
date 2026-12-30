import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

/** Walk up from this file until the server package root is found. */
function findServerRoot(start: string): string {
  let dir = start;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path.join(dir, 'package.json');
    if (fs.existsSync(candidate)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(candidate, 'utf8')) as { name?: string };
        if (pkg.name === 'spotify-lite-server' || pkg.name === 'server') return dir;
      } catch {
        // Keep walking if this package.json cannot be read.
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export const serverRoot = findServerRoot(__dirname);

// Values already present in process.env (for example from the test runner) win.
dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });

function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to at least 16 characters in production.');
  }
  return 'dev-only-jwt-secret-change-me';
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:55432/spotify_lite',
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigins: (process.env.CORS_ORIGINS ?? '*')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  serverRoot,
  mediaDir: process.env.MEDIA_DIR ? path.resolve(process.env.MEDIA_DIR) : path.join(serverRoot, 'media'),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 10),
} as const;
