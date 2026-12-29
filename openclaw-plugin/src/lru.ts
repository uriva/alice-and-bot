export type LruMap<K, V> = {
  get: (key: K) => V | undefined;
  set: (key: K, value: V) => void;
  has: (key: K) => boolean;
  delete: (key: K) => boolean;
  clear: () => void;
  size: () => number;
};

export const createLruMap = <K, V>(maxEntries = 1_000): LruMap<K, V> => {
  const limit = Math.max(1, Math.floor(maxEntries));
  const store = new Map<K, V>();

  return {
    get: (key: K) => {
      if (!store.has(key)) return undefined;
      const value = store.get(key) as V;
      store.delete(key);
      store.set(key, value);
      return value;
    },
    set: (key: K, value: V) => {
      if (store.has(key)) {
        store.delete(key);
      } else if (store.size >= limit) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
      store.set(key, value);
    },
    has: (key: K) => store.has(key),
    delete: (key: K) => store.delete(key),
    clear: () => store.clear(),
    size: () => store.size,
  };
};
