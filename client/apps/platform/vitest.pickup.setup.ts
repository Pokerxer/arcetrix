// jsdom in this install exposes no `localStorage`/`sessionStorage` (see
// vitest.shop.setup.ts); fetchWithAuth reads them, so polyfill in memory.
class InMemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number { return this.map.size; }
  clear(): void { this.map.clear(); }
  getItem(key: string): string | null { return this.map.has(key) ? (this.map.get(key) as string) : null; }
  key(index: number): string | null { return Array.from(this.map.keys())[index] ?? null; }
  removeItem(key: string): void { this.map.delete(key); }
  setItem(key: string, value: string): void { this.map.set(key, String(value)); }
}

if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: new InMemoryStorage() });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, writable: true, value: new InMemoryStorage() });
}

export {};
