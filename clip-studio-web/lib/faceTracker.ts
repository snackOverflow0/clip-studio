// Live face tracking for AR effects, using MediaPipe's FaceDetector (runs fully in the browser).
// Loaded on demand the first time a face effect is picked. If it can't load (old browser, no WebGL,
// offline), callers get null and the effects use their fallback position instead.

import type { FaceBox } from "./effects";

const VERSION = "0.10.14";
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`;
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

interface Detection { boundingBox?: { originX: number; originY: number; width: number; height: number } }
interface Detector { detectForVideo(video: HTMLVideoElement, timestamp: number): { detections: Detection[] } }

let loading: Promise<Detector | null> | null = null;

// import() of a URL, hidden from the bundler so it's fetched at runtime instead of bundled.
export const runtimeImport = new Function("url", "return import(url)") as (url: string) => Promise<Record<string, unknown>>;

export function loadFaceDetector(): Promise<Detector | null> {
  if (loading) return loading;
  loading = (async () => {
    try {
      const vision = (await runtimeImport(BUNDLE)) as {
        FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
        FaceDetector: { createFromOptions(files: unknown, opts: unknown): Promise<Detector> };
      };
      const files = await vision.FilesetResolver.forVisionTasks(WASM);
      return await vision.FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
        runningMode: "VIDEO",
        minDetectionConfidence: 0.5,
      });
    } catch {
      loading = null; // allow a retry later
      return null;
    }
  })();
  return loading;
}

/**
 * Finds the main face in the current video frame and returns it as a 0..1 box in the
 * coordinates of a canvas that shows the video with object-fit: cover (unmirrored).
 */
export function detectFace(detector: Detector, video: HTMLVideoElement, canvasW: number, canvasH: number, ts: number): FaceBox | null {
  if (!video.videoWidth) return null;
  let result;
  try { result = detector.detectForVideo(video, ts); } catch { return null; }
  const box = result.detections[0]?.boundingBox;
  if (!box) return null;
  const scale = Math.max(canvasW / video.videoWidth, canvasH / video.videoHeight);
  const offX = (canvasW - video.videoWidth * scale) / 2;
  const offY = (canvasH - video.videoHeight * scale) / 2;
  return {
    x: (offX + box.originX * scale) / canvasW,
    y: (offY + box.originY * scale) / canvasH,
    w: (box.width * scale) / canvasW,
    h: (box.height * scale) / canvasH,
  };
}

/** Smooths movement between frames so stickers don't jitter. */
export function smoothBox(prev: FaceBox | null, next: FaceBox | null, k = 0.35): FaceBox | null {
  if (!next) return prev;
  if (!prev) return next;
  return { x: prev.x + (next.x - prev.x) * k, y: prev.y + (next.y - prev.y) * k, w: prev.w + (next.w - prev.w) * k, h: prev.h + (next.h - prev.h) * k };
}
