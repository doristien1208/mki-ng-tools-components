import { evictOldestUnpinned, rejectWhenFull } from './eviction';
import { cascadePlacement, centerPlacement, edgePlacement } from './placement';
import { MKI_WINDOW_RESIZE_EDGES, MkiWindowRecord } from './types';
import { MkiWindowStore, MkiWindowStoreConfig } from './window-store';

const BASE: MkiWindowStoreConfig = {
  maxWindows: null,
  evictionStrategy: evictOldestUnpinned(),
  reopenBehavior: 'focus',
  defaultSize: { width: 400, height: 300 },
  minSize: { width: 200, height: 150 },
  maxSize: null,
  placement: cascadePlacement(),
  movable: true,
  resizable: true,
  resizeEdges: MKI_WINDOW_RESIZE_EDGES,
  closeOnEscape: false,
};

function createStore(overrides: Partial<MkiWindowStoreConfig> = {}): MkiWindowStore<string, unknown> {
  const store = new MkiWindowStore<string, unknown>({ ...BASE, ...overrides });
  store.setBounds({ width: 1000, height: 800 });
  return store;
}

/** A store that no host layer has reported a boundary to. */
function createUnmeasuredStore(
  overrides: Partial<MkiWindowStoreConfig> = {},
): MkiWindowStore<string, unknown> {
  return new MkiWindowStore<string, unknown>({ ...BASE, ...overrides });
}

/** Opens a window and returns its record. Fails the test when the store refuses. */
function open(
  store: MkiWindowStore<string, unknown>,
  request: Partial<Parameters<MkiWindowStore<string, unknown>['open']>[0]> = {},
): MkiWindowRecord<string, unknown> {
  const result = store.open({ content: 'content', ...request });
  if (result.status === 'rejected') {
    throw new Error('The store rejected the window.');
  }
  return result.record;
}

const ids = (records: readonly MkiWindowRecord[]): string[] => records.map((record) => record.id);

