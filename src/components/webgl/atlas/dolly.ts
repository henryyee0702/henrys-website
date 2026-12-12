// Positions are fractions of the entire take. The browser owns the actual
// scroll position and its inertia. The camera follows it with a damped spring.
export class Dolly {
  position = 0;
  private speed = 0;

  stop(at = this.position) {
    this.position = at;
    this.speed = 0;
  }

  follow(target: number, seconds: number, touching: boolean, trackPixels: number) {
    const gap = target - this.position;
    const dt = Math.min(.05, seconds);
    if (Math.abs(gap) * trackPixels < .36 && Math.abs(this.speed) * trackPixels < 7) {
      this.stop(target);
      return true;
    }
    // The closed-form critically damped response preserves velocity across
    // touchend, even if the OS hands us only a handful of scroll events.
    const rate = touching ? 24 : 11.8;
    const e = Math.exp(-rate * dt);
    const slope = rate * gap - this.speed;
    const step = gap - (gap + slope * dt) * e;
    const speed = (this.speed + rate * slope * dt) * e;
    // Tame short, fast flicks. Catch up faster after a large scrollbar or
    // keyboard jump, then brake over the last part of the journey.
    const limit = .205 + Math.max(0, Math.abs(gap) - .095) * 2.4;
    this.speed = Math.min(limit, Math.max(-limit, speed));
    const bounded = Math.min(limit * dt, Math.max(-limit * dt, step));
    if ((gap - bounded) * gap < 0) {
      this.stop(target);
      return true;
    }
    this.position = Math.min(1, Math.max(0, this.position + bounded));
    return false;
  }
}
