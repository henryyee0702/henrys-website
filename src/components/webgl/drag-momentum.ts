// Angles are radians, event timestamps are milliseconds. Sample the end of a
// stroke (including reversals), rather than averaging a flick with a long hold.
export class DragMomentum {
  private last = 0;
  private speed = 0;
  private distance = 0;
  private velocity = 0;

  get moving() { return this.velocity !== 0; }

  reset(time = 0) {
    this.last = time;
    this.speed = this.distance = this.velocity = 0;
  }

  track(angle: number, time: number) {
    const ms = Math.max(4, time - this.last);
    this.last = time;
    // Do not let a reversal inherit angular velocity in the wrong direction.
    if (angle * this.speed < 0 || ms > 100) this.speed = this.distance = 0;
    this.distance += Math.abs(angle);
    this.speed += (angle * 1000 / ms - this.speed) * -Math.expm1(-ms / 38);
  }

  release(time: number) {
    // A deliberate pause before lifting is a request to stay on that face.
    const freshness = 1 - Math.min(1, Math.max(0, time - this.last - 38) / 68);
    const weight = Math.min(1, this.distance / .65);
    const v = 4.6 * Math.tanh(this.speed / 6.3) * freshness * weight;
    this.velocity = Math.abs(v) > .16 ? v : 0;
  }

  advance(seconds: number) {
    if (!this.velocity) return 0;
    // Integrate viscous drag plus a little friction up to the exact stopping
    // time. The same gesture travels the same distance at 60 and 120 Hz.
    const rate = 2.35, friction = .108;
    const speed = Math.abs(this.velocity), direction = Math.sign(this.velocity);
    const stop = Math.log1p(speed / friction) / rate;
    const dt = Math.min(seconds, stop);
    const next = dt === stop ? 0 : (speed + friction) * Math.exp(-rate * dt) - friction;
    this.velocity = direction * next;
    return direction * ((speed - next) / rate - friction * dt);
  }
}
