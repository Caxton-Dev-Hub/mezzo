export interface SessionTokens {
  token: string;
  refreshToken: string;
}

export interface SessionStore {
  reload: () => Promise<void>;
  current: () => { token: string | null; refreshToken: string | null };
  save: (tokens: SessionTokens) => void;
}

export type ExchangeRefreshToken = (refreshToken: string) => Promise<SessionTokens | null>;

export type ExclusiveRunner = (task: () => Promise<boolean>) => Promise<boolean>;

const LOCK_NAME = 'charge-auth-refresh';

export const runExclusiveAcrossTabs: ExclusiveRunner = async (task) =>
  typeof navigator !== 'undefined' && 'locks' in navigator ? navigator.locks.request(LOCK_NAME, task) : task();

export function refreshSession(
  staleToken: string,
  store: SessionStore,
  exchange: ExchangeRefreshToken,
  runExclusive: ExclusiveRunner = runExclusiveAcrossTabs,
): Promise<boolean> {
  return runExclusive(async () => {
    await store.reload();
    const { token, refreshToken } = store.current();
    if (token && token !== staleToken) {
      return true;
    }
    if (!refreshToken) {
      return false;
    }
    const tokens = await exchange(refreshToken);
    if (!tokens) {
      return false;
    }
    store.save(tokens);
    return true;
  });
}
