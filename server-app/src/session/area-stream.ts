// MIT License © 2026 Binary Dice Games
/**
 * @file The video of the area (spec/01_core_features/DESIGN.md section 5): captures the display
 * once, and draws the area of each frame into a video whose size does not depend on the zoom, so
 * the encoder is never set up again while zooming.
 */
import type { Area, Size } from '@gungnir/motion';
import { videoSize } from './video-size';

/** A still screen gives no new frames: the last one is sent again this often, so its quality settles. */
const REPEAT_MS = 100;
const REPEATS = 20;

export class AreaStream {
  /** The stream to send; it carries frames only between `start` and `stop`. */
  readonly stream: MediaStream;
  /** Frames sent so far. */
  frames = 0;
  private readonly canvas = new OffscreenCanvas(1280, 720);
  private readonly context = this.canvas.getContext('2d', { alpha: false, desynchronized: true })!;
  private readonly writer: WritableStreamDefaultWriter<VideoFrame>;
  private track: MediaStreamTrack | null = null;
  private frame: VideoFrame | null = null;
  /** Which `start` is the current one; 0 when stopped. */
  private run = 0;
  private runs = 0;
  private display: Size = { width: 1, height: 1 };
  private area: Area | null = null;
  private view: Size = { width: 1280, height: 720 };
  private fps = 60;
  private maxWidth = 1280;
  private lastPaint = 0;
  private repeats = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const generator = new MediaStreamTrackGenerator({ kind: 'video' });
    this.writer = generator.writable.getWriter();
    this.stream = new MediaStream([generator]);
    setInterval(() => {
      if (this.repeats < REPEATS && performance.now() - this.lastPaint >= REPEAT_MS) {
        this.repeats++;
        this.schedule();
      }
    }, REPEAT_MS);
  }

  get size(): string {
    return `${this.canvas.width}x${this.canvas.height}`;
  }

  /**
   * Captures the display the main process chose, of `display` pixels, until `stop`.
   * @throws {DOMException} when the system refuses the capture
   */
  async start(display: Size): Promise<void> {
    this.stop();
    const run = (this.run = ++this.runs);
    this.display = display;
    const stream = await navigator.mediaDevices.getDisplayMedia({
      audio: false,
      video: {
        width: { ideal: display.width },
        height: { ideal: display.height },
        frameRate: { ideal: this.fps, max: this.fps },
      },
    });
    const track = stream.getVideoTracks()[0]!;
    if (run !== this.run) {
      track.stop();
      return;
    }
    this.track = track;
    void this.read(run, track);
  }

  stop(): void {
    this.run = 0;
    this.track?.stop();
    this.track = null;
    this.frame?.close();
    this.frame = null;
  }

  /** Takes a new frame rate and largest width; the rate counts from the next `start`. */
  configure(fps: number, maxWidth: number): void {
    this.fps = fps;
    this.maxWidth = maxWidth;
    this.changed();
  }

  /** Shows another area, for a view of `view` physical pixels. */
  setArea(area: Area, view: Size): void {
    this.area = area;
    this.view = view;
    this.changed();
  }

  private async read(run: number, track: MediaStreamTrack): Promise<void> {
    const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        return;
      }
      if (run !== this.run) {
        value.close();
        return;
      }
      this.frame?.close();
      this.frame = value;
      this.changed();
    }
  }

  private changed(): void {
    this.repeats = 0;
    this.schedule();
  }

  /** Paints now, or as soon as the frame rate allows. */
  private schedule(): void {
    if (this.timer !== null) {
      return;
    }
    const wait = this.lastPaint + 1000 / this.fps - 2 - performance.now();
    if (wait <= 0) {
      this.paint();
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      this.paint();
    }, wait);
  }

  private paint(): void {
    const { frame, area, canvas } = this;
    if (!frame || !area) {
      return;
    }
    this.lastPaint = performance.now();
    const { width, height } = videoSize(area, this.view, this.maxWidth);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const sx = frame.displayWidth / this.display.width;
    const sy = frame.displayHeight / this.display.height;
    this.context.drawImage(
      frame,
      area.x * sx,
      area.y * sy,
      area.width * sx,
      area.height * sy,
      0,
      0,
      width,
      height,
    );
    if ((this.writer.desiredSize ?? 0) <= 0) {
      return; // the encoder is behind: this frame would only add delay
    }
    const out = new VideoFrame(canvas, { timestamp: Math.round(performance.now() * 1000) });
    this.writer.write(out).catch(() => out.close());
    this.frames++;
  }
}
