#!/usr/bin/env python3
"""Generate original sample music (MP3) and abstract cover art (PNG).

Every sound and image in server/media is produced by this script, so the
catalogue has no licensing dependencies. It reads src/data/catalog.json,
renders each track, measures the encoded duration with ffprobe, and writes the
measured duration back to the catalogue.

Usage:
    python scripts/generate_media.py [track-id ...]

Requires: numpy, ffmpeg and ffprobe. Generated files are already committed, so
this only needs to run again when the catalogue changes.
"""

from __future__ import annotations

import json
import math
import shutil
import struct
import subprocess
import sys
import wave
import zlib
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "src" / "data" / "catalog.json"
AUDIO_DIR = ROOT / "media" / "audio"
COVER_DIR = ROOT / "media" / "covers"

SCALES = {
    "minor": [0, 2, 3, 5, 7, 8, 10],
    "major": [0, 2, 4, 5, 7, 9, 11],
    "dorian": [0, 2, 3, 5, 7, 9, 10],
}

BASE_STYLE = {
    "progression": [0, 5, 3, 4],
    "pad_gain": 0.26,
    "kick": "x...x...x...x...",
    "kick_gain": 0.5,
    "snare": "....x.......x...",
    "snare_gain": 0.2,
    "hat": "x.x.x.x.x.x.x.x.",
    "hat_gain": 0.4,
    "open_hat": "................",
    "open_gain": 0.0,
    "bass_pattern": "x.x.x.x.",
    "bass_gain": 0.3,
    "bass_note_len": 0.42,
    "bass_decay": 6.0,
    "arp_div": 8,
    "arp_seq": [0, 1, 2, 3, 2, 1, 2, 1],
    "arp_wave": "soft",
    "arp_decay": 7.0,
    "arp_gain": 0.06,
    "echo": 0.18,
    "lead_div": 8,
    "lead_motif": [(0, 4, 2), (3, 5, 2), (6, 2, 2)],
    "lead_wave": "soft",
    "lead_decay": 5.0,
    "lead_gain": 0.08,
    "lowpass": 0,
    "vinyl": False,
}

