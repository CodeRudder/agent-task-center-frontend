import { describe, it, expect, vi, beforeEach } from 'vitest'
import apiClient from '../api'
import { AuthService } from '../authService'

vi.mock('../api')

// FE#10/B4热修钉：getCurrentUser死点/auth/me(404)→/auth/profile（785ed98接缝先例·architect 05:02追改裁定）
// JWT投影{id,email,name,role}全覆盖ff08050消费面（authStore User类型无username·Layout仅role+email）
// C1 me池源(v1.4)=/users/me独立消费面，不在本热修（防范围蔓延）
describe('AuthService.getCurrentUser (FE#10/B4 hotfix: /auth/me → /auth/profile)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should_request_auth_profile_and_unwrap_envelope_for_session_restore', async () => {
    const mockProfile = { id: 'u-1', email: 'dev@local', name: 'Alice', role: 'user' }
    vi.mocked(apiClient.get).mockResolvedValue({ data: { success: true, statusCode: 200, data: mockProfile } } as any)

    const result = await AuthService.getCurrentUser()

    expect(apiClient.get).toHaveBeenCalledWith('/auth/profile')
    expect(apiClient.get).not.toHaveBeenCalledWith('/auth/me')
    expect(result).toEqual(mockProfile)
  })
})
