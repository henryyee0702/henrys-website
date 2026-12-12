import { DragMomentum } from '../drag-momentum';
import type { GlobeView } from '../atlas-tour';

type Angle = Pick<GlobeView, 'yaw' | 'pitch'>;
// Keep the camera a fraction off the pole so lookAt retains its up vector.
export const overhead = Math.PI / 2 - 1e-6;
export const captureAngle = 1.31;
export const clampPitch = (pitch: number) => Math.min(overhead, Math.max(.065, pitch));
export const nearestAxis = (yaw: number) => Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);

export function orbitMove(from: Angle, to: Angle, duration: number) {
  const start = performance.now();
  const { pitch, yaw } = from;
  const delta = Math.atan2(Math.sin(to.yaw - yaw), Math.cos(to.yaw - yaw));
  return (shot: Angle, now: number) => {
    const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
    const ease = t * t * (3 - 2 * t);
    shot.pitch = pitch + (to.pitch - pitch) * ease;
    shot.yaw = yaw + delta * ease;
    return t < 1;
  };
}

// Drive the same camera with a continuous drag, a tap or the keyboard.
// Pointer capture lets a finger cross the edge of the model mid-orbit.
export function filmOrbit(screen: HTMLElement, shot: Angle, home: Angle,
  reduced: MediaQueryList, invalidate: () => void) {
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const spin = new DragMomentum();
  let pointer: { id: number; x: number; y: number; size: number } | undefined;
  let move: ReturnType<typeof orbitMove> | undefined;
  let dragged = false, last = 0;
  let previous = shot.pitch < captureAngle ? { ...shot } : home;

  function stop() {
    move = undefined;
    spin.reset();
  }
  function go(target: Angle, ms: number) {
    stop();
    move = orbitMove(shot, target, reduced.matches ? 0 : ms);
    invalidate();
  }
  function top(ms: number) {
    go({ pitch: overhead, yaw: nearestAxis(shot.yaw) }, ms);
  }
  function toggle() {
    if (shot.pitch >= captureAngle) go(previous, 880);
    else {
      previous = { ...shot };
      top(1040);
    }
  }

  screen.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    dragged = spin.moving;
    stop();
    spin.reset(e.timeStamp);
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, size: screen.clientWidth };
    screen.setPointerCapture(e.pointerId);
  }, options);
  screen.addEventListener('pointermove', e => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    if (!dragged && dx * dx + dy * dy < 12) return;
    dragged = true;
    const yaw = dx * 4.1 / pointer.size;
    if (shot.pitch < .62) previous = { yaw: shot.yaw, pitch: home.pitch };
    shot.yaw += yaw;
    shot.pitch = clampPitch(shot.pitch + dy * 3.22 / pointer.size);
    spin.track(yaw, e.timeStamp);
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    invalidate();
  }, options);
  function release(e: PointerEvent) {
    if (pointer?.id !== e.pointerId) return;
    pointer = undefined;
    if (!dragged || e.type !== 'pointerup') return;
    if (shot.pitch >= captureAngle) top(360);
    else if (!reduced.matches) {
      spin.release(e.timeStamp);
      last = performance.now();
      if (spin.moving) invalidate();
    }
  }
  screen.addEventListener('pointerup', release, options);
  screen.addEventListener('pointercancel', release, options);
  screen.addEventListener('lostpointercapture', release, options);
  screen.addEventListener('click', event => {
    if (event.defaultPrevented || (event.detail && dragged)) return;
    toggle();
  }, options);
  screen.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Home') go(home, 740);
    else if (e.key === 'End') top(940);
    else {
      stop();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') shot.yaw += e.key === 'ArrowLeft' ? -.15 : .15;
      else shot.pitch = clampPitch(shot.pitch + (e.key === 'ArrowUp' ? .18 : -.18));
      invalidate();
    }
  }, options);

  return {
    step(time: number) {
      if (move && !move(shot, time)) move = undefined;
      if (spin.moving) {
        shot.yaw += spin.advance(Math.min(.05, Math.max(0, time - last) / 1000), 2.2, .13);
        last = time;
      }
      return !!move || spin.moving;
    },
    dispose() { listeners.abort(); stop(); },
  };
}
