// Measures how much of a clip someone really watched: seconds played (pauses and skips don't
// count) and whether they saw it to the end.

export interface Watched { seconds: number; completed: boolean }

/** Follows a video until `stop` is called, which returns what was watched. */
export function trackWatching(video: HTMLVideoElement, clipSeconds: number): { stop: () => Watched } {
  let seconds = 0;
  let reachedEnd = false;
  let last = video.currentTime;
  const length = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : clipSeconds);

  const onTime = () => {
    const now = video.currentTime;
    const step = now - last;
    // Time updates come a few times a second. A bigger step, or a step back, is a skip or the loop.
    const longest = 1.5 * Math.max(1, video.playbackRate);
    if (!video.seeking && step > 0 && step < longest) seconds += step;
    last = now;
    // The clip loops, so there is no "ended" event; the last update lands just before the end.
    if (length() - now <= 0.35 * Math.max(1, video.playbackRate)) reachedEnd = true;
  };
  const onSeek = () => { last = video.currentTime; };

  video.addEventListener("timeupdate", onTime);
  video.addEventListener("seeking", onSeek);
  return {
    stop() {
      onTime();
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("seeking", onSeek);
      // Jumping to the last second isn't watching to the end.
      return { seconds, completed: reachedEnd && seconds >= length() * 0.85 };
    },
  };
}

/** A view counts from 2 seconds, or once a shorter clip has been seen in full. */
export const countsAsView = (w: Watched) => w.seconds >= 2 || w.completed;
