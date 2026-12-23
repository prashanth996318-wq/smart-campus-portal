const ACCESS_KEY = 'sc_access_token';
const REFRESH_KEY = 'sc_refresh_token';

let memoryAccessToken: string | null = null;

export const tokenStorage = {
  getAccessToken(): string | null {
    if (memoryAccessToken) return memoryAccessToken;
    try {
      const stored = sessionStorage.getItem(ACCESS_KEY);
      if (stored) memoryAccessToken = stored;
      return stored;
    } catch {
      return null;
    }
  },

  setAccessToken(token: string | null): void {
    memoryAccessToken = token;
    try {
      if (token) sessionStorage.setItem(ACCESS_KEY, token);
      else sessionStorage.removeItem(ACCESS_KEY);
    } catch {
      // Ignore storage restrictions
    }
  },

  getRefreshToken(): string | null {
    try {
      return sessionStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
  },

  setRefreshToken(token: string | null): void {
    try {
      if (token) sessionStorage.setItem(REFRESH_KEY, token);
      else sessionStorage.removeItem(REFRESH_KEY);
    } catch {
      // Ignore storage restrictions
    }
  },

  clear(): void {
    memoryAccessToken = null;
    try {
      sessionStorage.removeItem(ACCESS_KEY);
      sessionStorage.removeItem(REFRESH_KEY);
    } catch {
      // Ignore storage restrictions
    }
  },
};
