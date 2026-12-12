export type AppEventMap = {
  'tx:added': { kind: 0 | 1; bucket: 0 | 1 };
  'tx:deleted': { id: number; bucket: 0 | 1 };
  'tx:restored': { id: number; bucket: 0 | 1 };
  'bucket:changed': { bucket: 0 | 1 };
  'budget:changed': { bucket: 0 | 1 };
  'data:restored': { count: number };
};

type Listener = (payload: unknown) => void;
const listeners = new Map<keyof AppEventMap, Set<Listener>>();

export const eventBus = {
  on<K extends keyof AppEventMap>(
    event: K,
    handler: (payload: AppEventMap[K]) => void
  ): () => void {
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    const wrapped: Listener = (p) => handler(p as AppEventMap[K]);
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  },

  emit<K extends keyof AppEventMap>(event: K, payload: AppEventMap[K]): void {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  },
};
