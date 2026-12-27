import fs from 'node:fs';
import path from 'node:path';

import type { Memento } from '@toeverything/infra';
import {
  backoffRetry,
  effect,
  exhaustMapWithTrailing,
  fromPromise,
} from '@toeverything/infra';
import { debounceTime, Observable, timeout } from 'rxjs';

import { logger } from '../logger';

export class PersistentJSONFileStorage implements Memento {
  data: Record<string, any> = {};
  subscriptions: Map<string, Set<(p: any) => void>> = new Map();
  subscriptionAll: Set<(p: Record<string, any>) => void> = new Set();

  /** The file could not be read. The next save would replace it, so it was moved to `keptAs`. */
  unreadable?: { error: unknown; keptAs: string };

  constructor(readonly filepath: string) {
    try {
      const data = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('The file does not hold a JSON object');
      }
      this.data = data;
    } catch (err) {
      // ignore ENOENT error
      if (
        !(
          err &&
          typeof err === 'object' &&
          'code' in err &&
          err.code === 'ENOENT'
        )
      ) {
        logger.error('failed to load file', err);
        const keptAs = `${filepath}.broken-${Date.now()}`;
        try {
          fs.renameSync(filepath, keptAs);
          this.unreadable = { error: err, keptAs };
        } catch (renameError) {
          logger.error('failed to keep the unreadable file', renameError);
        }
      }
    }
  }

  get<T>(key: string): T | undefined {
    return this.data[key];
  }
  all(): Record<string, any> {
    return this.data;
  }
  watch<T>(key: string): Observable<T | undefined> {
    const subs = this.subscriptions.get(key) || new Set();
    this.subscriptions.set(key, subs);
    return new Observable<T | undefined>(subscriber => {
      const sub = (p: any) => subscriber.next(p);
      subs.add(sub);
      return () => {
        subs.delete(sub);
      };
    });
  }
  watchAll(): Observable<Record<string, unknown | undefined>> {
    return new Observable<Record<string, unknown | undefined>>(subscriber => {
      const sub = (p: Record<string, unknown | undefined>) =>
        subscriber.next(p);
      this.subscriptionAll.add(sub);
      return () => {
        this.subscriptionAll.delete(sub);
      };
    });
  }
  set<T>(key: string, value: T): void {
    this.data[key] = value;
    const subs = this.subscriptions.get(key) || new Set();
    for (const sub of subs) {
      sub(value);
    }
    for (const sub of this.subscriptionAll) {
      sub({
        [key]: this.data[key],
      });
    }
    this.markDirtyAndSave();
  }

  del(key: string): void {
    delete this.data[key];
    const subs = this.subscriptions.get(key) || new Set();
    for (const sub of subs) {
      sub(undefined);
    }
    for (const sub of this.subscriptionAll) {
      sub({
        [key]: undefined,
      });
    }
    this.markDirtyAndSave();
  }
  clear(): void {
    const oldData = this.data;
    this.data = {};
    for (const [_, subs] of this.subscriptions) {
      for (const sub of subs) {
        sub(undefined);
      }
    }
    for (const sub of this.subscriptionAll) {
      sub(
        Object.fromEntries(
          Object.entries(oldData).map(([key]) => [key, undefined])
        )
      );
    }
    this.markDirtyAndSave();
  }

  keys(): string[] {
    return Object.keys(this.data);
  }

  /** Counts changes; everything up to `savedRevision` is on disk. */
  private revision = 0;
  private savedRevision = 0;
  private saveCount = 0;

  save = effect(
    debounceTime(1000),
    exhaustMapWithTrailing(() => {
      return fromPromise(async () => {
        const revision = this.revision;
        // Every write has its own file, so no other write can end up in it.
        const tmp = `${this.filepath}.${++this.saveCount}.tmp`;
        try {
          await fs.promises.mkdir(path.dirname(this.filepath), {
            recursive: true,
          });
          await fs.promises.writeFile(
            tmp,
            JSON.stringify(this.data, null, 2),
            'utf-8'
          );
          if (revision < this.savedRevision) {
            // The app quit meanwhile and flushSync() wrote newer values.
            await fs.promises.rm(tmp, { force: true });
            return;
          }
          // Sync, so that flushSync() cannot run between check and rename.
          fs.renameSync(tmp, this.filepath);
          this.savedRevision = revision;
        } catch (err) {
          logger.error(`failed to save file, ${this.filepath}`, err);
        }
      }).pipe(
        timeout(5000),
        backoffRetry({
          count: Infinity,
        })
      );
    })
  );

  private markDirtyAndSave() {
    this.revision++;
    this.save();
  }

  flushSync() {
    if (this.revision === this.savedRevision) return;
    try {
      fs.mkdirSync(path.dirname(this.filepath), { recursive: true });
      const tmp = `${this.filepath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filepath);
      this.savedRevision = this.revision;
    } catch (err) {
      logger.error(`failed to flush file, ${this.filepath}`, err);
    }
  }

  dispose() {
    this.flushSync();
    this.save.unsubscribe();
  }
}
