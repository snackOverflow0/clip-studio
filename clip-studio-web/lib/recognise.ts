// Recognises what a clip shows, fully in the browser: a small image model (TinyCLIP, 9 MB) turns
// frames into vectors, and the closest subject from lib/subjects.json wins. Nothing is uploaded and
// there is no API key or cost. Loaded the first time someone asks for caption ideas.
// To add subjects, edit lib/subjects.json and run tools/caption-ai/build.py.

import { runtimeImport } from "./faceTracker";
import subjects from "./subjects.json";

export type Subject = (typeof subjects)[number];

const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const SIZE = 224;
const DIM = 512;
// The colour averages the model was trained with.
const MEAN = [0.48145466, 0.4578275, 0.40821073];
const STD = [0.26862954, 0.26130258, 0.27577711];
/** Below this share of the vote the model is guessing. */
const SURE = 0.5;

interface Tensor { data: Float32Array }
interface OnnxRuntime {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => Tensor;
  InferenceSession: { create(model: ArrayBuffer): Promise<{ run(input: { image: Tensor }): Promise<{ embedding: Tensor }> }> };
}

/** The middle square of the current frame, ready for the model. Null if the frame can't be read. */
export function forRecognition(video: HTMLVideoElement): Float32Array | null {
  const side = Math.min(video.videoWidth, video.videoHeight);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !side) return null;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
  const out = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) out[c * SIZE * SIZE + i] = (data[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  }
  return out;
}

async function load() {
  const file = async (path: string) => {
    const r = await fetch(path);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.arrayBuffer();
  };
  const [ort, model, vectors] = await Promise.all([
    runtimeImport(`${ORT}ort.wasm.min.mjs`) as unknown as Promise<OnnxRuntime>,
    file("/models/tinyclip-vision.onnx"),
    file("/models/subjects.bin"),
  ]);
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.numThreads = 1; // more threads need special page headers
  return { ort, session: await ort.InferenceSession.create(model), vectors: new Float32Array(vectors) };
}
let loading: ReturnType<typeof load> | null = null;

/**
 * What the frames show, surest first: one subject, or two when both are clear. Empty when the
 * model isn't sure. Throws if the model can't be loaded (offline, or a very old browser).
 */
export async function recognise(frames: Float32Array[]): Promise<Subject[]> {
  loading ??= load();
  const { ort, session, vectors } = await loading.catch((e) => { loading = null; throw e; }); // retry next time
  const votes = new Float64Array(subjects.length);
  for (const frame of frames) {
    const { embedding } = await session.run({ image: new ort.Tensor("float32", frame, [1, 3, SIZE, SIZE]) });
    const v = embedding.data;
    const length = Math.hypot(...v);
    const scores = subjects.map((_, s) => {
      let dot = 0;
      for (let i = 0; i < DIM; i++) dot += v[i] * vectors[s * DIM + i];
      return Math.exp((100 * dot) / length); // 100 is the scale the model was trained with
    });
    const total = scores.reduce((a, b) => a + b, 0);
    scores.forEach((x, s) => { votes[s] += x / total / frames.length; });
    await new Promise((r) => setTimeout(r)); // let the page breathe between frames
  }
  const ranked = [...votes.keys()].sort((a, b) => votes[b] - votes[a]).filter((s) => subjects[s].name);
  // Two close subjects ("dog" and "cat") can split the vote, so they count together.
  const top = ranked.slice(0, 2).filter((s) => votes[s] >= 0.25);
  return top.reduce((sum, s) => sum + votes[s], 0) >= SURE ? top.map((s) => subjects[s]) : [];
}
