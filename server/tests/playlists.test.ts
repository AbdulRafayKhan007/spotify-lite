import request from 'supertest';
import { app, auth, closePool, registerUser, resetUserData } from './helpers';

beforeEach(resetUserData);
afterAll(closePool);

async function createPlaylist(token: string, body: Record<string, unknown> = { name: 'Road Trip' }) {
  return request(app).post('/api/playlists').set(auth(token)).send(body);
}

describe('Playlists', () => {
  test('requires authentication for every playlist route', async () => {
    expect((await request(app).get('/api/playlists')).status).toBe(401);
    expect((await request(app).post('/api/playlists').send({ name: 'Public' })).status).toBe(401);
    expect((await request(app).get('/api/playlists/00000000-0000-4000-8000-000000000000')).status).toBe(401);
    expect((await request(app).patch('/api/playlists/00000000-0000-4000-8000-000000000000').send({ name: 'X' })).status).toBe(401);
    expect((await request(app).delete('/api/playlists/00000000-0000-4000-8000-000000000000')).status).toBe(401);
  });

  test('creates, lists, renames, and deletes an empty playlist', async () => {
    const { token } = await registerUser();

    const created = await createPlaylist(token, { name: '  Late Night  ', description: 'Chill songs' });
    expect(created.status).toBe(201);
    expect(created.body.playlist).toMatchObject({
      name: 'Late Night',
      description: 'Chill songs',
      trackCount: 0,
      coverUrl: null,
      tracks: [],
    });
    const id = created.body.playlist.id as string;

    const list = await request(app).get('/api/playlists').set(auth(token));
    expect(list.status).toBe(200);
    expect(list.body.playlists).toHaveLength(1);
    expect(list.body.playlists[0].id).toBe(id);

    const renamed = await request(app).patch(`/api/playlists/${id}`).set(auth(token)).send({ name: 'Even Later' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.playlist.name).toBe('Even Later');
    expect(renamed.body.playlist.description).toBe('Chill songs');

    const deleted = await request(app).delete(`/api/playlists/${id}`).set(auth(token));
    expect(deleted.status).toBe(204);
    expect((await request(app).get(`/api/playlists/${id}`).set(auth(token))).status).toBe(404);
    expect((await request(app).get('/api/playlists').set(auth(token))).body.playlists).toHaveLength(0);
  });

  test('adds tracks in order, blocks duplicates, and removes tracks', async () => {
    const { token } = await registerUser();
    const created = await createPlaylist(token);
    const id = created.body.playlist.id as string;

    const first = await request(app).post(`/api/playlists/${id}/tracks`).set(auth(token)).send({ trackId: 'rainy-window' });
    expect(first.status).toBe(201);
    expect(first.body.playlist.trackCount).toBe(1);
    expect(first.body.playlist.tracks.map((track: { id: string }) => track.id)).toEqual(['rainy-window']);
    expect(first.body.playlist.coverUrl).toBe('/api/tracks/rainy-window/cover.png');
    expect(first.body.playlist.coverColor).toMatch(/^#[0-9A-F]{6}$/i);

    const second = await request(app)
      .post(`/api/playlists/${id}/tracks`)
      .set(auth(token))
      .send({ trackId: 'neon-skyline' });
    expect(second.status).toBe(201);
    expect(second.body.playlist.trackCount).toBe(2);
    expect(second.body.playlist.tracks.map((track: { id: string }) => track.id)).toEqual([
      'rainy-window',
      'neon-skyline',
    ]);

    const duplicate = await request(app)
      .post(`/api/playlists/${id}/tracks`)
      .set(auth(token))
      .send({ trackId: 'rainy-window' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toMatch(/already in this playlist/i);

    const detail = await request(app).get(`/api/playlists/${id}`).set(auth(token));
    expect(detail.status).toBe(200);
    expect(detail.body.playlist.trackCount).toBe(2);
    expect(detail.body.playlist.tracks).toHaveLength(2);
    expect(detail.body.playlist.tracks[0]).toMatchObject({
      id: 'rainy-window',
      title: 'Rainy Window',
      artist: 'Kofi Lane',
      streamUrl: '/api/tracks/rainy-window/stream',
    });

    const removed = await request(app).delete(`/api/playlists/${id}/tracks/rainy-window`).set(auth(token));
    expect(removed.status).toBe(204);

    const afterRemove = await request(app).get(`/api/playlists/${id}`).set(auth(token));
    expect(afterRemove.body.playlist.trackCount).toBe(1);
    expect(afterRemove.body.playlist.tracks.map((track: { id: string }) => track.id)).toEqual(['neon-skyline']);

    const removeAgain = await request(app).delete(`/api/playlists/${id}/tracks/rainy-window`).set(auth(token));
    expect(removeAgain.status).toBe(404);
  });

  test("keeps a user's playlists private from other users", async () => {
    const owner = await registerUser('Owner', 'owner@example.com');
    const other = await registerUser('Other', 'other@example.com');

    const created = await createPlaylist(owner.token, { name: 'Private Mix' });
    const id = created.body.playlist.id as string;
    await request(app).post(`/api/playlists/${id}/tracks`).set(auth(owner.token)).send({ trackId: 'neon-skyline' });

    expect((await request(app).get('/api/playlists').set(auth(other.token))).body.playlists).toHaveLength(0);
    expect((await request(app).get(`/api/playlists/${id}`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).patch(`/api/playlists/${id}`).set(auth(other.token)).send({ name: 'Stolen' })).status).toBe(404);
    expect((await request(app).delete(`/api/playlists/${id}`).set(auth(other.token))).status).toBe(404);
    expect(
      (await request(app).post(`/api/playlists/${id}/tracks`).set(auth(other.token)).send({ trackId: 'afterglow' })).status,
    ).toBe(404);
    expect((await request(app).delete(`/api/playlists/${id}/tracks/neon-skyline`).set(auth(other.token))).status).toBe(404);

    const stillThere = await request(app).get(`/api/playlists/${id}`).set(auth(owner.token));
    expect(stillThere.status).toBe(200);
    expect(stillThere.body.playlist.name).toBe('Private Mix');
    expect(stillThere.body.playlist.trackCount).toBe(1);
  });

  test('validates playlist input, ids, and track references', async () => {
    const { token } = await registerUser();
    const created = await createPlaylist(token);
    const id = created.body.playlist.id as string;

    expect((await createPlaylist(token, { name: '   ' })).status).toBe(400);
    expect((await createPlaylist(token, { name: 'x'.repeat(81) })).status).toBe(400);
    expect((await createPlaylist(token, { name: 'Ok', description: 'd'.repeat(301) })).status).toBe(400);

    expect((await request(app).get('/api/playlists/not-a-uuid').set(auth(token))).status).toBe(400);
    expect((await request(app).get('/api/playlists/00000000-0000-4000-8000-000000000000').set(auth(token))).status).toBe(404);

    const emptyRename = await request(app).patch(`/api/playlists/${id}`).set(auth(token)).send({ name: '' });
    expect(emptyRename.status).toBe(400);

    const badTrack = await request(app).post(`/api/playlists/${id}/tracks`).set(auth(token)).send({ trackId: 'missing-track' });
    expect(badTrack.status).toBe(404);
    expect(badTrack.body.error).toBe('Track not found');

    const invalidTrack = await request(app).post(`/api/playlists/${id}/tracks`).set(auth(token)).send({ trackId: 'Bad Id!' });
    expect(invalidTrack.status).toBe(400);

    const missingTrack = await request(app).post(`/api/playlists/${id}/tracks`).set(auth(token)).send({});
    expect(missingTrack.status).toBe(400);
    expect(missingTrack.body.details[0].path).toBe('trackId');
  });
});
