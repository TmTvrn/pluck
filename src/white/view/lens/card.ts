// Asks the graphics card how long it works at a picture. Not every machine tells; then this says nothing.
interface Timer {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}
/** One picture in so many is timed. */
const EVERY = 6;

export class CardClock {
  private readonly gl: WebGL2RenderingContext;
  private readonly timer: Timer | null;
  private waiting: WebGLQuery | null = null;
  private isOpen = false;
  private count = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
  }

  begin(): void {
    const { gl, timer } = this;
    if (!timer || this.waiting || this.count++ % EVERY) return;
    this.waiting = gl.createQuery();
    if (!this.waiting) return;
    gl.beginQuery(timer.TIME_ELAPSED_EXT, this.waiting);
    this.isOpen = true;
  }

  end(): void {
    if (this.isOpen) this.gl.endQuery(this.timer!.TIME_ELAPSED_EXT);
    this.isOpen = false;
  }

  /** Seconds, once each time there is an answer, and otherwise 0. */
  read(): number {
    const { gl, timer, waiting } = this;
    if (!timer || !waiting || !gl.getQueryParameter(waiting, gl.QUERY_RESULT_AVAILABLE)) return 0;
    const isBroken = gl.getParameter(timer.GPU_DISJOINT_EXT) as boolean;
    const seconds = (gl.getQueryParameter(waiting, gl.QUERY_RESULT) as number) / 1e9;
    gl.deleteQuery(waiting);
    this.waiting = null;
    return isBroken ? 0 : seconds;
  }
}