STYLES = {
    "synthwave": {
        **BASE_STYLE,
        "progression": [0, 5, 3, 4],
        "pad_gain": 0.3,
        "kick_gain": 0.54,
        "snare_gain": 0.22,
        "hat_gain": 0.5,
        "open_hat": "..x...x...x...x...",
        "open_gain": 0.45,
        "bass_gain": 0.34,
        "arp_div": 16,
        "arp_seq": [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 4, 3, 2, 1, 2],
        "arp_wave": "saw",
        "arp_decay": 11.0,
        "arp_gain": 0.05,
        "echo": 0.24,
        "lead_motif": [(0, 4, 2), (3, 6, 1), (4, 5, 2), (7, 2, 1)],
        "lead_gain": 0.1,
        "lead_decay": 4.5,
        "lowpass": 0,
    },
    "electronic": {
        **BASE_STYLE,
        "progression": [0, 4, 5, 3],
        "pad_gain": 0.25,
        "kick_gain": 0.56,
        "snare_gain": 0.24,
        "hat_gain": 0.42,
        "open_hat": "..x...x...x...x...",
        "open_gain": 0.5,
        "bass_gain": 0.36,
        "bass_pattern": "x.xxx.x.",
        "arp_div": 16,
        "arp_seq": [0, 2, 1, 3, 2, 4, 3, 2, 0, 2, 1, 4, 3, 2, 4, 1],
        "arp_wave": "saw",
        "arp_decay": 12.0,
        "arp_gain": 0.048,
        "echo": 0.2,
        "lead_motif": [(0, 5, 2), (3, 4, 1), (4, 7, 2), (7, 5, 1)],
        "lead_gain": 0.09,
        "lead_decay": 4.0,
        "lowpass": 0,
    },
    "lofi": {
        **BASE_STYLE,
        "progression": [0, 5, 3, 4],
        "pad_gain": 0.33,
        "kick": "x......x..x.....",
        "kick_gain": 0.4,
        "snare_gain": 0.15,
        "hat_gain": 0.26,
        "bass_pattern": "x..x..x.",
        "bass_gain": 0.27,
        "bass_note_len": 0.7,
        "bass_decay": 4.5,
        "arp_seq": [0, 1, 2, 1, 3, 2, 1, 0],
        "arp_gain": 0.065,
        "arp_decay": 5.0,
        "echo": 0.14,
        "lead_motif": [(0, 4, 2), (3, 5, 2), (6, 2, 2)],
        "lead_gain": 0.075,
        "lead_decay": 3.8,
        "lowpass": 9,
        "vinyl": True,
    },
    "indie": {
        **BASE_STYLE,
        "progression": [0, 3, 4, 5],
        "pad_gain": 0.23,
        "kick": "x.....x.x.......",
        "kick_gain": 0.48,
        "snare_gain": 0.2,
        "hat_gain": 0.34,
        "bass_gain": 0.3,
        "arp_seq": [0, 2, 1, 3, 2, 4, 3, 1],
        "arp_wave": "triangle",
        "arp_decay": 8.5,
        "arp_gain": 0.075,
        "echo": 0.16,
        "lead_wave": "triangle",
        "lead_motif": [(0, 5, 2), (3, 4, 1), (4, 6, 2), (7, 4, 1)],
        "lead_gain": 0.07,
        "lead_decay": 4.2,
        "lowpass": 3,
    },
    "rnb": {
        **BASE_STYLE,
        "progression": [0, 3, 5, 4],
        "pad_gain": 0.31,
        "kick": "x.....x...x.....",
        "kick_gain": 0.42,
        "snare_gain": 0.16,
        "hat_gain": 0.3,
        "bass_pattern": "x..x..x.",
        "bass_gain": 0.31,
        "bass_note_len": 0.7,
        "bass_decay": 4.1,
        "arp_seq": [0, 2, 1, 4, 2, 1, 3, 1],
        "arp_gain": 0.07,
        "arp_decay": 4.8,
        "echo": 0.16,
        "lead_motif": [(0, 4, 2), (3, 2, 2), (6, 5, 2)],
        "lead_gain": 0.085,
        "lead_decay": 3.6,
        "lowpass": 5,
    },
    "hiphop": {
        **BASE_STYLE,
        "progression": [0, 5, 3, 4],
        "pad_gain": 0.22,
        "kick": "x..x....x.x.....",
        "kick_gain": 0.46,
        "snare_gain": 0.19,
        "hat_gain": 0.32,
        "bass_pattern": "x...x...",
        "bass_gain": 0.36,
        "bass_note_len": 1.5,
        "bass_decay": 2.3,
        "arp_seq": [0, 0, 3, 0, 1, 0, 4, 0],
        "arp_wave": "soft",
        "arp_decay": 4.2,
        "arp_gain": 0.055,
        "echo": 0.16,
        "lead_motif": [(0, 4, 3), (4, 2, 3)],
        "lead_wave": "soft",
        "lead_gain": 0.075,
        "lead_decay": 3.4,
        "lowpass": 5,
    },
}


# --------------------------------------------------------------------------
# Synthesis helpers
# --------------------------------------------------------------------------


def hz(midi: float) -> float:
    return 440.0 * 2.0 ** ((midi - 69.0) / 12.0)


def scale_note(root: int, scale: list[int], degree: int) -> int:
    octave, index = divmod(degree, len(scale))
    return root + scale[index] + 12 * octave


def place(buffer: np.ndarray, start: float, signal: np.ndarray, gain: float = 1.0, pan: float = 0.0) -> None:
    if gain <= 0 or signal.size == 0:
        return
    i0 = int(round(start * SR))
    if i0 < 0 or i0 >= buffer.shape[0]:
        return
    i1 = min(buffer.shape[0], i0 + signal.size)
    chunk = signal[: i1 - i0] * gain
    angle = (pan + 1.0) * math.pi / 4.0
    buffer[i0:i1, 0] += chunk * math.cos(angle)
    buffer[i0:i1, 1] += chunk * math.sin(angle)


