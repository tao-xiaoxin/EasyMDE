import { describe, expect, it, vi } from 'vitest';

import { createWechatCopyStatusStore } from './wechat-copy-status';

describe('createWechatCopyStatusStore', () => {
  it('tracks copied state and increments copiedRevision for current attempts', () => {
    const store = createWechatCopyStatusStore();
    const listener = vi.fn();
    store.subscribe(listener);

    const firstAttempt = store.beginAttempt();
    expect(store.getSnapshot()).toEqual({
      copied: false,
      copiedRevision: 0,
      pending: false,
      unavailable: false
    });
    expect(listener).not.toHaveBeenCalled();

    expect(store.markCopied(firstAttempt)).toBe(true);
    expect(store.getSnapshot()).toEqual({
      copied: true,
      copiedRevision: 1,
      pending: false,
      unavailable: false
    });
    expect(listener).toHaveBeenCalledTimes(1);

    const secondAttempt = store.beginAttempt();
    expect(store.getSnapshot().copied).toBe(false);
    expect(store.markCopied(secondAttempt)).toBe(true);
    expect(store.getSnapshot().copiedRevision).toBe(2);
  });

  it('invalidates active attempt epochs when clearCopied runs unconditionally', () => {
    const store = createWechatCopyStatusStore();
    const attempt = store.beginAttempt();

    store.clearCopied();

    expect(store.markCopied(attempt)).toBe(false);
    expect(store.getSnapshot()).toEqual({
      copied: false,
      copiedRevision: 0,
      pending: false,
      unavailable: false
    });
  });

  it('scopes revision-guarded clearCopied to the matching copied revision without invalidating newer attempts', () => {
    const store = createWechatCopyStatusStore();

    const firstAttempt = store.beginAttempt();
    expect(store.markCopied(firstAttempt)).toBe(true);
    const firstRevision = store.getSnapshot().copiedRevision;

    const secondAttempt = store.beginAttempt();
    store.clearCopied(firstRevision);
    expect(store.markCopied(secondAttempt)).toBe(true);
    expect(store.getSnapshot().copied).toBe(true);

    store.clearCopied(firstRevision);
    expect(store.getSnapshot().copied).toBe(true);

    store.clearCopied(store.getSnapshot().copiedRevision);
    expect(store.getSnapshot().copied).toBe(false);
  });

  it('notifies subscribers only when pending or unavailable actually changes', () => {
    const store = createWechatCopyStatusStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.setPending(false);
    store.setUnavailable(false);
    expect(listener).not.toHaveBeenCalled();

    store.setPending(true);
    store.setPending(true);
    store.setUnavailable(true);
    store.setUnavailable(true);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    store.setPending(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
