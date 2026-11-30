import { PassThrough } from 'node:stream';

export const ENABLE_MOUSE_REPORTING = '\x1b[?1000h\x1b[?1006h';
export const DISABLE_MOUSE_REPORTING = '\x1b[?1000l\x1b[?1006l';

// SGR modifier bitmask: Shift (4) | Meta/Alt (8) | Ctrl (16).
const SGR_MODIFIER_MASK = 4 | 8 | 16;
const SGR_COMPLETE_RE = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])/;
const SGR_PREFIX_RE = /^\x1b\[<[\d;]*$/;
const SGR_MALFORMED_RE = /^\x1b\[<[\d;]*/;

export type WheelDirection = 'up' | 'down';

export interface MouseWheelEvent {
  direction: WheelDirection;
  button: number;
  x: number;
  y: number;
}

export type WheelListener = (event: MouseWheelEvent) => void;

export interface SgrMouseFilter {
  push: (chunk: string) => void;
  flushPending: () => void;
  dispose: () => void;
}

/**
 * Buffers and strips SGR mouse sequences (\x1b[<btn;x;yM/m) before input reaches Ink.
 * Wheel press events (button 64/65 after masking Shift/Alt/Ctrl bits) invoke `onWheel`;
 * clicks, drags, releases, and unrecognized mouse sequences are silently dropped.
 */
export function createSgrMouseFilter(
  onCleanData: (text: string) => void,
  onWheel: WheelListener,
  pendingFlushMs = 35
): SgrMouseFilter {
  let buffer = '';
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flushPending = () => {
    clearTimer();
    if (!buffer) return;
    const leftover = buffer;
    buffer = '';
    // Incomplete SGR mouse packets (\x1b[<...) are always dropped, never leaked to input.
    if (leftover.startsWith('\x1b[<')) {
      return;
    }
    onCleanData(leftover);
  };

  const scheduleFlush = (delayMs: number) => {
    clearTimer();
    timer = setTimeout(flushPending, delayMs);
  };

  const push = (chunk: string) => {
    if (!chunk) return;
    clearTimer();
    buffer += chunk;

    let cleanOut = '';
    let i = 0;

    while (i < buffer.length) {
      const escIdx = buffer.indexOf('\x1b', i);
      if (escIdx === -1) {
        cleanOut += buffer.slice(i);
        i = buffer.length;
        break;
      }

      if (escIdx > i) {
        cleanOut += buffer.slice(i, escIdx);
      }

      const rest = buffer.slice(escIdx);

      // Potential split ESC prefix before '[<': hold briefly to reassemble split packets
      // without blocking lone Esc keypresses.
      if (rest === '\x1b' || rest === '\x1b[') {
        if (cleanOut) {
          onCleanData(cleanOut);
          cleanOut = '';
        }
        buffer = rest;
        scheduleFlush(pendingFlushMs);
        return;
      }

      if (rest.startsWith('\x1b[<')) {
        if (cleanOut) {
          onCleanData(cleanOut);
          cleanOut = '';
        }

        const complete = SGR_COMPLETE_RE.exec(rest);
        if (complete) {
          const rawBtn = Number(complete[1]);
          const x = Number(complete[2]);
          const y = Number(complete[3]);
          const action = complete[4];
          const baseBtn = rawBtn & ~SGR_MODIFIER_MASK;

          if (action === 'M' && (baseBtn === 64 || baseBtn === 65)) {
            onWheel({
              direction: baseBtn === 64 ? 'up' : 'down',
              button: baseBtn,
              x,
              y,
            });
          }

          i = escIdx + complete[0].length;
          continue;
        }

        if (SGR_PREFIX_RE.test(rest) && rest.length < 28) {
          buffer = rest;
          scheduleFlush(Math.max(40, pendingFlushMs * 3));
          return;
        }

        const malformed = SGR_MALFORMED_RE.exec(rest);
        i = escIdx + (malformed ? malformed[0].length : 3);
        continue;
      }

      // Not an SGR mouse sequence (e.g. \x1b[A, \x1b[Z, \x1ba) -> forward ESC immediately.
      cleanOut += '\x1b';
      i = escIdx + 1;
    }

    buffer = '';
    if (cleanOut) {
      onCleanData(cleanOut);
    }
  };

  const dispose = () => {
    clearTimer();
    buffer = '';
  };

  return { push, flushPending, dispose };
}

export interface MouseStdinController {
  stdin: NodeJS.ReadStream;
  setReportingEnabled: (enabled: boolean) => void;
  subscribeWheel: (listener: WheelListener) => () => void;
  isReportingEnabled: () => boolean;
  wasReportingUsed: () => boolean;
  dispose: () => void;
}

/**
 * Wraps a Node ReadStream for Ink 5 (which reads via 'readable' + read() + setRawMode)
 * so SGR wheel events are extracted before reaching useInput, while mouse reporting is
 * toggled cleanly and deduplicated across renders.
 */
export function createMouseStdinController(
  source: NodeJS.ReadStream,
  stdout: NodeJS.WriteStream,
  enabledByFlag: boolean
): MouseStdinController {
  const proxy = new PassThrough({ encoding: 'utf8' });
  const listeners = new Set<WheelListener>();
  let reportingActive = false;
  let reportingEverEnabled = false;
  let disposed = false;

  const canReport = enabledByFlag && Boolean(source.isTTY) && Boolean(stdout.isTTY);

  const filter = createSgrMouseFilter(
    (cleanText) => {
      if (!disposed && cleanText.length > 0) {
        proxy.write(cleanText);
      }
    },
    (event) => {
      if (disposed || !reportingActive) return;
      for (const listener of listeners) {
        listener(event);
      }
    }
  );

  const onSourceData = (chunk: Buffer | string) => {
    if (disposed) return;
    const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    filter.push(text);
  };

  if (typeof source.setEncoding === 'function') {
    source.setEncoding('utf8');
  }
  source.on('data', onSourceData);

  // Forward Ink 5's expected ReadStream TTY/event-loop interface onto the PassThrough.
  Object.defineProperty(proxy, 'isTTY', {
    get: () => source.isTTY,
    configurable: true,
    enumerable: true,
  });
  Object.defineProperty(proxy, 'isRaw', {
    get: () => source.isRaw,
    configurable: true,
    enumerable: true,
  });

  const ttyProxy = proxy as unknown as NodeJS.ReadStream;
  ttyProxy.setRawMode = (mode: boolean) => {
    if (typeof source.setRawMode === 'function') {
      source.setRawMode(mode);
    }
    return ttyProxy;
  };
  ttyProxy.ref = () => {
    if (typeof source.ref === 'function') {
      source.ref();
    }
    return ttyProxy;
  };
  ttyProxy.unref = () => {
    if (typeof source.unref === 'function') {
      source.unref();
    }
    return ttyProxy;
  };

  const setReportingEnabled = (enabled: boolean) => {
    if (disposed) return;
    if (enabled && !canReport) return;
    if (enabled === reportingActive) return;

    reportingActive = enabled;
    if (enabled) {
      reportingEverEnabled = true;
      stdout.write(ENABLE_MOUSE_REPORTING);
    } else {
      stdout.write(DISABLE_MOUSE_REPORTING);
    }
  };

  const subscribeWheel = (listener: WheelListener): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const dispose = () => {
    if (disposed) return;
    setReportingEnabled(false);
    disposed = true;
    filter.dispose();
    source.off('data', onSourceData);
    if (typeof source.pause === 'function') {
      source.pause();
    }
    proxy.destroy();
  };

  return {
    stdin: ttyProxy,
    setReportingEnabled,
    subscribeWheel,
    isReportingEnabled: () => reportingActive,
    wasReportingUsed: () => reportingEverEnabled,
    dispose,
  };
}
