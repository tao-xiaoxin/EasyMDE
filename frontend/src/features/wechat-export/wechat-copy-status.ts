import { useSyncExternalStore } from '@wordpress/element';

export type WechatCopyStatusSnapshot = Readonly<{
  copied: boolean;
  copiedRevision: number;
  pending: boolean;
  unavailable: boolean;
}>;

export type WechatCopyStatusStore = Readonly<{
  beginAttempt: () => number;
  clearCopied: (expectedRevision?: number) => void;
  getSnapshot: () => WechatCopyStatusSnapshot;
  markCopied: (attemptEpoch: number) => boolean;
  setPending: (pending: boolean) => void;
  setUnavailable: (unavailable: boolean) => void;
  subscribe: (listener: () => void) => () => void;
}>;

const INITIAL_SNAPSHOT: WechatCopyStatusSnapshot = Object.freeze({
  copied: false,
  copiedRevision: 0,
  pending: false,
  unavailable: false
});

export function createWechatCopyStatusStore(): WechatCopyStatusStore {
  let snapshot = INITIAL_SNAPSHOT;
  let feedbackEpoch = 0;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };

  return {
    beginAttempt: () => {
      feedbackEpoch += 1;
      if (snapshot.copied) {
        snapshot = Object.freeze({ ...snapshot, copied: false });
        notify();
      }
      return feedbackEpoch;
    },
    clearCopied: (expectedRevision) => {
      if (undefined !== expectedRevision) {
        if (!snapshot.copied || snapshot.copiedRevision !== expectedRevision) {
          return;
        }
        snapshot = Object.freeze({ ...snapshot, copied: false });
        notify();
        return;
      }
      feedbackEpoch += 1;
      if (!snapshot.copied) return;
      snapshot = Object.freeze({ ...snapshot, copied: false });
      notify();
    },
    getSnapshot: () => snapshot,
    markCopied: (attemptEpoch) => {
      if (attemptEpoch !== feedbackEpoch) return false;
      snapshot = Object.freeze({
        ...snapshot,
        copied: true,
        copiedRevision: snapshot.copiedRevision + 1
      });
      notify();
      return true;
    },
    setPending: (pending) => {
      if (snapshot.pending === pending) return;
      snapshot = Object.freeze({ ...snapshot, pending });
      notify();
    },
    setUnavailable: (unavailable) => {
      if (snapshot.unavailable === unavailable) return;
      snapshot = Object.freeze({ ...snapshot, unavailable });
      notify();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

export function useWechatCopyStatus(
  store: WechatCopyStatusStore
): WechatCopyStatusSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
