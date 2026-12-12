/**
 * B4归一后auth服务契约测试（原幻影端点用例删除：register/refreshToken/logout POST）
 * 归一基准：authService.ts=canonical，本文件测auth.service.ts桥（re-export薄壳）。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { authService } from '../auth.service'
import { AuthService } from '../authService'

vi.mock('../api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
  getWithETag: vi.fn(),
}))

import apiClient from '../api'

describe('authService（B4归一桥）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  describe('login', () => {
    it('应调用POST /auth/login并解信封', async () => {
      const mocked = apiClient.post as any
      mocked.mockResolvedValueOnce({
        data: { success: true, data: { accessToken: 'tok', user: { id: 1 } } },
      })
      const res = await authService.login({ email: 'a@b.c', password: 'x' })
      expect(mocked).toHaveBeenCalledWith('/auth/login', { email: 'a@b.c', password: 'x' })
      expect(res.accessToken).toBe('tok')
    })
  })

  describe('getCurrentUser', () => {
    it('应调用GET /auth/profile（B4修正：原/auth/me幻影404）', async () => {
      const mocked = apiClient.get as any
      mocked.mockResolvedValueOnce({
        data: { success: true, data: { id: 1, email: 'a@b.c', name: 'u', role: 'admin' } },
      })
      const user = await authService.getCurrentUser()
      expect(mocked).toHaveBeenCalledWith('/auth/profile')
      expect(user.email).toBe('a@b.c')
    })
  })

  it('归一锚：桥getCurrentUser与canonical同引用（login为兼容类型桥接包装）', () => {
    expect(authService.getCurrentUser).toBe(AuthService.getCurrentUser)
  })
})
