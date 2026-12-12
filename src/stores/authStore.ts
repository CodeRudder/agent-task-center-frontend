/**
 * 认证状态管理（B4死码清除版）
 * 删除：refreshToken/loadSessions/logoutSession/logoutOtherSessions四死方法+
 * sessions状态+rememberMe/refreshToken分支（BE无对应端点，B4裁决architect 19:32 PM采信）。
 * logout改纯本地清token（原POST /auth/logout为幻影404，Layout吞错路径）。
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, UserRole } from '@/types';
import AuthService from '@/services/authService';

interface AuthState {
  // 状态
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  getCurrentUser: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      // 初始状态
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      // 登录
      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await AuthService.login({ email, password });

          // 保存Token（B4：BE login不返回refreshToken，rememberMe分支删除）
          localStorage.setItem('accessToken', response.accessToken);

          set({
            user: response.user,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });
        } catch (error: any) {
          const errorMessage = error.response?.data?.message || '登录失败';
          set({
            isLoading: false,
            error: errorMessage,
          });
          throw error;
        }
      },

      // 登出（B4：纯本地清token+状态，无服务端调用）
      logout: () => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        set({
          user: null,
          isAuthenticated: false,
          isLoading: false,
          error: null,
        });
      },

      // 获取当前用户
      getCurrentUser: async () => {
        set({ isLoading: true });
        try {
          const user = await AuthService.getCurrentUser();
          set({
            user,
            isAuthenticated: true,
            isLoading: false,
          });
        } catch (error) {
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
          });
          throw error;
        }
      },

      // 清除错误
      clearError: () => {
        set({ error: null });
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

// 辅助函数
export const isAdmin = () => {
  const { user } = useAuthStore.getState();
  return user?.role === UserRole.ADMIN;
};

export const isManager = () => {
  const { user } = useAuthStore.getState();
  return user?.role === UserRole.MANAGER;
};

export default useAuthStore;
