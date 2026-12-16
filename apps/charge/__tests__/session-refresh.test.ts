import { describe, expect, it, vi } from 'vitest';
import { refreshSession, type ExclusiveRunner, type SessionStore, type SessionTokens } from '../lib/session-refresh';

function sharedStorage(initial: SessionTokens) {
  let persisted = { ...initial };
  const tab = (): SessionStore & { memory: { token: string | null; refreshToken: string | null } } => {
    const memory: { token: string | null; refreshToken: string | null } = { ...persisted };
    return {
      memory,
      reload: () => {
        Object.assign(memory, persisted);
        return Promise.resolve();
      },
      current: () => ({ ...memory }),
      save: (tokens) => {
        persisted = { ...tokens };
        Object.assign(memory, tokens);
      },
    };
  };
  return { tab };
}

function serialRunner(): ExclusiveRunner {
  let queue: Promise<unknown> = Promise.resolve();
  return (task) => {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  };
}

describe('refreshSession', () => {
  it('rotates the refresh token once when two tabs hit a 401 at the same time', async () => {
    const storage = sharedStorage({ token: 'access-1', refreshToken: 'refresh-1' });
    const tabA = storage.tab();
    const tabB = storage.tab();
    const usedRefreshTokens: string[] = [];
    const exchange = vi.fn((refreshToken: string) => {
      usedRefreshTokens.push(refreshToken);
      return Promise.resolve({ token: 'access-2', refreshToken: 'refresh-2' });
    });
    const runExclusive = serialRunner();

    const results = await Promise.all([
      refreshSession('access-1', tabA, exchange, runExclusive),
      refreshSession('access-1', tabB, exchange, runExclusive),
    ]);

    expect(results).toEqual([true, true]);
    expect(usedRefreshTokens).toEqual(['refresh-1']);
    expect(tabA.memory.token).toBe('access-2');
    expect(tabB.memory).toEqual({ token: 'access-2', refreshToken: 'refresh-2' });
  });

  it('exchanges the refresh token when no other tab has refreshed', async () => {
    const tab = sharedStorage({ token: 'access-1', refreshToken: 'refresh-1' }).tab();
    const exchange = vi.fn().mockResolvedValue({ token: 'access-2', refreshToken: 'refresh-2' });

    await expect(refreshSession('access-1', tab, exchange, serialRunner())).resolves.toBe(true);
    expect(exchange).toHaveBeenCalledWith('refresh-1');
    expect(tab.memory.token).toBe('access-2');
  });

  it('reports failure when the server refuses the refresh token', async () => {
    const tab = sharedStorage({ token: 'access-1', refreshToken: 'refresh-1' }).tab();
    const exchange = vi.fn().mockResolvedValue(null);

    await expect(refreshSession('access-1', tab, exchange, serialRunner())).resolves.toBe(false);
    expect(tab.memory.token).toBe('access-1');
  });
});
