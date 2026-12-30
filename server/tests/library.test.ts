import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { config } from '../src/config';
import { catalogTracks } from '../src/db/seed';
import { app, auth, closePool, registerUser, resetUserData } from './helpers';

const totalTracks = catalogTracks.length;
const genreNames = [...new Set(catalogTracks.map((track) => track.genre))];
const countGenre = (genre: string) => catalogTracks.filter((track) => track.genre === genre).length;

const binaryParser = (res: NodeJS.ReadableStream & { on: (event: string, listener: (...args: unknown[]) => void) => void }, callback: (error: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk) => chunks.push(Buffer.from(chunk as Uint8Array)));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
  res.on('error', (error) => callback(error as Error, Buffer.alloc(0)));
};

beforeEach(resetUserData);
afterAll(closePool);

describe('Tracks catalogue', () => {
  test('lists the seeded catalogue with generated media URLs', async () => {
    const response = await request(app).get('/api/tracks');
    expect(response.status).toBe(200);
    expect(response.body.total).toBe(totalTracks);
    expect(response.body.tracks).toHaveLength(Math.min(totalTracks, 50));

    const ids = response.body.tracks.map((track: { id: string }) => track.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(response.body.tracks[0].featured).toBe(true);

    for (const track of response.body.tracks) {
      expect(track).toMatchObject({
        id: expect.any(String),
        title: expect.any(String),
        artist: expect.any(String),
        genre: expect.any(String),
        duration: expect.any(Number),
        coverColor: expect.stringMatching(/^#[0-9A-F]{6}$/i),
        coverAccent: expect.stringMatching(/^#[0-9A-F]{6}$/i),
        coverUrl: `/api/tracks/${track.id}/cover.png`,
        streamUrl: `/api/tracks/${track.id}/stream`,
        isFavorite: false,
      });
      expect(track.duration).toBeGreaterThan(20);
    }
  });

  test('searches by title, artist, and genre', async () => {
    const byTitle = await request(app).get('/api/tracks?search=rainy');
    expect(byTitle.status).toBe(200);
    expect(byTitle.body.total).toBe(1);
    expect(byTitle.body.tracks[0].id).toBe('rainy-window');

    const byArtist = await request(app).get('/api/tracks?search=KOFI');
    expect(byArtist.body.total).toBe(2);
    expect(byArtist.body.tracks.every((track: { artist: string }) => track.artist === 'Kofi Lane')).toBe(true);

    const byGenre = await request(app).get('/api/tracks?search=hip-hop');
    expect(byGenre.body.total).toBe(countGenre('Hip-Hop'));
    expect(byGenre.body.tracks.every((track: { genre: string }) => track.genre === 'Hip-Hop')).toBe(true);

    const none = await request(app).get('/api/tracks?search=zzzz-no-match');
    expect(none.status).toBe(200);
    expect(none.body).toEqual({ tracks: [], total: 0 });
  });

  test('filters by genre and paginates', async () => {
    const lofi = await request(app).get('/api/tracks?genre=lo-fi');
    expect(lofi.body.total).toBe(countGenre('Lo-fi'));
    expect(lofi.body.tracks.every((track: { genre: string }) => track.genre === 'Lo-fi')).toBe(true);

    const page = await request(app).get('/api/tracks?limit=3&offset=3');
    expect(page.status).toBe(200);
    expect(page.body.total).toBe(totalTracks);
    expect(page.body.tracks).toHaveLength(3);

    const all = await request(app).get('/api/tracks');
    expect(page.body.tracks.map((track: { id: string }) => track.id)).toEqual(
      all.body.tracks.slice(3, 6).map((track: { id: string }) => track.id),
    );

    for (const query of ['limit=0', 'limit=101', 'limit=abc', 'offset=-1']) {
      expect((await request(app).get(`/api/tracks?${query}`)).status).toBe(400);
    }
  });

  test('returns genres with track counts', async () => {
    const response = await request(app).get('/api/tracks/genres');
    expect(response.status).toBe(200);
    expect(response.body.genres).toHaveLength(genreNames.length);
    expect(response.body.genres).toContainEqual({ name: 'Lo-fi', trackCount: 2 });
    expect(response.body.genres).toContainEqual({ name: 'Synthwave', trackCount: 2 });
  });

  test('returns one track and rejects unknown or invalid ids', async () => {
    const ok = await request(app).get('/api/tracks/neon-skyline');
    expect(ok.status).toBe(200);
    expect(ok.body.track).toMatchObject({ id: 'neon-skyline', title: 'Neon Skyline', artist: 'Mira Vale' });

    expect((await request(app).get('/api/tracks/does-not-exist')).status).toBe(404);
    expect((await request(app).get('/api/tracks/Not%20Valid')).status).toBe(400);
  });
});

describe('Audio streaming and cover art', () => {
  test('streams the full MP3 and serves byte ranges for seeking', async () => {
    const filePath = path.join(config.mediaDir, 'audio', 'neon-skyline.mp3');
    const fileSize = fs.statSync(filePath).size;

    const full = await request(app)
      .get('/api/tracks/neon-skyline/stream')
      .buffer(true)
      .parse(binaryParser as never);
    expect(full.status).toBe(200);
    expect(full.headers['content-type']).toContain('audio/mpeg');
    expect(full.headers['accept-ranges']).toBe('bytes');
    expect(Number(full.headers['content-length'])).toBe(fileSize);
    expect(full.body.length).toBe(fileSize);

    const part = await request(app)
      .get('/api/tracks/neon-skyline/stream')
      .set('Range', 'bytes=0-1023')
      .buffer(true)
      .parse(binaryParser as never);
    expect(part.status).toBe(206);
    expect(part.headers['content-range']).toBe(`bytes 0-1023/${fileSize}`);
    expect(part.headers['content-length']).toBe('1024');
    expect(part.body.length).toBe(1024);
    expect(part.body.equals(full.body.subarray(0, 1024))).toBe(true);

    const openEnded = await request(app)
      .get('/api/tracks/neon-skyline/stream')
      .set('Range', `bytes=${fileSize - 200}-`)
      .buffer(true)
      .parse(binaryParser as never);
    expect(openEnded.status).toBe(206);
    expect(openEnded.headers['content-range']).toBe(`bytes ${fileSize - 200}-${fileSize - 1}/${fileSize}`);
    expect(openEnded.body.length).toBe(200);

    const suffix = await request(app)
      .get('/api/tracks/neon-skyline/stream')
      .set('Range', 'bytes=-500')
      .buffer(true)
      .parse(binaryParser as never);
    expect(suffix.status).toBe(206);
    expect(suffix.headers['content-range']).toBe(`bytes ${fileSize - 500}-${fileSize - 1}/${fileSize}`);
    expect(suffix.body.length).toBe(500);
    expect(suffix.body.equals(full.body.subarray(fileSize - 500))).toBe(true);

    const head = await request(app).head('/api/tracks/neon-skyline/stream');
    expect(head.status).toBe(200);
    expect(Number(head.headers['content-length'])).toBe(fileSize);

    for (const badRange of [`bytes=${fileSize + 10}-`, 'bytes=abc', 'bytes=-0', 'bytes=10-5']) {
      const bad = await request(app).get('/api/tracks/neon-skyline/stream').set('Range', badRange);
      expect(bad.status).toBe(416);
      expect(bad.headers['content-range']).toBe(`bytes */${fileSize}`);
    }

    expect((await request(app).get('/api/tracks/missing-track/stream')).status).toBe(404);
  });

  test('serves generated PNG cover art', async () => {
    const response = await request(app)
      .get('/api/tracks/rainy-window/cover.png')
      .buffer(true)
      .parse(binaryParser as never);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('image/png');
    expect(response.headers['cache-control']).toContain('max-age');
    expect(response.body.length).toBeGreaterThan(10_000);
    expect(response.body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);

    expect((await request(app).get('/api/tracks/missing-track/cover.png')).status).toBe(404);
  });

  test('streams a real song preview and serves its JPEG artwork', async () => {
    const id = 'blinding-lights';
    if (!catalogTracks.some((track) => track.id === id)) return;
    const filePath = path.join(config.mediaDir, 'audio', `${id}.mp3`);
    const fileSize = fs.statSync(filePath).size;

    const part = await request(app)
      .get(`/api/tracks/${id}/stream`)
      .set('Range', 'bytes=0-2047')
      .buffer(true)
      .parse(binaryParser as never);
    expect(part.status).toBe(206);
    expect(part.headers['content-type']).toContain('audio/mpeg');
    expect(part.headers['content-range']).toBe(`bytes 0-2047/${fileSize}`);
    expect(part.body.length).toBe(2048);

    const cover = await request(app)
      .get(`/api/tracks/${id}/cover.png`)
      .buffer(true)
      .parse(binaryParser as never);
    expect(cover.status).toBe(200);
    expect(cover.headers['content-type']).toContain('image/jpeg');
    expect(cover.body.length).toBeGreaterThan(2_000);
  });
});

describe('Favorites', () => {
  test('requires authentication', async () => {
    expect((await request(app).get('/api/favorites')).status).toBe(401);
    expect((await request(app).post('/api/favorites').send({ trackId: 'neon-skyline' })).status).toBe(401);
    expect((await request(app).delete('/api/favorites/neon-skyline')).status).toBe(401);
  });

  test('adds, lists, marks, and removes favorite tracks per user', async () => {
    const { token } = await registerUser('Fan', 'fan@example.com');
    const other = await registerUser('Other Fan', 'other-fan@example.com');

    const added = await request(app).post('/api/favorites').set(auth(token)).send({ trackId: 'neon-skyline' });
    expect(added.status).toBe(201);
    expect(added.body.track).toMatchObject({ id: 'neon-skyline', isFavorite: true });

    const again = await request(app).post('/api/favorites').set(auth(token)).send({ trackId: 'neon-skyline' });
    expect(again.status).toBe(200);

    await request(app).post('/api/favorites').set(auth(token)).send({ trackId: 'rainy-window' });

    const list = await request(app).get('/api/favorites').set(auth(token));
    expect(list.status).toBe(200);
    expect(list.body.tracks).toHaveLength(2);
    expect(list.body.tracks.every((track: { isFavorite: boolean }) => track.isFavorite)).toBe(true);
    expect(list.body.tracks.map((track: { id: string }) => track.id).sort()).toEqual(['neon-skyline', 'rainy-window']);

    const detail = await request(app).get('/api/tracks/neon-skyline').set(auth(token));
    expect(detail.body.track.isFavorite).toBe(true);
    expect((await request(app).get('/api/tracks/neon-skyline')).body.track.isFavorite).toBe(false);

    const search = await request(app).get('/api/tracks?search=neon').set(auth(token));
    expect(search.body.tracks[0].isFavorite).toBe(true);

    const otherList = await request(app).get('/api/favorites').set(auth(other.token));
    expect(otherList.body.tracks).toHaveLength(0);

    const missing = await request(app).post('/api/favorites').set(auth(token)).send({ trackId: 'missing-track' });
    expect(missing.status).toBe(404);
    expect((await request(app).post('/api/favorites').set(auth(token)).send({})).status).toBe(400);

    expect((await request(app).delete('/api/favorites/neon-skyline').set(auth(token))).status).toBe(204);
    expect((await request(app).delete('/api/favorites/neon-skyline').set(auth(token))).status).toBe(204);

    const afterRemove = await request(app).get('/api/favorites').set(auth(token));
    expect(afterRemove.body.tracks.map((track: { id: string }) => track.id)).toEqual(['rainy-window']);
  });
});

describe('Listening history', () => {
  test('requires authentication and a valid track', async () => {
    const { token } = await registerUser();
    expect((await request(app).get('/api/history')).status).toBe(401);
    expect((await request(app).post('/api/history').send({ trackId: 'neon-skyline' })).status).toBe(401);
    expect((await request(app).post('/api/history').set(auth(token)).send({ trackId: 'missing-track' })).status).toBe(404);
    expect((await request(app).post('/api/history').set(auth(token)).send({})).status).toBe(400);
    expect((await request(app).post('/api/history').set(auth(token)).send({ trackId: 'Bad Id!' })).status).toBe(400);
  });

  test('records plays and lists recent unique tracks with play counts', async () => {
    const { token } = await registerUser('Listener', 'listener@example.com');
    const other = await registerUser('Other Listener', 'other-listener@example.com');

    const first = await request(app).post('/api/history').set(auth(token)).send({ trackId: 'neon-skyline' });
    expect(first.status).toBe(201);
    expect(new Date(first.body.playedAt).toString()).not.toBe('Invalid Date');

    await new Promise((resolve) => setTimeout(resolve, 15));
    await request(app).post('/api/history').set(auth(token)).send({ trackId: 'rainy-window' });
    await new Promise((resolve) => setTimeout(resolve, 15));
    await request(app).post('/api/history').set(auth(token)).send({ trackId: 'neon-skyline' });

    const history = await request(app).get('/api/history').set(auth(token));
    expect(history.status).toBe(200);
    expect(history.body.entries).toHaveLength(2);
    expect(history.body.entries[0]).toMatchObject({
      track: { id: 'neon-skyline', isFavorite: false },
      playCount: 2,
    });
    expect(history.body.entries[1]).toMatchObject({ track: { id: 'rainy-window' }, playCount: 1 });
    expect(typeof history.body.entries[0].playedAt).toBe('string');

    const limited = await request(app).get('/api/history?limit=1').set(auth(token));
    expect(limited.status).toBe(200);
    expect(limited.body.entries).toHaveLength(1);
    expect(limited.body.entries[0].track.id).toBe('neon-skyline');

    expect((await request(app).get('/api/history?limit=0').set(auth(token))).status).toBe(400);
    expect((await request(app).get('/api/history?limit=51').set(auth(token))).status).toBe(400);

    expect((await request(app).get('/api/history').set(auth(other.token))).body.entries).toHaveLength(0);
  });
});

describe('Recommendations', () => {
  test('requires authentication and validates the limit', async () => {
    expect((await request(app).get('/api/recommendations')).status).toBe(401);
    const { token } = await registerUser();
    expect((await request(app).get('/api/recommendations?limit=0').set(auth(token))).status).toBe(400);
    expect((await request(app).get('/api/recommendations?limit=51').set(auth(token))).status).toBe(400);
  });

  test('gives new users a mix of featured tracks first', async () => {
    const { token } = await registerUser();
    const response = await request(app).get('/api/recommendations?limit=6').set(auth(token));
    expect(response.status).toBe(200);
    expect(response.body.recommendations).toHaveLength(6);
    expect(response.body.recommendations.every((item: { track: { featured: boolean } }) => item.track.featured)).toBe(true);
    expect(response.body.recommendations.every((item: { reason: string }) => item.reason === 'New for you')).toBe(true);
    const ids = response.body.recommendations.map((item: { track: { id: string } }) => item.track.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('suggests unheard tracks from the most played genre first', async () => {
    const { token } = await registerUser();
    await request(app).post('/api/history').set(auth(token)).send({ trackId: 'neon-skyline' });

    const response = await request(app).get('/api/recommendations?limit=5').set(auth(token));
    expect(response.status).toBe(200);
    expect(response.body.recommendations).toHaveLength(5);
    expect(response.body.recommendations[0].track.id).toBe('midnight-drive');
    expect(response.body.recommendations[0].reason).toBe('Because you listen to Synthwave');

    const ids = response.body.recommendations.map((item: { track: { id: string } }) => item.track.id);
    expect(ids).not.toContain('neon-skyline');
    expect(new Set(ids).size).toBe(ids.length);

    // Another listener's plays do not change this user's suggestions.
    const other = await registerUser('Other', 'rec-other@example.com');
    const otherResponse = await request(app).get('/api/recommendations?limit=3').set(auth(other.token));
    expect(otherResponse.body.recommendations.every((item: { track: { featured: boolean } }) => item.track.featured)).toBe(true);
  });

  test('uses saved genres when there is no history and keeps heard tracks last', async () => {
    const { token } = await registerUser('Saver', 'saver@example.com');
    await request(app).post('/api/favorites').set(auth(token)).send({ trackId: 'paper-planes' });

    const fromFavorites = await request(app).get('/api/recommendations?limit=4').set(auth(token));
    expect(fromFavorites.status).toBe(200);
    expect(fromFavorites.body.recommendations[0].track.genre).toBe('Indie');
    expect(fromFavorites.body.recommendations[0].track.id).not.toBe('paper-planes');
    expect(fromFavorites.body.recommendations[0].reason).toBe('Because you saved Indie tracks');

    // A different user who played both Synthwave tracks gets new songs first.
    const heardBoth = await registerUser('Synth Fan', 'synth@example.com');
    await request(app).post('/api/history').set(auth(heardBoth.token)).send({ trackId: 'neon-skyline' });
    await request(app).post('/api/history').set(auth(heardBoth.token)).send({ trackId: 'midnight-drive' });

    const all = await request(app).get('/api/recommendations?limit=50').set(auth(heardBoth.token));
    expect(all.status).toBe(200);
    expect(all.body.recommendations).toHaveLength(totalTracks);
    expect(all.body.recommendations.slice(0, -2).every((item: { track: { id: string } }) => !['neon-skyline', 'midnight-drive'].includes(item.track.id))).toBe(true);
    const lastTwo = all.body.recommendations.slice(-2);
    expect(lastTwo.every((item: { reason: string }) => item.reason === 'Play it again')).toBe(true);
    expect(lastTwo.map((item: { track: { id: string } }) => item.track.id).sort()).toEqual(['midnight-drive', 'neon-skyline']);
  });
});
