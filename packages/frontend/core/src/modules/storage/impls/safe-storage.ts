/**
 * localStorage holds about 5 MB, most of it todos. When it is full, every write
 * throws, and one such error took the whole page away. Here a refused value
 * counts until the app closes and is saved as soon as there is room again.
 */
export class SafeStorage {
  private readonly unsaved = new Map<string, string>();
  constructor(private readonly getStorage: () => Storage) {}

  private get storage() {
    return this.getStorage();
  }

  getItem(key: string): string | null {
    return this.unsaved.get(key) ?? this.storage.getItem(key);
  }

  setItem(key: string, value: string) {
    this.unsaved.set(key, value);
    let refusal: unknown;
    for (const [k, v] of this.unsaved) {
      try {
        this.storage.setItem(k, v);
        this.unsaved.delete(k);
      } catch (error) {
        refusal = error;
      }
    }
    if (this.unsaved.has(key)) tellOnce(refusal);
  }

  removeItem(key: string) {
    this.unsaved.delete(key);
    this.storage.removeItem(key);
  }

  keys(): string[] {
    const keys = new Set(this.unsaved.keys());
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key !== null) keys.add(key);
    }
    return [...keys];
  }
}

export const safeLocalStorage = new SafeStorage(() => localStorage);

let told = false;
function tellOnce(error: unknown) {
  if (told) return;
  told = true;
  console.error('The storage of this app is full', error);
  import('@affine/component')
    .then(({ notify }) =>
      notify.warning({
        title: 'The storage for settings is full',
        message:
          'Your notes are safe, but changed settings last only until Atlas closes. Delete old todos or their pictures to make room.',
      })
    )
    .catch(console.error);
}
