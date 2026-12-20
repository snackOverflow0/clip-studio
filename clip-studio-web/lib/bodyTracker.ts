// Full-body tracking for Laser Tag, using MediaPipe's PoseLandmarker (lite model, runs in the
// browser). It finds up to two people in the camera frame and gives each one a hit box made
// from their visible body points. Loaded on demand; callers get null if it can't run here.

const VERSION = "0.10.14";
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`;
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

interface Landmark { x: number; y: number; visibility?: number }
interface PoseResult { landmarks: Landmark[][] }
export interface PoseDetector { detectForVideo(video: HTMLVideoElement, timestamp: number): PoseResult }

/** A person on screen, in 0..1 coordinates of the cover-fitted video box. */
export interface Target { x: number; y: number; w: number; h: number; head: { x: number; y: number } }

let loading: Promise<PoseDetector | null> | null = null;
const runtimeImport = new Function("url", "return import(url)") as (url: string) => Promise<Record<string, unknown>>;

export function loadBodyTracker(): Promise<PoseDetector | null> {
  if (loading) return loading;
  loading = (async () => {
    try {
      const vision = (await runtimeImport(BUNDLE)) as {
        FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
        PoseLandmarker: { createFromOptions(files: unknown, opts: unknown): Promise<PoseDetector> };
      };
      const files = await vision.FilesetResolver.forVisionTasks(WASM);
      return await vision.PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
        runningMode: "VIDEO",
        numPoses: 2,
        minPoseDetectionConfidence: 0.5,
      });
    } catch {
      loading = null;
      return null;
    }
  })();
  return loading;
}

/** People in the frame, mapped into a box of size boxW x boxH that shows the video with object-fit: cover. */
export function findTargets(detector: PoseDetector, video: HTMLVideoElement, boxW: number, boxH: number, ts: number): Target[] {
  if (!video.videoWidth) return [];
  let result: PoseResult;
  try { result = detector.detectForVideo(video, ts); } catch { return []; }
  const scale = Math.max(boxW / video.videoWidth, boxH / video.videoHeight);
  const offX = (boxW - video.videoWidth * scale) / 2;
  const offY = (boxH - video.videoHeight * scale) / 2;
  const toBox = (p: Landmark) => ({
    x: (offX + p.x * video.videoWidth * scale) / boxW,
    y: (offY + p.y * video.videoHeight * scale) / boxH,
  });

  return result.landmarks.flatMap((points) => {
    const seen = points.filter((p) => (p.visibility ?? 1) > 0.5).map(toBox);
    if (seen.length < 4) return [];
    const xs = seen.map((p) => p.x), ys = seen.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // Pad a little: landmarks sit on joints, the body is wider than that.
    const padX = (x1 - x0) * 0.18, padY = (y1 - y0) * 0.08;
    return [{
      x: x0 - padX, y: y0 - padY, w: x1 - x0 + padX * 2, h: y1 - y0 + padY * 2,
      head: toBox(points[0]),
    }];
  });
}

/** Is the point (0..1) inside any target? Returns that target, or null. */
export function targetAt(targets: Target[], px: number, py: number): Target | null {
  return targets.find((t) => px >= t.x && px <= t.x + t.w && py >= t.y && py <= t.y + t.h) ?? null;
}
