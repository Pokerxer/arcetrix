// The shipments vitest environment exposes no `localStorage` global (same
// jsdom breakage as the shop env — see vitest.shop.setup.ts). The order
// tracking and confirmation surfaces read `localStorage` for the guest order
// proof, so a minimal in-memory Storage polyfill restores the test surface.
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

export {};

// Module marker: keeps the ambient Storage polyfill out of the global
// TS scope (a second setup file declares the same helper class).
export {};
