/**
 * 认证 API 服务（canonical，B4归一后唯一实现）
 * B4裁决（architect 19:32，PM亲验采信）：删除六幻影端点调用（logout/refresh/change-password/
 * password-reset×2/sessions×2——BE零实现调用即404）；唯一真接缝改动=/auth/me→/auth/profile。
 * password-reset/change-password留backlog（V5.6管理面立项时一并ADR）。
 */
import apiClient from './api';
import { LoginCredentials, LoginResponse, User } from '@/types';

export class AuthService {
  /**
   * 用户登录（POST /auth/login，真实端点）
   */
  static async login(credentials: LoginCredentials): Promise<LoginResponse> {
    const response = await apiClient.post('/auth/login', credentials);
    // 后端响应被TransformInterceptor包装：{ success, statusCode, message, data, timestamp }
    // response.data是后端响应体，response.data.data才是真正的数据
    return response.data.data || response.data;
  }

  /**
   * 获取当前用户信息（GET /auth/profile，真实端点——B4修正：原/auth/me为幻影404）
   */
  static async getCurrentUser(): Promise<User> {
    const response = await apiClient.get('/auth/profile');
    return response.data.data || response.data;
  }
}

export default AuthService;
