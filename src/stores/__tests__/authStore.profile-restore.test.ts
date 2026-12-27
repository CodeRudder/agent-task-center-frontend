import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../services/authService', () => ({
  default: { getCurrentUser: vi.fn() },
  AuthService: { getCurrentUser: vi.fn() },
}))

import AuthService from '../../services/authService'
import { useAuthStore } from '../authStore'

// FE#10/B4热修钉（PM令05:00维持+architect 05:02追改）：bootstrap经/auth/profile 200恢复会话＋token不再被清＋拒绝语义维持
// （App.tsx ProtectedRoute: hasToken→getCurrentUser成功=恢复；原404→catch清accessToken+refreshToken=刷新即登出，随路由修复消除）
describe('authStore.getCurrentUser bootstrap (FE#10/B4 hotfix)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.setItem('accessToken', 'tok-1')
    localStorage.setItem('refreshToken', 'ref-1')
    useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: false } as any)
  })

  it('should_restore_session_and_keep_tokens_when_profile_succeeds', async () => {
    vi.mocked(AuthService.getCurrentUser).mockResolvedValue({ id: 'u-1', email: 'dev@local', name: 'Alice', role: 'user' } as any)

    await useAuthStore.getState().getCurrentUser()

    const s = useAuthStore.getState()
    expect(AuthService.getCurrentUser).toHaveBeenCalledTimes(1)
    expect(s.isAuthenticated).toBe(true)
    expect(s.user).toBeTruthy()
    expect(localStorage.getItem('accessToken')).toBe('tok-1')
    expect(localStorage.getItem('refreshToken')).toBe('ref-1')
  })

  it('should_keep_rejection_semantics_when_profile_fails', async () => {
    vi.mocked(AuthService.getCurrentUser).mockRejectedValue(new Error('401'))

    await expect(useAuthStore.getState().getCurrentUser()).rejects.toThrow('401')

    const s = useAuthStore.getState()
    expect(s.isAuthenticated).toBe(false)
    expect(s.user).toBeNull()
  })
})
