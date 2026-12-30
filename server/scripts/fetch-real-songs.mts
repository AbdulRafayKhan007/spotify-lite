/**
 * Fetches real songs from the public iTunes Search API.
 * It downloads the official 30-second preview and the artwork into server/media,
 * then writes server/src/data/real-songs.json for the seed script.
 *
 * Run from the server folder: npx tsx scripts/fetch-real-songs.mts
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type CuratedSong = {
  title: string;
  artist: string;
  genre: string;
  featured?: boolean;
};

type ITunesSong = {
  trackId: number;
  trackName: string;
  artistName: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
};

type RealSong = {
  id: string;
  title: string;
  artist: string;
  genre: string;
  duration: number;
  featured: boolean;
  coverColor: string;
  coverAccent: string;
  audioFile: string;
  coverFile: string;
  source: string;
  sourceUrl: string;
  previewSeconds: number;
};

const CURATED: CuratedSong[] = [
  { title: 'Blinding Lights', artist: 'The Weeknd', genre: 'Pop', featured: true },
  { title: 'As It Was', artist: 'Harry Styles', genre: 'Pop', featured: true },
  { title: 'Levitating', artist: 'Dua Lipa', genre: 'Pop', featured: false },
  { title: 'Shake It Off', artist: 'Taylor Swift', genre: 'Pop', featured: false },
  { title: 'Lose Yourself', artist: 'Eminem', genre: 'Hip-Hop', featured: true },
  { title: 'In Da Club', artist: '50 Cent', genre: 'Hip-Hop', featured: false },
  { title: 'Hotline Bling', artist: 'Drake', genre: 'Hip-Hop', featured: false },
  { title: 'Sicko Mode', artist: 'Travis Scott', genre: 'Hip-Hop', featured: false },
  { title: 'Bohemian Rhapsody', artist: 'Queen', genre: 'Rock', featured: true },
  { title: 'Smells Like Teen Spirit', artist: 'Nirvana', genre: 'Rock', featured: false },
  { title: 'Mr. Brightside', artist: 'The Killers', genre: 'Rock', featured: false },
  { title: 'Highway to Hell', artist: 'AC/DC', genre: 'Rock', featured: false },
  { title: 'No Scrubs', artist: 'TLC', genre: 'R&B', featured: false },
  { title: 'U Got It Bad', artist: 'Usher', genre: 'R&B', featured: false },
  { title: 'Adorn', artist: 'Miguel', genre: 'R&B', featured: false },
  { title: 'Say My Name', artist: "Destiny's Child", genre: 'R&B', featured: false },
  { title: 'Get Lucky', artist: 'Daft Punk', genre: 'Electronic', featured: true },
  { title: 'Wake Me Up', artist: 'Avicii', genre: 'Electronic', featured: true },
  { title: 'Titanium', artist: 'David Guetta', genre: 'Electronic', featured: false },
  { title: 'Strobe', artist: 'deadmau5', genre: 'Electronic', featured: false },
  { title: 'Sweater Weather', artist: 'The Neighbourhood', genre: 'Indie', featured: false },
  { title: 'Take Me Out', artist: 'Franz Ferdinand', genre: 'Indie', featured: false },
  { title: 'Electric Feel', artist: 'MGMT', genre: 'Indie', featured: false },
  { title: 'Dog Days Are Over', artist: 'Florence + The Machine', genre: 'Indie', featured: false },
];

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataFile = path.join(serverRoot, 'src', 'data', 'real-songs.json');
const audioDir = path.join(serverRoot, 'media', 'audio');
const coverDir = path.join(serverRoot, 'media', 'covers');

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const hp = (((hue % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = lightness - c / 2;
  const hex = (value: number) =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${hex(r1)}${hex(g1)}${hex(b1)}`.toUpperCase();
}

function colorsFor(title: string): { coverColor: string; coverAccent: string } {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return {
    coverColor: hslToHex(hash, 0.78, 0.56),
    coverAccent: hslToHex(hash + 48, 0.62, 0.2),
  };
}

async function searchItunes(song: CuratedSong): Promise<ITunesSong | null> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(`${song.artist} ${song.title}`)}&entity=song&limit=12&country=US`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`iTunes search failed with ${response.status}`);
  const payload = (await response.json()) as { results?: ITunesSong[] };
  const results = (payload.results ?? []).filter((item) => Boolean(item.previewUrl) && Boolean(item.artworkUrl100));
  if (results.length === 0) return null;

  const title = normalize(song.title);
  const artist = normalize(song.artist);
  const artistFirst = artist.split(' ')[0] ?? artist;
  const unwanted = /\b(remix|live|karaoke|cover|instrumental|acoustic|sped up|slowed|tribute)\b/i;
  const scored = results
    .map((item) => {
      const itemTitle = normalize(item.trackName);
      const itemArtist = normalize(item.artistName);
      let score = 0;
      if (itemTitle === title) score += 4;
      else if (itemTitle.startsWith(title)) score += 2;
      else if (itemTitle.includes(title)) score += 1;
      if (unwanted.test(item.trackName)) score -= 3;
      if (itemArtist.includes(artist)) score += 2;
      else if (itemArtist.includes(artistFirst)) score += 1;
      return { item, score };
    })
    .filter((entry) => normalize(entry.item.artistName).includes(artistFirst));

  if (scored.length === 0) return null;
  const top = Math.max(...scored.map((entry) => entry.score));
  return scored.find((entry) => entry.score === top)?.item ?? null;
}

async function download(url: string, destination: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed with ${response.status}: ${url}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.promises.writeFile(destination, buffer);
}

function probeSeconds(filePath: string): number {
  const output = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' },
  );
  return Number.parseFloat(output.trim());
}

async function main(): Promise<void> {
  await fs.promises.mkdir(audioDir, { recursive: true });
  await fs.promises.mkdir(coverDir, { recursive: true });

  const existingIds = new Set<string>();
  const originalCatalog = JSON.parse(
    await fs.promises.readFile(path.join(serverRoot, 'src', 'data', 'catalog.json'), 'utf8'),
  ) as { id: string }[];
  for (const track of originalCatalog) existingIds.add(track.id);

  const songs: RealSong[] = [];
  for (const song of CURATED) {
    try {
      const match = await searchItunes(song);
      if (!match || !match.previewUrl || !match.artworkUrl100) {
        console.warn(`Skipped "${song.title}" by ${song.artist}: no preview found`);
        continue;
      }

      let id = slugify(song.title);
      if (existingIds.has(id)) {
        let suffix = 2;
        while (existingIds.has(`${id}-${suffix}`)) suffix += 1;
        id = `${id}-${suffix}`;
      }
      existingIds.add(id);

      const previewUrl = match.previewUrl.replace(/^http:/, 'https:');
      const audioFile = `${id}.mp3`;
      const coverFile = `${id}.jpg`;
      const rawPreview = path.join(audioDir, `${id}.download`);
      const rawCover = path.join(coverDir, `${id}.download.jpg`);

      await download(previewUrl, rawPreview);
      const artworkUrl = match.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.').replace(/^http:/, 'https:');
      await download(artworkUrl, rawCover);

      // Normalise to a small MP3 (about 500 KB per 30 seconds) and 400x400 artwork.
      const targetAudio = path.join(audioDir, audioFile);
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', rawPreview, '-b:a', '128k', '-ar', '44100', targetAudio]);
      await fs.promises.rm(rawPreview, { force: true });
      const targetCover = path.join(coverDir, coverFile);
      execFileSync('ffmpeg', [
        '-loglevel', 'error', '-y', '-i', rawCover,
        '-vf', 'scale=400:400:force_original_aspect_ratio=increase,crop=400:400',
        targetCover,
      ]);
      await fs.promises.rm(rawCover, { force: true });

      const seconds = probeSeconds(targetAudio);
      const duration = Math.max(5, Math.round(seconds));
      const colors = colorsFor(song.title);

      songs.push({
        id,
        title: song.title,
        artist: song.artist,
        genre: song.genre,
        duration,
        featured: Boolean(song.featured),
        coverColor: colors.coverColor,
        coverAccent: colors.coverAccent,
        audioFile,
        coverFile,
        source: `iTunes preview (${match.artistName} - ${match.trackName})`,
        sourceUrl: `https://music.apple.com/us/song/${match.trackId}`,
        previewSeconds: Math.round(seconds),
      });
      console.log(`Saved ${id} (${duration}s) from ${match.artistName} - ${match.trackName}`);
    } catch (error) {
      console.warn(`Failed "${song.title}" by ${song.artist}:`, error instanceof Error ? error.message : error);
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }

  await fs.promises.writeFile(dataFile, `${JSON.stringify(songs, null, 2)}\n`);
  console.log(`Wrote ${songs.length} real songs to ${dataFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
