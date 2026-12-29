import type { ServerResponse } from 'node:http';

/** Keeps a line open to every screen that's watching, and tells them when a match changes. */
export class Live {
  readonly #screens = new Map<ServerResponse, string>();
  readonly #heartbeat = setInterval(() => this.send('beat', 0), 20_000).unref();

  add(screen: ServerResponse, device: string): void {
    screen.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    screen.write('retry: 3000\n\n');
    this.#screens.set(screen, device);
    screen.on('close', () => this.#screens.delete(screen));
  }

  send(event: string, data: unknown): void {
    this.#write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  /** Stops telling a device anything, because it was signed out. */
  drop(device: string): void {
    for (const [screen, owner] of this.#screens) {
      if (owner !== device) continue;
      this.#screens.delete(screen);
      screen.end();
    }
  }

  close(): void {
    clearInterval(this.#heartbeat);
    for (const screen of this.#screens.keys()) screen.end();
  }

  #write(text: string): void {
    for (const screen of this.#screens.keys()) screen.write(text);
  }
}
