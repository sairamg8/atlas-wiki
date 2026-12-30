export interface Locker {
  lock(domain: string, resource: string): Promise<AsyncDisposable>;
}

export class SingletonLocker implements Locker {
  lockedResource = new Map<string, Lock>();
  constructor() {}

  async lock(domain: string, resource: string) {
    const key = `${domain}:${resource}`;
    let lock = this.lockedResource.get(key);

    if (!lock) {
      lock = new Lock();
      this.lockedResource.set(key, lock);
    }

    return lock.acquire();
  }
}

export class Lock {
  /** Ends when the last one in the queue lets go. */
  private last: Promise<void> = Promise.resolve();

  async acquire(): Promise<AsyncDisposable> {
    const previous = this.last;
    let release = () => {};
    this.last = new Promise(resolve => {
      release = resolve;
    });
    await previous;
    return {
      [Symbol.asyncDispose]: () => Promise.resolve(release()),
    };
  }
}
