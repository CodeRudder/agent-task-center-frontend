import { create } from 'zustand';

interface User {
  id: number;
  email: string;
  name: string;
  role: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  login: (user: User, token: string) => void;
  logout: () => void;
  updateUser: (user: Partial<User>) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  // hotfix v1013-sse-token: 初始化从localStorage水合(刷新恢复路径) —
  // 登录页实际走authStore.ts登录流, 只写localStorage不写本store, 本store token此前永为null
  token: typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null,
  
  login: (user, token) => {
    localStorage.setItem('accessToken', token);
    set({ user, token });
  },
  
  logout: () => {
    localStorage.removeItem('accessToken');
    set({ user: null, token: null });
  },
  
  updateUser: (userData) => {
    set((state) => ({
      user: state.user ? { ...state.user, ...userData } : null,
    }));
  },
}));
