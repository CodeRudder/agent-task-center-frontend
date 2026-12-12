/**
 * B4归一桥（auth.service.ts × authService.ts双文件重复消除）：
 * 历史上此文件为对象风格独立实现，与authService.ts类风格并存且各自调用幻影端点。
 * B4裁决归一方向=authService.ts为canonical——本文件保留为兼容薄壳，
 * 维持Login页既有import路径（`import { authService, LoginDTO } from './auth.service'`）零改动。
 * 幻影方法（register/refreshToken/logout/密码三缝/sessions三缝）随归一删除；恢复须V5.6管理面ADR。
 */
import AuthService from './authService';

export interface LoginDTO {
  email: string;
  password: string;
}

/** Login页兼容形状（与auth.store本地User对齐；经canonical结果断言转换） */
export interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  user: {
    id: number;
    email: string;
    name: string;
    role: string;
  };
}

export const authService = {
  login: async (data: LoginDTO): Promise<AuthResponse> => {
    const res = await AuthService.login(data);
    return res as unknown as AuthResponse;
  },
  getCurrentUser: AuthService.getCurrentUser,
};

export default authService;
