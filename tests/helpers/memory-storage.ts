import type { StorageLike } from "@/data/adapters/local-storage";

/** In-memory Storage with failure injection; several "tabs" can share one. */
export class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  /** Byte budget across all keys; exceeding it throws QuotaExceededError. */
  quota = Infinity;
  blocked = false;
  writes = 0;

  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    if (this.blocked) throw Object.assign(new Error("blocked"), { name: "SecurityError" });
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.blocked) throw Object.assign(new Error("blocked"), { name: "SecurityError" });
    const size = [...this.map.entries()].reduce((n, [kk, vv]) => n + (kk === k ? 0 : kk.length + vv.length), 0) + k.length + v.length;
    if (size > this.quota) throw Object.assign(new Error("quota"), { name: "QuotaExceededError", code: 22 });
    this.map.set(k, v);
    this.writes += 1;
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

/** One storage plus an event bus that delivers "storage" events to the other tabs only. */
export function sharedBrowser() {
  const storage = new MemoryStorage();
  const tabs: EventTarget[] = [];
  const tab = () => {
    const target = new EventTarget();
    tabs.push(target);
    return {
      env: { storage: () => storage, events: () => target },
      /** Simulates the browser notifying the other tabs after this tab wrote `key`. */
      broadcast(key: string) {
        for (const t of tabs) if (t !== target) t.dispatchEvent(Object.assign(new Event("storage"), { key }));
      },
    };
  };
  return { storage, tab };
}