def attack_decay(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / SR
    return np.clip(t / max(attack, 1e-4), 0.0, 1.0) * np.exp(-decay * t)


def pad_env(n: int, attack: float, release: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / SR
    duration = n / SR
    return np.clip(np.minimum(t / max(attack, 1e-4), (duration - t) / max(release, 1e-4)), 0.0, 1.0)


def soft(freq: float, dur: float, detune: float = 0.0) -> np.ndarray:
    f = freq * 2.0 ** (detune / 1200.0)
    t = np.arange(int(dur * SR), dtype=np.float64) / SR
    phase = 2.0 * np.pi * f * t
    return np.sin(phase) + 0.32 * np.sin(2.0 * phase) + 0.16 * np.sin(3.0 * phase)


def triangle(freq: float, dur: float) -> np.ndarray:
    t = np.arange(int(dur * SR), dtype=np.float64) / SR
    return (2.0 / np.pi) * np.arcsin(np.sin(2.0 * np.pi * freq * t))


def saw_soft(freq: float, dur: float) -> np.ndarray:
    t = np.arange(int(dur * SR), dtype=np.float64) / SR
    signal = np.zeros_like(t)
    for harmonic in range(1, 8):
        if freq * harmonic < 7000.0:
            signal += np.sin(2.0 * np.pi * freq * harmonic * t) / harmonic
    return signal * 0.65


def kick(dur: float = 0.32, f0: float = 128.0, f1: float = 44.0, decay: float = 10.5) -> np.ndarray:
    t = np.arange(int(dur * SR), dtype=np.float64) / SR
    freq = f1 + (f0 - f1) * np.exp(-t * 26.0)
    phase = 2.0 * np.pi * np.cumsum(freq) / SR
    return np.sin(phase) * np.exp(-decay * t)


def snare(seed: int, dur: float = 0.22, softness: float = 1.0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    noise = noise - np.concatenate(([0.0], noise[:-1]))
    body = np.sin(2.0 * np.pi * 186.0 * t)
    signal = (noise * 0.3 * softness + body * 0.48) * np.exp(-21.0 * t)
    return np.tanh(signal * 1.2)


def hat(seed: int, dur: float = 0.06, open_hat: bool = False) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    for _ in range(2):
        noise = noise - np.concatenate(([0.0], noise[:-1]))
    return noise * 0.2 * np.exp(-(15.0 if open_hat else 85.0) * t)


def pluck(midi: float, dur: float, wave: str, decay: float) -> np.ndarray:
    freq = hz(midi)
    n = int(dur * SR)
    if wave == "triangle":
        tone = triangle(freq, dur)
    elif wave == "saw":
        tone = saw_soft(freq, dur)
    else:
        tone = soft(freq, dur)
    return tone * attack_decay(n, 0.006, decay)


def bass_note(midi: float, dur: float, decay: float) -> np.ndarray:
    freq = hz(midi)
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    body = np.sin(2.0 * np.pi * freq * t) + 0.24 * triangle(freq, dur) + 0.1 * np.sin(4.0 * np.pi * freq * t)
    if decay < 3.0:
        body = np.sin(2.0 * np.pi * freq * t) + 0.28 * np.sin(4.0 * np.pi * freq * t)
        return np.tanh(body * 1.3) * attack_decay(n, 0.005, decay)
    return body * attack_decay(n, 0.004, decay)


def pad_chord(notes: list[int], dur: float, bright: float = 0.0) -> np.ndarray:
    n = int(dur * SR)
    signal = np.zeros(n, dtype=np.float64)
    for index, midi in enumerate(notes):
        freq = hz(midi)
        detune = 6.0 if index % 2 == 0 else -6.0
        wave = soft(freq, dur, detune) + 0.45 * triangle(freq * 0.5, dur)
        signal += wave * (0.33 + 0.05 * bright)
    signal /= max(1, len(notes))
    return signal * pad_env(n, min(0.55, dur * 0.28), min(0.8, dur * 0.4))


def render_track(track: dict) -> np.ndarray:
    style = STYLES[track["style"]]
    bpm = float(track["bpm"])
    beat = 60.0 / bpm
    bar = 4.0 * beat
    step = beat / 4.0
    seconds = float(track["duration"])
    total = int(round(seconds * SR))
    mix = np.zeros((total, 2), dtype=np.float64)

    rng = np.random.default_rng(int(track["seed"]))
    root = int(track["root"])
    scale = SCALES[track["scale"]]
    progression = style["progression"]

    kick_sound = kick()
    snare_sound = snare(int(track["seed"]) + 1, softness=0.85 if track["style"] in ("lofi", "rnb") else 1.0)
    hat_sound = hat(int(track["seed"]) + 2)
    open_hat_sound = hat(int(track["seed"]) + 3, dur=0.24, open_hat=True)

    total_bars = int(math.ceil(seconds / bar))
    for bar_index in range(total_bars):
        bar_start = bar_index * bar
        degree = progression[bar_index % len(progression)]
        chord = [scale_note(root + 12, scale, degree + 2 * k) for k in range(3)]

        # Warm pad across the bar.
        place(mix, bar_start, pad_chord(chord, bar, bright=1.0), style["pad_gain"], -0.18)

        # Drums (16th-note grid).
        for slot in range(16):
            when = bar_start + slot * step
            if when >= seconds:
                break
            if style["kick"][slot] == "x":
                place(mix, when, kick_sound, style["kick_gain"], 0.0)
            if style["snare"][slot] == "x":
                place(mix, when, snare_sound, style["snare_gain"], 0.06)
            if style["hat"][slot] == "x":
                place(mix, when, hat_sound, style["hat_gain"], 0.3)
            if style["open_hat"][slot] == "x":
                place(mix, when, open_hat_sound, style["open_gain"], -0.28)

        # Bass (8th-note grid).
        bass_midi = scale_note(root - 12, scale, degree)
        for slot in range(8):
            if style["bass_pattern"][slot] != "x":
                continue
            when = bar_start + slot * (beat / 2.0)
            if when >= seconds:
                break
            note = bass_note(bass_midi, style["bass_note_len"] * beat, style["bass_decay"])
            place(mix, when, note, style["bass_gain"], 0.0)

        # Arpeggio.
        arp_count = 16 if style["arp_div"] == 16 else 8
        arp_step = bar / arp_count
        tones = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12]
        sequence = style["arp_seq"]
        echo = style["echo"]
        for slot in range(arp_count):
            when = bar_start + slot * arp_step
            if when >= seconds:
                break
            tone = tones[sequence[slot % len(sequence)] % len(tones)]
            dur = min(arp_step * 1.9, 0.62)
            note = pluck(tone, dur, style["arp_wave"], style["arp_decay"])
            pan = 0.42 if slot % 2 else -0.42
            place(mix, when, note, style["arp_gain"], pan)
            place(mix, when + 0.75 * beat, note, style["arp_gain"] * echo, -pan)

        # Lead melody (follows the scale, echoed as a dotted eighth).
        lead_count = 16 if style["lead_div"] == 16 else 8
        lead_step = bar / lead_count
        for slot, lead_degree, length in style["lead_motif"]:
            when = bar_start + slot * lead_step
            if when >= seconds:
                break
            midi = scale_note(root + 24, scale, lead_degree)
            dur = min(length * lead_step * 1.25, 1.5)
            note = pluck(midi, dur, style["lead_wave"], style["lead_decay"])
            place(mix, when, note, style["lead_gain"], 0.08)
            place(mix, when + 0.75 * beat, note, style["lead_gain"] * echo, -0.36)
            place(mix, when + 1.5 * beat, note, style["lead_gain"] * echo * echo, 0.46)

    # Lo-fi texture: quiet tape hiss and crackles.
    if style["vinyl"]:
        noise = rng.standard_normal(total)
        noise = noise - np.concatenate(([0.0], noise[:-1]))
        times = np.arange(total, dtype=np.float64) / SR
        lfo = 0.55 + 0.45 * np.sin(2.0 * np.pi * 0.17 * times + 0.4)
        mix[:, 0] += noise * 0.01 * lfo
        mix[:, 1] += np.roll(noise, 45) * 0.01 * lfo
        pops = rng.random(total) < 0.00011
        mix[pops, :] += rng.normal(0.0, 0.07, (int(pops.sum()), 1))

    # Simple low-pass filter for warmer styles.
    taps = style["lowpass"]
    if taps > 1:
        kernel = np.ones(taps) / taps
        mix[:, 0] = np.convolve(mix[:, 0], kernel, mode="same")
        mix[:, 1] = np.convolve(mix[:, 1], kernel, mode="same")

    # Fades, gentle saturation and peak normalisation.
    fade_in = int(0.03 * SR)
    fade_out = min(int(1.3 * SR), total // 3)
    mix[:fade_in] *= np.linspace(0.0, 1.0, fade_in)[:, None]
    mix[-fade_out:] *= (np.linspace(1.0, 0.0, fade_out) ** 1.4)[:, None]
    mix = np.tanh(mix * 1.25)
    peak = float(np.max(np.abs(mix))) or 1.0
    return mix / peak * 0.9


# --------------------------------------------------------------------------
# Cover art
# --------------------------------------------------------------------------


def hex_to_rgb(value: str) -> np.ndarray:
    value = value.lstrip("#")
    return np.array([int(value[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float32) / 255.0


def encode_png(pixels: np.ndarray) -> bytes:
    height, width, _ = pixels.shape
    raw = b"".join(b"\x00" + pixels[row].tobytes() for row in range(height))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def blend(base: np.ndarray, color: np.ndarray, amount: float) -> np.ndarray:
    return base * (1.0 - amount) + color * amount


def generate_cover(track: dict, index: int) -> bytes:
    size = 600
    grid = np.linspace(0.0, 1.0, size, dtype=np.float32)
    xx, yy = np.meshgrid(grid, grid)
    first = hex_to_rgb(track["coverColor"])
    second = hex_to_rgb(track["coverAccent"])
    light = np.array([1.0, 0.96, 0.88], dtype=np.float32)
    dark = np.array([0.035, 0.03, 0.07], dtype=np.float32)
    rng = np.random.default_rng(int(track["seed"]) + 101)

    wave = 0.12 * np.sin((xx + yy) * 3.0 + rng.uniform(0.0, 6.0))
    amount = np.clip(0.72 * yy + 0.28 * xx + wave, 0.0, 1.0)
    image = first[None, None, :] * (1.0 - amount[..., None]) + second[None, None, :] * amount[..., None]

    shape = index % 4
    if shape == 0:  # Retro sun on a horizon
        cx, cy, radius = 0.62, 0.42, 0.27
        distance = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        stripes = np.zeros_like(xx, dtype=bool)
        for band in range(5):
            top = cy + 0.07 + band * 0.075
            thickness = 0.014 + band * 0.008
            stripes |= (yy > top) & (yy < top + thickness)
        mask = (distance < radius) & (~stripes)
        image = np.where(mask[..., None], blend(image, first * 0.35 + light * 0.65, 0.86), image)
        ring = (distance > radius + 0.012) & (distance < radius + 0.028)
        image = np.where(ring[..., None], blend(image, light, 0.35), image)
        horizon = (np.abs(yy - (cy + 0.5 * radius + 0.07)) < 0.005) & (xx > 0.1) & (xx < 0.9)
        image = np.where(horizon[..., None], blend(image, light, 0.4), image)
    elif shape == 1:  # Vinyl rings
        cx, cy = 0.5 + 0.04 * math.cos(index), 0.5
        distance = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        rings = np.sin(distance * 190.0) > 0.15
        mask = (distance < 0.43) & rings
        color = first * 0.3 + light * 0.7
        image = np.where(mask[..., None], blend(image, color, 0.42), image)
        outer = (distance > 0.445) & (distance < 0.465)
        image = np.where(outer[..., None], blend(image, light, 0.55), image)
        center = distance < 0.075
        image = np.where(center[..., None], blend(image, first * 0.7 + dark * 0.3, 0.92), image)
        hole = distance < 0.018
        image = np.where(hole[..., None], dark, image)
    elif shape == 2:  # Flowing waves
        for band in range(6):
            base = 0.26 + band * 0.105
            wave_line = base + 0.055 * np.sin(xx * (4.2 + 0.45 * band) + band * 1.25 + rng.uniform(0.0, 1.5))
            thickness = 0.016 if band % 2 == 0 else 0.008
            mask = np.abs(yy - wave_line) < thickness
            color = light if band % 2 == 0 else first * 0.25 + light * 0.75
            image = np.where(mask[..., None], blend(image, color, 0.62), image)
        moon = np.sqrt((xx - 0.24) ** 2 + (yy - 0.23) ** 2) < 0.085
        image = np.where(moon[..., None], blend(image, light, 0.8), image)
    else:  # Dotted grid
        cells = 7
        column = np.floor(xx * cells).astype(np.int32)
        row = np.floor(yy * cells).astype(np.int32)
        fx = (xx * cells) % 1.0 - 0.5
        fy = (yy * cells) % 1.0 - 0.5
        cell_hash = ((column * 73 + row * 151 + index * 17) % 9) / 9.0
        dots = np.sqrt(fx ** 2 + fy ** 2) < (0.14 + 0.24 * cell_hash)
        image = np.where((dots & (cell_hash > 0.2))[..., None], blend(image, light, 0.56), image)
        diagonal = np.abs(xx - yy) < 0.035
        image = np.where(diagonal[..., None], blend(image, dark, 0.42), image)
        corner = ((xx - 0.81) ** 2 + (yy - 0.19) ** 2) < 0.1 ** 2
        image = np.where(corner[..., None], blend(image, first * 0.3 + light * 0.7, 0.85), image)

    vignette = 1.0 - 0.32 * ((xx - 0.5) ** 2 + (yy - 0.5) ** 2)
    image = image * vignette[..., None]
    image = image + rng.normal(0.0, 0.012, (size, size, 1)).astype(np.float32)
    pixels = (np.clip(image, 0.0, 1.0) * 255.0).astype(np.uint8)
    return encode_png(pixels)


# --------------------------------------------------------------------------
# Output
# --------------------------------------------------------------------------


def write_mp3(stereo: np.ndarray, track: dict, mp3_path: Path) -> float:
    wav_path = mp3_path.with_suffix(".wav")
    pcm = (np.clip(stereo, -1.0, 1.0) * 32767.0).astype("<i2")
    with wave.open(str(wav_path), "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(SR)
        handle.writeframes(pcm.tobytes())

    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(wav_path),
            "-codec:a", "libmp3lame", "-b:a", "128k",
            "-metadata", f"title={track['title']}",
            "-metadata", f"artist={track['artist']}",
            "-metadata", f"genre={track['genre']}",
            "-metadata", "album=Spotify Lite Sessions",
            str(mp3_path),
        ],
        check=True,
    )
    wav_path.unlink(missing_ok=True)
    output = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp3_path)],
        text=True,
    )
    return float(output.strip())


def main() -> int:
    for tool in ("ffmpeg", "ffprobe"):
        if shutil.which(tool) is None:
            print(f"Missing required tool: {tool}", file=sys.stderr)
            return 1

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    requested = set(sys.argv[1:])
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    COVER_DIR.mkdir(parents=True, exist_ok=True)

    for index, track in enumerate(catalog):
        if requested and track["id"] not in requested:
            continue
        print(f"Rendering {track['id']} ({track['style']}, {track['bpm']} BPM)...", flush=True)
        audio = render_track(track)
        measured = write_mp3(audio, track, AUDIO_DIR / f"{track['id']}.mp3")
        track["duration"] = int(round(measured))
        cover = generate_cover(track, index)
        (COVER_DIR / f"{track['id']}.png").write_bytes(cover)
        print(f"  -> {track['duration']}s audio, {len(cover) // 1024} KB cover", flush=True)

    CATALOG_PATH.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
