import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Minimal Worker stand-in. We only need the constructor to hand back an object
 * the bridge can attach handlers to and postMessage through.
 */
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  posted: unknown[] = [];

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(msg: unknown): void {
    this.posted.push(msg);
  }

  terminate(): void {
    // no-op
  }
}

vi.stubGlobal('Worker', FakeWorker);

const { SimWorkerBridge } = await import('../src/sim/workerBridge.ts');

/** Flushes the one microtask the bridge may queue after a handler fires. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * ErrorEvent is not a global in every Node runtime (GitHub Actions runners lack it),
 * so build one when the constructor exists and fall back to the shape the bridge reads.
 */
function makeErrorEvent(message: string): ErrorEvent {
  const Ctor = (globalThis as { ErrorEvent?: typeof ErrorEvent }).ErrorEvent;
  if (typeof Ctor === 'function') return new Ctor('error', { message });
  return { type: 'error', message } as unknown as ErrorEvent;
}

describe('SimWorkerBridge worker failure resilience', () => {
  beforeEach(() => {
    FakeWorker.instances.length = 0;
  });

  function makeBridge() {
    const bridge = new SimWorkerBridge();
    const worker = FakeWorker.instances[FakeWorker.instances.length - 1];
    return { bridge, worker };
  }

  /** init() starts in preload mode; step() is rejected until preload reports done. */
  function finishPreload(worker: FakeWorker) {
    worker.onmessage?.(
      new MessageEvent('message', {
        data: {
          type: 'load_progress',
          centerCx: 0,
          centerCy: 0,
          radius: 5,
          loaded: 121,
          total: 121,
          tile: { cx: 0, cy: 0, color: '#000000' },
          tiles: [],
          done: true,
        },
      })
    );
  }

  it('starts a step, refuses to overlap it, and clears the latch on a frame', () => {
    const { bridge, worker } = makeBridge();
    bridge.init(1, 2, true, 0, 0);
    finishPreload(worker);

    expect(bridge.step(0, 0, 0.5, 'clear')).toBe(true);
    // A second step while the first is in flight must be rejected, not queued.
    expect(bridge.step(0, 0, 0.5, 'clear')).toBe(false);
    expect(bridge.isStepInFlight()).toBe(true);

    worker.onmessage?.(
      new MessageEvent('message', {
        data: {
          type: 'frame',
          buffer: new ArrayBuffer(16),
          originX: 0,
          originY: 0,
          width: 2,
          height: 2,
          tick: 1,
          activeChunks: 1,
          tkCount: 0,
          tkX: 0,
          tkY: 0,
          tkCompressed: 0,
          events: [],
        },
      })
    );

    expect(bridge.isStepInFlight()).toBe(false);
    expect(bridge.getFatalError()).toBeNull();
  });

  it('clears the in-flight latch when the worker reports an error', () => {
    const { bridge, worker } = makeBridge();
    bridge.init(1, 2, true, 0, 0);
    finishPreload(worker);
    expect(bridge.step(0, 0, 0.5, 'clear')).toBe(true);

    // Without this handler an uncaught worker exception would freeze physics forever.
    worker.onerror?.(makeErrorEvent('sim blew up'));

    expect(bridge.isStepInFlight()).toBe(false);
    expect(bridge.getFatalError()).toBe('sim blew up');
  });

  it('clears the in-flight latch when a message fails to deserialize', () => {
    const { bridge, worker } = makeBridge();
    bridge.init(1, 2, true, 0, 0);
    finishPreload(worker);
    expect(bridge.step(0, 0, 0.5, 'clear')).toBe(true);

    worker.onmessageerror?.();

    expect(bridge.isStepInFlight()).toBe(false);
    expect(bridge.getFatalError()).toContain('deserialization');
  });

  it('accepts the next step after recovering from a worker error', async () => {
    const { bridge, worker } = makeBridge();
    bridge.init(1, 2, true, 0, 0);
    finishPreload(worker);
    bridge.step(0, 0, 0.5, 'clear');
    worker.onerror?.(makeErrorEvent('boom'));
    await settle();

    // Main loop must keep ticking rather than hanging on a latched flag.
    expect(bridge.step(0, 0, 0.5, 'clear')).toBe(true);
  });

  it('does not step while a preload is running', () => {
    const { bridge, worker } = makeBridge();
    bridge.init(1, 2, true, 0, 0);
    expect(bridge.isStepInFlight()).toBe(false);

    worker.onmessage?.(
      new MessageEvent('message', {
        data: {
          type: 'load_progress',
          centerCx: 0,
          centerCy: 0,
          radius: 5,
          loaded: 1,
          total: 121,
          tile: { cx: 0, cy: 0, color: '#000000' },
          tiles: [],
          done: false,
        },
      })
    );

    expect(bridge.step(0, 0, 0.5, 'clear')).toBe(false);
  });
});