describe('MkiWindowStore (no rendering)', () => {
  describe('state model', () => {
    it('W-01: a window is open or minimized, and closing removes it', () => {
      const store = createStore();
      const record = open(store);
      expect(record.state).toBe('open');

      store.minimize(record.id);
      expect(store.get(record.id)?.state).toBe('minimized');

      store.close(record.id);
      expect(store.get(record.id)).toBeUndefined();
      expect(store.windows.length).toBe(0);
    });

    it('W-02: a record carries id, title, content, data, position, size, state, pin and icon', () => {
      const store = createStore();
      const record = open(store, {
        id: 'a',
        title: 'Title',
        content: 'the-content',
        data: { value: 1 },
        icon: 'i',
        position: { x: 10, y: 20 },
        size: { width: 300, height: 200 },
        pinned: true,
      });
      expect(record).toEqual(
        jasmine.objectContaining({
          id: 'a',
          title: 'Title',
          content: 'the-content',
          data: { value: 1 },
          icon: 'i',
          position: { x: 10, y: 20 },
          size: { width: 300, height: 200 },
          state: 'open',
          pinned: true,
        }),
      );
    });

    it('W-03: changes can be subscribed to, with open, minimized and focused derived', () => {
      const store = createStore();
      const seen: number[] = [];
      const unsubscribe = store.subscribe((windows) => seen.push(windows.length));

      const a = open(store, { id: 'a' });
      const b = open(store, { id: 'b' });
      store.minimize(a.id);

      expect(seen).toEqual([1, 2, 2]);
      expect(ids(store.openWindows)).toEqual(['b']);
      expect(ids(store.minimizedWindows)).toEqual(['a']);
      expect(store.focused?.id).toBe(b.id);

      unsubscribe();
      open(store);
      expect(seen.length).toBe(3);
    });

    it('W-04: destroying the store closes every window and reports it', () => {
      const store = createStore();
      const reasons: string[] = [];
      store.onClosed((event) => reasons.push(`${event.record.id}:${event.reason}`));
      open(store, { id: 'a', pinned: true });
      open(store, { id: 'b' });

      store.destroy();

      expect(store.windows.length).toBe(0);
      expect(reasons).toEqual(['a:destroy', 'b:destroy']);
    });
  });

  describe('opening', () => {
    it('W-10: open takes content, title, data and options and returns the record', () => {
      const store = createStore();
      const result = store.open({
        content: 'c',
        title: 'T',
        data: 7,
        resizable: false,
        position: { x: 5, y: 5 },
      });
      expect(result.status).toBe('created');
      const record = (result as { record: MkiWindowRecord }).record;
      expect(record.title).toBe('T');
      expect(record.data).toBe(7);
      expect(record.resizable).toBeFalse();
    });

    it('W-12: a missing identifier is generated and unique', () => {
      const store = createStore();
      open(store, { id: 'mki-window-2' });
      const generated = [open(store).id, open(store).id, open(store).id];
      expect(new Set([...generated, 'mki-window-2']).size).toBe(4);
    });

    it('W-13: an existing identifier is restored and raised instead of duplicated', () => {
      const store = createStore();
      const first = open(store, { id: 'same' });
      open(store, { id: 'other' });
      store.minimize('same');

      const result = store.open({ content: 'content', id: 'same' });

      expect(result.status).toBe('existing');
      expect(store.windows.length).toBe(2);
      expect(store.get('same')?.state).toBe('open');
      expect(store.focused?.id).toBe('same');
      expect(store.get('same')?.order).toBe(first.order);
    });

    it('W-14: reopening keeps the data unless reopenBehavior is "update"', () => {
      const store = createStore();
      open(store, { id: 'w', data: 'first' });

      open(store, { id: 'w', data: 'second' });
      expect(store.get('w')?.data).toBe('first');

      open(store, { id: 'w', data: 'third', reopenBehavior: 'update' });
      expect(store.get('w')?.data).toBe('third');

      const updating = createStore({ reopenBehavior: 'update' });
      open(updating, { id: 'w', data: 'first' });
      open(updating, { id: 'w', data: 'second' });
      expect(updating.get('w')?.data).toBe('second');
    });

    it('W-15: the default size is used when none is given', () => {
      expect(open(createStore()).size).toEqual({ width: 400, height: 300 });
      expect(open(createStore({ defaultSize: { width: 500, height: 350 } })).size).toEqual({
        width: 500,
        height: 350,
      });
    });

    it('W-16: cascade placement takes the first slot no other window sits on', () => {
      const store = createStore();
      const a = open(store);
      const b = open(store);
      const c = open(store);
      expect(a.position).toEqual({ x: 24, y: 24 });
      expect(b.position).toEqual({ x: 52, y: 52 });
      expect(c.position).toEqual({ x: 80, y: 80 });

      // The slot of a closed window is free again. Counting windows would overlap "c" instead.
      store.close(b.id);
      expect(open(store).position).toEqual({ x: 52, y: 52 });
      expect(open(store).position).toEqual({ x: 108, y: 108 });
    });

    it('W-17: a new window is on top and focused', () => {
      const store = createStore();
      open(store, { id: 'a' });
      const b = open(store, { id: 'b' });
      expect(store.windows.at(-1)?.id).toBe(b.id);
      expect(store.focused?.id).toBe(b.id);
    });

    it('W-18: the title can change after opening', () => {
      const store = createStore();
      const record = open(store, { title: 'Before' });
      expect(store.setTitle(record.id, 'After')).toBeTrue();
      expect(store.get(record.id)?.title).toBe('After');
    });
  });

  describe('limit', () => {
    it('W-20: there is no limit by default', () => {
      const store = createStore();
      for (let index = 0; index < 30; index++) {
        open(store);
      }
      expect(store.windows.length).toBe(30);
    });

    it('W-21: minimized windows count towards the limit', () => {
      const store = createStore({ maxWindows: 2, evictionStrategy: rejectWhenFull() });
      const a = open(store);
      open(store);
      store.minimize(a.id);
      expect(store.open({ content: 'content' }).status).toBe('rejected');
    });

    it('W-22: at the limit the oldest unpinned window is closed, or the request is rejected', () => {
      const evicting = createStore({ maxWindows: 3 });
      const closed: string[] = [];
      evicting.onClosed((event) => closed.push(`${event.record.id}:${event.reason}`));
      open(evicting, { id: 'a', pinned: true });
      open(evicting, { id: 'b' });
      open(evicting, { id: 'c' });
      evicting.focus('b');

      open(evicting, { id: 'd' });

      // "b" is the oldest unpinned one, even though it was focused last.
      expect(ids(evicting.windows).sort()).toEqual(['a', 'c', 'd']);
      expect(closed).toEqual(['b:evict']);

      const rejecting = createStore({ maxWindows: 1, evictionStrategy: rejectWhenFull() });
      open(rejecting, { id: 'a' });
      expect(rejecting.open({ content: 'content', id: 'b' }).status).toBe('rejected');
      expect(ids(rejecting.windows)).toEqual(['a']);
    });

    it('W-23: when every window is pinned the limit is exceeded', () => {
      const store = createStore({ maxWindows: 3 });
      for (const id of ['a', 'b', 'c']) {
        open(store, { id, pinned: true });
      }
      open(store, { id: 'd' });
      expect(ids(store.windows)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('W-24: reopening an existing identifier does not evict', () => {
      const store = createStore({ maxWindows: 2 });
      open(store, { id: 'a' });
      open(store, { id: 'b' });
      open(store, { id: 'a' });
      expect(ids(store.windows).sort()).toEqual(['a', 'b']);
    });
  });

  describe('focus and stacking', () => {
    it('W-30: focusing raises an open window, and ignores a minimized one', () => {
      const store = createStore();
      open(store, { id: 'a' });
      open(store, { id: 'b' });

      expect(store.focus('a')).toBeTrue();
      expect(store.windows.at(-1)?.id).toBe('a');

      store.minimize('b');
      expect(store.focus('b')).toBeFalse();
      expect(store.get('b')?.state).toBe('minimized');
    });

    it('W-31: the focused window is the open window on top', () => {
      const store = createStore();
      open(store, { id: 'a' });
      open(store, { id: 'b' });
      store.minimize('b');
      expect(store.focused?.id).toBe('a');
      store.minimize('a');
      expect(store.focused).toBeNull();
    });

    it('W-32: closing or minimizing the top window hands focus to the next open one', () => {
      const store = createStore();
      open(store, { id: 'a' });
      open(store, { id: 'b' });
      open(store, { id: 'c' });

      store.close('c');
      expect(store.focused?.id).toBe('b');

      store.minimize('b');
      expect(store.focused?.id).toBe('a');
    });

    it('W-33: stacking is the list order, and focusing the top window changes nothing', () => {
      const store = createStore();
      open(store, { id: 'a' });
      open(store, { id: 'b' });
      store.focus('a');
      expect(ids(store.windows)).toEqual(['b', 'a']);

      const before = store.windows;
      let notified = 0;
      store.subscribe(() => notified++);
      for (let index = 0; index < 100; index++) {
        expect(store.focus('a')).toBeFalse();
      }
      expect(store.windows).toBe(before);
      expect(notified).toBe(0);
    });
  });

  describe('moving', () => {
    it('W-41: a position is limited to the boundary', () => {
      const store = createStore();
      const record = open(store, { size: { width: 400, height: 300 } });

      store.setPosition(record.id, { x: -50, y: -50 });
      expect(store.get(record.id)?.position).toEqual({ x: 0, y: 0 });

      store.setPosition(record.id, { x: 5000, y: 5000 });
      expect(store.get(record.id)?.position).toEqual({ x: 600, y: 500 });
    });

    it('W-43: a smaller boundary pulls every window back, keeping its top-left corner reachable', () => {
      const store = createStore();
      const far = open(store, { position: { x: 600, y: 500 } });
      const big = open(store, { position: { x: 300, y: 200 }, size: { width: 700, height: 500 } });
      const hidden = open(store, { position: { x: 550, y: 450 } });
      store.minimize(hidden.id);

      store.setBounds({ width: 500, height: 400 });

      expect(store.get(far.id)?.position).toEqual({ x: 100, y: 100 });
      // Larger than the boundary: anchored at the origin, so the drag handle stays visible.
      expect(store.get(big.id)?.position).toEqual({ x: 0, y: 0 });
      expect(store.get(big.id)?.size).toEqual({ width: 700, height: 500 });
      // Minimized windows are limited too, so they come back inside when restored.
      expect(store.get(hidden.id)?.position).toEqual({ x: 100, y: 100 });
    });

    it('W-46: a window can be opened as not movable', () => {
      const store = createStore();
      expect(open(store, { movable: false }).movable).toBeFalse();
      expect(open(store).movable).toBeTrue();
      expect(open(createStore({ movable: false })).movable).toBeFalse();
    });

    it('W-93: reserved insets shrink the area windows may enter', () => {
      const store = createStore();
      store.setBounds({ width: 1000, height: 800 }, { top: 50, right: 20, bottom: 30, left: 100 });
      expect(store.area).toEqual({ x: 100, y: 50, width: 880, height: 720 });

      const record = open(store, { position: { x: 0, y: 0 } });
      expect(record.position).toEqual({ x: 100, y: 50 });

      store.setPosition(record.id, { x: 5000, y: 5000 });
      expect(store.get(record.id)?.position).toEqual({ x: 580, y: 470 });
    });
  });

  describe('resizing', () => {
    it('W-51: size is limited by minimum and maximum, per window when given', () => {
      const store = createStore();
      const record = open(store, {
        position: { x: 0, y: 0 },
        maxSize: { width: 500, height: 400 },
      });

      store.setSize(record.id, { width: 10, height: 10 });
      expect(store.get(record.id)?.size).toEqual({ width: 200, height: 150 });

      store.setSize(record.id, { width: 900, height: 900 });
      expect(store.get(record.id)?.size).toEqual({ width: 500, height: 400 });

      const own = open(store, { minSize: { width: 320, height: 240 } });
      store.setSize(own.id, { width: 1, height: 1 });
      expect(store.get(own.id)?.size).toEqual({ width: 320, height: 240 });
    });

    it('W-51: the maximum defaults to the size of the boundary', () => {
      const store = createStore();
      const record = open(store, { position: { x: 0, y: 0 } });
      store.setSize(record.id, { width: 5000, height: 5000 });
      expect(store.get(record.id)?.size).toEqual({ width: 1000, height: 800 });
    });

    it('W-52: a resized window never leaves the boundary', () => {
      const store = createStore();
      const record = open(store, { position: { x: 700, y: 600 }, size: { width: 300, height: 200 } });
      store.setRect(record.id, { x: 700, y: 600, width: 600, height: 500 });
      const next = store.get(record.id)!;
      expect(next.position.x + next.size.width).toBeLessThanOrEqual(1000);
      expect(next.position.y + next.size.height).toBeLessThanOrEqual(800);
    });

    it('W-56: a window can be opened as not resizable', () => {
      const store = createStore();
      expect(open(store, { resizable: false }).resizable).toBeFalse();
      expect(open(store).resizable).toBeTrue();
    });
  });

  describe('pinning', () => {
    it('W-60: a pinned window cannot be closed', async () => {
      const store = createStore();
      const record = open(store, { pinned: true });
      expect(store.close(record.id)).toBeFalse();
      expect(await store.requestClose(record.id)).toBeFalse();
      expect(store.get(record.id)).toBeDefined();
    });

    it('W-61: pinning does not affect minimizing or resizing', () => {
      const store = createStore();
      const record = open(store, { pinned: true, position: { x: 0, y: 0 } });
      expect(store.setSize(record.id, { width: 500, height: 400 })).toBeTrue();
      expect(store.minimize(record.id)).toBeTrue();
      expect(store.get(record.id)?.state).toBe('minimized');
    });

    it('W-62: a close request on a pinned window reports that nothing was closed', async () => {
      const store = createStore();
      const record = open(store);
      store.setPinned(record.id, true);
      expect(await store.requestClose(record.id, 'result')).toBeFalse();

      store.setPinned(record.id, false);
      expect(await store.requestClose(record.id, 'result')).toBeTrue();
    });
  });

  describe('minimizing', () => {
    it('W-70: minimizing keeps the record, including its content and data', () => {
      const store = createStore();
      const record = open(store, { content: 'kept', data: { draft: 'text' } });
      store.minimize(record.id);
      const minimized = store.get(record.id)!;
      expect(minimized.content).toBe('kept');
      expect(minimized.data).toBe(record.data);
    });

    it('W-72: restoring brings the window back on top with the same position and size', () => {
      const store = createStore();
      const record = open(store, { position: { x: 120, y: 90 }, size: { width: 320, height: 260 } });
      open(store);
      store.minimize(record.id);

      store.restore(record.id);

      const restored = store.get(record.id)!;
      expect(restored.state).toBe('open');
      expect(store.windows.at(-1)).toBe(restored);
      expect(restored.position).toEqual({ x: 120, y: 90 });
      expect(restored.size).toEqual({ width: 320, height: 260 });
    });

    it('W-84: minimizeAll minimizes every open window', () => {
      const store = createStore();
      open(store, { id: 'a' });
      open(store, { id: 'b', pinned: true });
      store.minimizeAll();
      expect(store.openWindows.length).toBe(0);
      expect(ids(store.minimizedWindows)).toEqual(['a', 'b']);
    });
  });

  describe('closing', () => {
    it('W-80: closing passes a result to the closed notification', async () => {
      const store = createStore();
      const record = open(store);
      const events: unknown[] = [];
      store.onClosed((event) => events.push([event.record.id, event.result, event.reason]));

      expect(await store.requestClose(record.id, { saved: true })).toBeTrue();

      expect(events).toEqual([[record.id, { saved: true }, 'close']]);
    });

    it('W-81: a close guard that refuses keeps the window open', async () => {
      const store = createStore();
      const record = open(store);
      let allow = false;
      const remove = store.addCloseGuard(record.id, () => allow);
      store.addCloseGuard(record.id, async () => true);

      expect(await store.requestClose(record.id)).toBeFalse();
      expect(store.get(record.id)).toBeDefined();

      allow = true;
      expect(await store.requestClose(record.id)).toBeTrue();

      const second = open(store);
      const removeSecond = store.addCloseGuard(second.id, () => false);
      removeSecond();
      remove();
      expect(await store.requestClose(second.id)).toBeTrue();
    });

    it('W-81: a guard that throws counts as a refusal', async () => {
      const store = createStore();
      const record = open(store);
      store.addCloseGuard(record.id, () => Promise.reject(new Error('nope')));
      expect(await store.requestClose(record.id)).toBeFalse();
    });

    it('W-82: closeAll closes only the windows that are not pinned', async () => {
      const store = createStore();
      open(store, { id: 'a' });
      open(store, { id: 'b', pinned: true });
      open(store, { id: 'c' });
      store.minimize('c');

      expect(await store.closeAll()).toBe(2);
      expect(ids(store.windows)).toEqual(['b']);
    });

    it('W-83: forceCloseAll closes pinned and minimized windows and skips the guards', () => {
      const store = createStore();
      const guard = jasmine.createSpy('guard').and.returnValue(false);
      open(store, { id: 'a' });
      open(store, { id: 'b', pinned: true });
      open(store, { id: 'c' });
      store.minimize('c');
      store.addCloseGuard('a', guard);

      store.forceCloseAll();

      expect(store.windows.length).toBe(0);
      expect(guard).not.toHaveBeenCalled();
    });
  });

  describe('placement', () => {
    it('W-100: a strategy receives size, boundary, insets and the existing windows', () => {
      const placement = jasmine.createSpy('placement').and.returnValue({ x: 300, y: 200 });
      const store = createStore({ placement });
      store.setBounds({ width: 1000, height: 800 }, { top: 40, right: 0, bottom: 0, left: 0 });
      const first = open(store, { position: { x: 0, y: 40 } });

      const record = open(store, { size: { width: 320, height: 240 } });

      expect(record.position).toEqual({ x: 300, y: 200 });
      expect(placement).toHaveBeenCalledOnceWith({
        size: { width: 320, height: 240 },
        bounds: { width: 1000, height: 800 },
        insets: { top: 40, right: 0, bottom: 0, left: 0 },
        area: { x: 0, y: 40, width: 1000, height: 760 },
        windows: [first],
      });
    });

    it('W-101: cascade, center and edge placement are built in', () => {
      const size = { width: 400, height: 300 };
      expect(open(createStore({ placement: cascadePlacement() }), { size }).position).toEqual({
        x: 24,
        y: 24,
      });
      expect(open(createStore({ placement: centerPlacement() }), { size }).position).toEqual({
        x: 300,
        y: 250,
      });
      expect(
        open(createStore({ placement: edgePlacement({ edge: 'right', margin: 20 }) }), { size })
          .position,
      ).toEqual({ x: 580, y: 250 });
      expect(
        open(
          createStore({ placement: edgePlacement({ edge: 'bottom', margin: 10, align: 'start' }) }),
          { size },
        ).position,
      ).toEqual({ x: 10, y: 490 });
    });

    it('W-102: a custom strategy can be given per store and per window', () => {
      const store = createStore({ placement: () => ({ x: 111, y: 111 }) });
      expect(open(store).position).toEqual({ x: 111, y: 111 });
      expect(open(store, { placement: () => ({ x: 222, y: 222 }) }).position).toEqual({
        x: 222,
        y: 222,
      });
    });

    it('W-103: whatever a strategy returns is limited to the boundary', () => {
      const store = createStore({ placement: () => ({ x: 99999, y: -99999 }) });
      expect(open(store).position).toEqual({ x: 600, y: 0 });
    });
  });

  describe('opening before the boundary is known', () => {
    const LARGE = { width: 1920, height: 1080 };

    it('W-19: center placement is decided again once the boundary is known', () => {
      const store = createUnmeasuredStore({ placement: centerPlacement() });
      const record = open(store, { id: 'a' });
      // Provisional: the strategy worked with made-up bounds of 1024 x 768.
      expect(record.position).toEqual({ x: 312, y: 234 });

      store.setBounds(LARGE);
      expect(store.get('a')!.position).toEqual({ x: 760, y: 390 });
    });

    it('W-19: edge placement is decided again once the boundary is known', () => {
      const store = createUnmeasuredStore({ placement: edgePlacement({ edge: 'right' }) });
      expect(open(store, { id: 'a' }).position).toEqual({ x: 608, y: 234 });

      store.setBounds(LARGE);
      expect(store.get('a')!.position).toEqual({ x: 1504, y: 390 });
    });

    it('W-19: the size is limited to the boundary once it is known', () => {
      const store = createUnmeasuredStore({ placement: centerPlacement() });
      const record = open(store, { id: 'a', size: { width: 900, height: 700 } });
      expect(record.size).toEqual({ width: 900, height: 700 });

      store.setBounds({ width: 600, height: 400 });
      expect(store.get('a')!.size).toEqual({ width: 600, height: 400 });
      expect(store.get('a')!.position).toEqual({ x: 0, y: 0 });
    });

    it('W-19: the strategy sees the real boundary, insets and area', () => {
      const placement = jasmine.createSpy('placement').and.returnValue({ x: 150, y: 90 });
      const store = createUnmeasuredStore({ placement });
      open(store, { id: 'a', size: { width: 320, height: 240 } });
      expect(placement.calls.mostRecent().args[0].bounds).toEqual({ width: 1024, height: 768 });
      placement.calls.reset();

      const insets = { top: 40, right: 0, bottom: 0, left: 100 };
      store.setBounds(LARGE, insets);
      expect(placement).toHaveBeenCalledOnceWith({
        size: { width: 320, height: 240 },
        bounds: LARGE,
        insets,
        area: { x: 100, y: 40, width: 1820, height: 1040 },
        windows: [],
      });
      expect(store.get('a')!.position).toEqual({ x: 150, y: 90 });
    });

    it('W-19: several windows are placed in opening order, each seeing the ones before it', () => {
      const seen: string[][] = [];
      const store = createUnmeasuredStore({
        placement: ({ windows }) => {
          seen.push(ids(windows));
          return { x: 100 * windows.length, y: 0 };
        },
      });
      open(store, { id: 'a' });
      open(store, { id: 'b' });
      open(store, { id: 'c' });
      // The stacking order differs from the opening order from here on.
      store.focus('a');
      expect(ids(store.windows)).toEqual(['b', 'c', 'a']);
      seen.length = 0;

      store.setBounds(LARGE);

      expect(seen).toEqual([[], ['a'], ['b', 'a']]);
      expect(store.get('a')!.position).toEqual({ x: 0, y: 0 });
      expect(store.get('b')!.position).toEqual({ x: 100, y: 0 });
      expect(store.get('c')!.position).toEqual({ x: 200, y: 0 });
      expect(ids(store.windows)).toEqual(['b', 'c', 'a']);
    });

    it('W-19: the cascade continues in opening order with the real area', () => {
      const store = createUnmeasuredStore({ placement: cascadePlacement() });
      open(store, { id: 'a' });
      open(store, { id: 'b' });
      open(store, { id: 'c' });

      store.setBounds(LARGE, { top: 40, right: 0, bottom: 0, left: 100 });
      expect(store.get('a')!.position).toEqual({ x: 124, y: 64 });
      expect(store.get('b')!.position).toEqual({ x: 152, y: 92 });
      expect(store.get('c')!.position).toEqual({ x: 180, y: 120 });
    });

    it('W-19, W-123: what a strategy sees while windows are placed again is frozen', () => {
      const contexts: Parameters<MkiWindowStoreConfig['placement']>[0][] = [];
      const store = createUnmeasuredStore({
        placement: (context) => {
          contexts.push(context);
          return { x: 10 * context.windows.length, y: 0 };
        },
      });
      open(store, { id: 'a' });
      open(store, { id: 'b' });
      contexts.length = 0;

      store.setBounds(LARGE);
      expect(contexts.length).toBe(2);
      for (const context of contexts) {
        expect(Object.isFrozen(context)).toBeTrue();
        expect(Object.isFrozen(context.windows)).toBeTrue();
        expect(context.windows.every((record) => Object.isFrozen(record))).toBeTrue();
      }
      // The second window sees the first one where it was just placed.
      expect(contexts[1].windows[0]).toBe(store.get('a')!);
    });

    it('W-19: a given position is kept, and size and position are limited to the boundary', () => {
      const placement = jasmine.createSpy('placement').and.returnValue({ x: 0, y: 0 });
      const store = createUnmeasuredStore({ placement });
      open(store, { id: 'kept', position: { x: 40, y: 30 } });
      open(store, {
        id: 'huge',
        position: { x: 5000, y: 5000 },
        size: { width: 900, height: 700 },
      });
      expect(store.get('huge')!.position).toEqual({ x: 5000, y: 5000 });

      store.setBounds({ width: 600, height: 400 });
      expect(placement).not.toHaveBeenCalled();
      expect(store.get('kept')!.position).toEqual({ x: 40, y: 30 });
      expect(store.get('kept')!.size).toEqual({ width: 400, height: 300 });
      // Both limits apply: the size first, then the position for that size.
      expect(store.get('huge')!.size).toEqual({ width: 600, height: 400 });
      expect(store.get('huge')!.position).toEqual({ x: 0, y: 0 });
    });

    it('W-19: a window moved before the boundary is known keeps that position', () => {
      const store = createUnmeasuredStore({ placement: centerPlacement() });
      open(store, { id: 'moved' });
      open(store, { id: 'rect', size: { width: 900, height: 700 } });
      store.setPosition('moved', { x: 10, y: 20 });
      store.setRect('rect', { x: 50, y: 60, width: 900, height: 700 });

      store.setBounds({ width: 800, height: 600 });
      expect(store.get('moved')!.position).toEqual({ x: 10, y: 20 });
      // Kept, but limited: 900 x 700 does not fit into 800 x 600.
      expect(store.get('rect')!.size).toEqual({ width: 800, height: 600 });
      expect(store.get('rect')!.position).toEqual({ x: 0, y: 0 });
    });

    it('W-19: a window resized before the boundary is known is still placed by its strategy', () => {
      const store = createUnmeasuredStore({ placement: centerPlacement() });
      open(store, { id: 'a' });
      store.setSize('a', { width: 600, height: 500 });

      store.setBounds(LARGE);
      expect(store.get('a')!.size).toEqual({ width: 600, height: 500 });
      expect(store.get('a')!.position).toEqual({ x: 660, y: 290 });
    });

    it('W-19: a minimized window is placed as well', () => {
      const store = createUnmeasuredStore({ placement: centerPlacement() });
      open(store, { id: 'a' });
      store.minimize('a');

      store.setBounds(LARGE);
      expect(store.get('a')!.state).toBe('minimized');
      expect(store.get('a')!.position).toEqual({ x: 760, y: 390 });
    });

    it('W-19: a window that is closed or evicted before the boundary is known is forgotten', () => {
      const placement = jasmine.createSpy('placement').and.returnValue({ x: 5, y: 5 });
      const store = createUnmeasuredStore({ placement, maxWindows: 2 });
      open(store, { id: 'closed' });
      open(store, { id: 'evicted' });
      store.close('closed');
      open(store, { id: 'b' });
      open(store, { id: 'c' });
      expect(ids(store.windows)).toEqual(['b', 'c']);
      placement.calls.reset();

      store.setBounds(LARGE);
      expect(placement).toHaveBeenCalledTimes(2);
      expect(ids(store.windows)).toEqual(['b', 'c']);
    });

    it('W-19: listeners are told once, and only when something changed', () => {
      const store = createUnmeasuredStore({ placement: centerPlacement() });
      open(store, { id: 'a' });
      open(store, { id: 'b', position: { x: 40, y: 30 } });
      const listener = jasmine.createSpy('listener');
      store.subscribe(listener);

      store.setBounds(LARGE);
      expect(listener).toHaveBeenCalledTimes(1);
      // The boundary is known now: reporting it again places nothing again.
      store.setPosition('a', { x: 1, y: 2 });
      listener.calls.reset();
      store.setBounds(LARGE);
      expect(listener).not.toHaveBeenCalled();
      expect(store.get('a')!.position).toEqual({ x: 1, y: 2 });
    });

    it('W-19: a window opened while the boundary is known is not placed again', () => {
      const placement = jasmine.createSpy('placement').and.returnValue({ x: 300, y: 250 });
      const store = createStore({ placement });
      open(store, { id: 'a' });
      placement.calls.reset();

      store.setBounds(LARGE);
      expect(placement).not.toHaveBeenCalled();
      expect(store.get('a')!.position).toEqual({ x: 300, y: 250 });
    });

    it('W-19: a boundary without a size is not known yet', () => {
      const store = createUnmeasuredStore({ placement: centerPlacement() });
      // A host layer that is not laid out reports an empty boundary.
      store.setBounds({ width: 0, height: 0 });
      expect(store.area).toBeNull();
      const record = open(store, { id: 'a' });
      // Not squeezed into nothing: the size stays, the position is provisional.
      expect(record.size).toEqual({ width: 400, height: 300 });
      expect(record.position).toEqual({ x: 312, y: 234 });

      store.setBounds(LARGE);
      expect(store.get('a')!.position).toEqual({ x: 760, y: 390 });
    });

    it('W-19, W-43: a boundary that loses its size leaves the windows where they are', () => {
      const store = createStore({ placement: centerPlacement() });
      open(store, { id: 'a', position: { x: 300, y: 200 } });

      store.setBounds({ width: 0, height: 0 });
      expect(store.get('a')!.position).toEqual({ x: 300, y: 200 });
      // Opened while the layer is not laid out: placed when it is again.
      open(store, { id: 'b' });

      store.setBounds({ width: 1000, height: 800 });
      expect(store.get('a')!.position).toEqual({ x: 300, y: 200 });
      expect(store.get('b')!.position).toEqual({ x: 300, y: 250 });
    });
  });
});

describe('MkiWindowStore snapshots', () => {
  it('W-123: freezes the list, the records and their geometry', () => {
    const store = createStore();
    open(store, { id: 'a' });
    const record = store.get('a')!;

    expect(Object.isFrozen(store.windows)).toBeTrue();
    expect(Object.isFrozen(store.openWindows)).toBeTrue();
    expect(Object.isFrozen(record)).toBeTrue();
    expect(Object.isFrozen(record.position)).toBeTrue();
    expect(Object.isFrozen(record.size)).toBeTrue();
    expect(Object.isFrozen(record.minSize)).toBeTrue();
    expect(Object.isFrozen(record.resizeEdges)).toBeTrue();
    expect(Object.isFrozen(store.area)).toBeTrue();
  });

  it('W-122, W-123: copies objects from the caller instead of freezing them', () => {
    const store = createStore();
    const size = { width: 300, height: 200 };
    const position = { x: 10, y: 20 };
    const edges: ('e' | 's')[] = ['e', 's'];
    const data = { text: 'hello' };
    open(store, { id: 'a', size, position, resizeEdges: edges, data });
    store.setPosition('a', { x: 40, y: 50 });

    expect(Object.isFrozen(size)).toBeFalse();
    expect(Object.isFrozen(position)).toBeFalse();
    expect(Object.isFrozen(edges)).toBeFalse();
    // Data belongs to the content and is passed through untouched.
    expect(Object.isFrozen(data)).toBeFalse();
    expect(store.get('a')!.data).toBe(data);
  });

  it('W-123: hands frozen snapshots to the placement strategy', () => {
    let seen: Parameters<MkiWindowStoreConfig['placement']>[0] | undefined;
    const store = createStore({
      placement: (context) => {
        seen = context;
        return { x: 0, y: 0 };
      },
    });
    open(store, { id: 'a' });
    open(store, { id: 'b' });

    expect(seen).toBeDefined();
    expect(Object.isFrozen(seen)).toBeTrue();
    expect(Object.isFrozen(seen!.windows)).toBeTrue();
    expect(Object.isFrozen(seen!.windows[0])).toBeTrue();
    expect(Object.isFrozen(seen!.size)).toBeTrue();
    expect(Object.isFrozen(seen!.area)).toBeTrue();
    expect(Object.isFrozen(seen!.bounds)).toBeTrue();
    expect(Object.isFrozen(seen!.insets)).toBeTrue();
    expect(() => {
      (seen!.windows as MkiWindowRecord[]).pop();
    }).toThrowError(TypeError);
  });

  it('W-123: hands a frozen snapshot to the eviction strategy, which cannot change the state', () => {
    const store = createStore({
      maxWindows: 1,
      evictionStrategy: (context) => {
        expect(Object.isFrozen(context)).toBeTrue();
        expect(Object.isFrozen(context.windows)).toBeTrue();
        expect(() => {
          (context.windows[0] as { title: string }).title = 'changed';
        }).toThrowError(TypeError);
        return { action: 'reject' };
      },
    });
    open(store, { id: 'a', title: 'A' });

    expect(store.open({ content: 'content', id: 'b' }).status).toBe('rejected');
    expect(store.get('a')!.title).toBe('A');
  });
});
