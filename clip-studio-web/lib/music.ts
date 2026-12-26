// Background music for clips. Each track is a short original loop played by the browser from
// the notes below, so there are no audio files to download and nothing to license.

interface Track {
  name: string;
  bpm: number;
  chords: number[][];           // MIDI notes, one chord per bar
  wave: OscillatorType;
  arp: number[];                // which chord note to play on each eighth note; -1 is a rest
  drums: "none" | "soft" | "dance";
}

export const TRACKS: Track[] = [
  { name: "Golden Hour", bpm: 76, wave: "triangle", drums: "soft", chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]], arp: [0, -1, 2, 1, -1, 3, 2, -1] },
  { name: "Dance Floor", bpm: 122, wave: "sawtooth", drums: "dance", chords: [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]], arp: [0, 2, 3, 2, 1, 2, 3, 2] },
  { name: "City Lights", bpm: 88, wave: "sine", drums: "soft", chords: [[50, 57, 60, 65], [55, 59, 62, 65], [48, 55, 59, 64], [57, 60, 64, 67]], arp: [3, -1, 2, -1, 1, 2, -1, 0] },
  { name: "Summer in Manila", bpm: 104, wave: "triangle", drums: "dance", chords: [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]], arp: [0, 1, 2, 3, 2, 1, 2, -1] },
  { name: "Epic Moments", bpm: 70, wave: "sawtooth", drums: "none", chords: [[50, 57, 62, 65], [46, 53, 58, 62], [53, 57, 60, 65], [48, 55, 60, 64]], arp: [0, 1, 2, 3, 3, 2, 1, 2] },
];

const RATE = 44100;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const cache = new Map<string, Promise<AudioBuffer>>();

/** The track as a loop, or null if there's no track with that name. */
export function loadTrack(name: string): Promise<AudioBuffer> | null {
  const track = TRACKS.find((t) => t.name === name);
  if (!track) return null;
  let made = cache.get(name);
  if (!made) { made = build(track); cache.set(name, made); }
  return made;
}

function build(track: Track): Promise<AudioBuffer> {
  const beat = 60 / track.bpm;
  const length = track.chords.length * 4 * beat;
  const ctx = new OfflineAudioContext(1, Math.round(length * RATE), RATE);
  const out = ctx.createGain();
  out.gain.value = 0.8;
  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = track.wave === "sawtooth" ? 1500 : 3200;
  soften.connect(out).connect(ctx.destination);

  const tone = (type: OscillatorType, freq: number, at: number, dur: number, vol: number, attack: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    const end = Math.min(at + dur, length);
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.linearRampToValueAtTime(0, end); // silent by the end, so the loop doesn't click
    o.connect(g).connect(soften);
    o.start(at); o.stop(end);
  };
  const hiss = ctx.createBuffer(1, RATE * 0.2, RATE);
  const h = hiss.getChannelData(0);
  for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  const hit = (at: number, dur: number, vol: number, freq: number) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = hiss; f.type = "highpass"; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    s.connect(f).connect(g).connect(out);
    s.start(at, 0, dur);
  };
  const kick = (at: number, vol: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + 0.23);
  };

  track.chords.forEach((chord, bar) => {
    const t0 = bar * 4 * beat;
    chord.forEach((n) => tone(track.wave, hz(n), t0, 4 * beat, 0.055, beat * 0.4));
    tone("sine", hz(chord[0] - 12), t0, 1.8 * beat, 0.22, 0.02);
    tone("sine", hz(chord[0] - 12), t0 + 2 * beat, 1.8 * beat, 0.18, 0.02);
    track.arp.forEach((i, step) => { if (i >= 0) tone("triangle", hz(chord[i] + 12), t0 + step * beat * 0.5, beat * 0.7, 0.13, 0.01); });
    for (let b = 0; b < 4 && track.drums !== "none"; b++) {
      const t = t0 + b * beat;
      if (track.drums === "dance" || b % 2 === 0) kick(t, track.drums === "dance" ? 0.5 : 0.35);
      if (b % 2 === 1) hit(t, 0.14, 0.16, 1800);
      hit(t + beat / 2, 0.05, 0.09, 7000);
    }
  });
  return ctx.startRendering();
}

/** How loud music is next to the clip's own sound. */
export const MUSIC_VOLUME = 0.7;

/** Plays a track along with the camera or the editor preview. */
export class MusicPreview {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private turn = 0;

  /** Call from a tap when the music starts later, such as after a countdown. */
  allow() {
    (this.ctx ??= new AudioContext()).resume().catch(() => {});
  }

  /** Starts the track `offset` seconds in. Call from a tap, so the browser allows sound. */
  async play(name: string | null, offset: number) {
    this.stop();
    const loading = name ? loadTrack(name) : null;
    if (!loading) return;
    const turn = this.turn;
    this.allow();
    const ctx = this.ctx!;
    const buffer = await loading;
    if (turn !== this.turn) return; // stopped or restarted while the track was loading
    this.source = startLoop(ctx, buffer, ctx.destination, offset);
  }

  stop() {
    this.turn++;
    this.source?.stop();
    this.source = null;
  }

  close() {
    this.stop();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

export function startLoop(ctx: AudioContext, buffer: AudioBuffer, to: AudioNode, offset = 0): AudioBufferSourceNode {
  const source = ctx.createBufferSource(), gain = ctx.createGain();
  source.buffer = buffer; source.loop = true;
  gain.gain.value = MUSIC_VOLUME;
  source.connect(gain).connect(to);
  source.start(0, Math.max(0, offset) % buffer.duration);
  return source;
}
