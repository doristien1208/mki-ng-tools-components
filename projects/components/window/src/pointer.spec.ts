import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { trackPointer } from './pointer';

describe('trackPointer', () => {
  let element: HTMLElement;

  beforeEach(() => {
    element = document.createElement('div');
    document.body.appendChild(element);
  });
  afterEach(() => element.remove());

  const send = (type: string, x: number, y: number, pointerId = 1): boolean =>
    element.dispatchEvent(new PointerEvent(type, { pointerId, clientX: x, clientY: y }));

  /**
   * Starts a session the way a listener of a template does, inside the Angular zone, and
   * returns the log of what the session reports and where.
   */
  function track(): string[] {
    const zone = TestBed.inject(NgZone);
    const log: string[] = [];
    const where = (): string => (NgZone.isInAngularZone() ? 'inside' : 'outside');
    const start = new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
    zone.run(() =>
      trackPointer(start, element, zone, {
        move: (dx, dy) => log.push(`move ${dx},${dy} ${where()}`),
        end: (commit) => log.push(`end ${commit} ${where()}`),
      }),
    );
    return log;
  }

  it('W-47, W-57: every move runs outside the Angular zone, the release inside it', () => {
    const log = track();

    send('pointermove', 110, 105);
    send('pointermove', 130, 90);
    send('pointerup', 140, 80);

    expect(log).toEqual([
      'move 10,5 outside',
      'move 30,-10 outside',
      // The release reports its own position first, as one more move.
      'move 40,-20 outside',
      'end true inside',
    ]);
  });

  it('W-47, W-57: a cancelled gesture ends inside the Angular zone as well, without a commit', () => {
    const log = track();

    send('pointermove', 110, 105);
    send('pointercancel', 110, 105);
    // The session is over: nothing is reported any more.
    send('pointermove', 150, 150);
    send('pointerup', 150, 150);

    expect(log).toEqual(['move 10,5 outside', 'end false inside']);
  });

  it('W-47, W-57: losing the pointer capture ends the gesture inside the Angular zone', () => {
    const log = track();

    send('pointermove', 120, 100);
    send('lostpointercapture', 120, 100);

    expect(log).toEqual(['move 20,0 outside', 'end true inside']);
  });

  it('W-44: moves and releases of another pointer are ignored', () => {
    const log = track();

    send('pointermove', 150, 150, 2);
    send('pointerup', 150, 150, 2);
    send('pointermove', 105, 100);

    expect(log).toEqual(['move 5,0 outside']);
  });
});
