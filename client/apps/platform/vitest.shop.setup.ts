// The shop vitest environment exposes no `localStorage` global (probed:
// `typeof globalThis.localStorage === 'undefined'`), so any suite that touches
// it — ProcurementContext, ShopClient personalization — crashes with
// "Cannot read properties of undefined (reading 'clear')". jsdom in this
// install does not provide it, so we polyfill a minimal in-memory Storage.
// Real-browser behaviour is unaffected; this only restores the test surface.
class InMemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

if (typeof globalThis.localStorage === 'undefined') {
  const storage = new InMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    writable: true,
    value: new InMemoryStorage(),
  });
}

// Module marker: keeps the ambient Storage polyfill out of the global
// TS scope (a second setup file declares the same helper class).
export {};
