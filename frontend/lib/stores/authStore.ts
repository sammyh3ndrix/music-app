import { create } from "zustand";
import { api } from "@/lib/api";

interface AuthState {
  token: string | null;
  isAuthenticated: boolean;
  username: string | null;
  userId: number | null;

  setAuth: (token: string, username?: string, userId?: number) => void;
  clearAuth: () => void;
  hydrate: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  isAuthenticated: false,
  username: null,
  userId: null,

  setAuth: (token, username, userId) => {
    api.setToken(token);
    set({ token, isAuthenticated: true, username: username ?? null, userId: userId ?? null });
  },

  clearAuth: () => {
    api.clearToken();
    set({ token: null, isAuthenticated: false, username: null, userId: null });
  },

  hydrate: () => {
    const token = api.getToken();
    if (token) {
      set({ token, isAuthenticated: true });
    }
  },
}));
