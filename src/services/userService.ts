/**
 * 用户管理 API 服务
 * 
 * 提供用户、角色、权限相关的API调用
 */
import apiClient from './api';
import { unwrapEnvelope } from '@/types/api';
import {
  UserListParams,
  UserListResponse,
  UserDetail,
  UpdateUserRoleRequest,
  UpdateUserStatusRequest,
  Role,
  RoleListParams,
  Permission,
  PermissionListParams,
  UserStatistics,
  RoleStatistics,
  UserOperationLog,
  MentionCandidate,
} from '@/types/user';

/**
 * 用户管理服务
 */
export class UserService {
  // ========== 用户列表相关 ==========

  /**
   * 获取用户列表
   * @param params 查询参数
   * @returns 用户列表响应
   */
  static async getUsers(params?: UserListParams): Promise<UserListResponse> {
    const response = await apiClient.get<UserListResponse>('/users', {
      params,
    });
    return response.data;
  }


  // ===================== issue#3 @mention候选（v1.0.16预研，dev2草案） =====================

  /** mention候选60s TTL模块级缓存（候裁项：architect v1.0.16终裁案含"FE 60s缓存建议"，不采纳则删本段及reset） */
  private static mentionCache: { at: number; data: MentionCandidate[] } | null = null;
  private static readonly MENTION_CACHE_TTL_MS = 60_000;

  /** 测试与缓存失效辅助：清空mention候选缓存 */
  static resetMentionCandidatesCache(): void {
    UserService.mentionCache = null;
  }

  /**
   * 获取@mention候选清单
   * 数据源=GET /users/mentions（dev1预研草案端点）：
   * - 仅JwtAuth无@Roles → 普通用户可用（修复v1.0.14 GET /users admin-only 403致选择器恒空）
   * - BE仅返回 id/username/displayName 三字段（零PII），isActive=true服务端过滤
   * 线上形状={success,...,data:[...]}信封（TransformInterceptor全局包裹）——
   * 必须unwrapEnvelope后取数组；v1.0.14直读res.users恒undefined系候选恒空的第3处错配（信封+形状）
   */
  static async getMentionCandidates(): Promise<MentionCandidate[]> {
    const cached = UserService.mentionCache;
    if (cached && Date.now() - cached.at < UserService.MENTION_CACHE_TTL_MS) {
      return cached.data;
    }
    const response = await apiClient.get('/users/mentions');
    const list = unwrapEnvelope<MentionCandidate[]>(response.data);
    const data = Array.isArray(list) ? list : [];
    UserService.mentionCache = { at: Date.now(), data };
    return data;
  }

  /**
   * 获取用户详情
   * @param userId 用户ID
   * @returns 用户详细信息
   */
  static async getUserById(userId: string): Promise<UserDetail> {
    const response = await apiClient.get<UserDetail>(`/users/${userId}`);
    return response.data;
  }

  /**
   * 更新用户角色
   * @param userId 用户ID
   * @param data 更新角色请求数据
   * @returns 更新后的用户信息
   */
  static async updateUserRole(
    userId: string,
    data: UpdateUserRoleRequest
  ): Promise<UserDetail> {
    const response = await apiClient.put<UserDetail>(
      `/users/${userId}/role`,
      data
    );
    return response.data;
  }

  /**
   * 更新用户状态
   * @param userId 用户ID
   * @param data 更新状态请求数据
   * @returns 更新后的用户信息
   */
  static async updateUserStatus(
    userId: string,
    data: UpdateUserStatusRequest
  ): Promise<UserDetail> {
    const response = await apiClient.put<UserDetail>(
      `/users/${userId}/status`,
      data
    );
    return response.data;
  }

  /**
   * 批量更新用户状态
   * @param userIds 用户ID列表
   * @param status 新状态
   * @returns 更新成功数量
   */
  static async batchUpdateUserStatus(
    userIds: string[],
    status: string
  ): Promise<{ successCount: number }> {
    const response = await apiClient.put<{ successCount: number }>(
      '/users/batch/status',
      {
        userIds,
        status,
      }
    );
    return response.data;
  }

  // ========== 角色管理相关 ==========

  /**
   * 获取角色列表
   * @param params 查询参数
   * @returns 角色列表
   */
  static async getRoles(params?: RoleListParams): Promise<Role[]> {
    const response = await apiClient.get<Role[]>('/roles', {
      params,
    });
    return response.data;
  }

  /**
   * 获取角色详情
   * @param roleId 角色ID
   * @returns 角色详细信息
   */
  static async getRoleById(roleId: string): Promise<Role> {
    const response = await apiClient.get<Role>(`/roles/${roleId}`);
    return response.data;
  }

  /**
   * 创建角色
   * @param data 角色数据
   * @returns 新创建的角色
   */
  static async createRole(data: {
    code: string;
    name: string;
    description?: string;
    permissions: string[];
  }): Promise<Role> {
    const response = await apiClient.post<Role>('/roles', data);
    return response.data;
  }

  /**
   * 更新角色
   * @param roleId 角色ID
   * @param data 更新数据
   * @returns 更新后的角色
   */
  static async updateRole(
    roleId: string,
    data: Partial<{
      name: string;
      description: string;
      permissions: string[];
      status: string;
    }>
  ): Promise<Role> {
    const response = await apiClient.put<Role>(`/roles/${roleId}`, data);
    return response.data;
  }

  /**
   * 删除角色
   * @param roleId 角色ID
   */
  static async deleteRole(roleId: string): Promise<void> {
    await apiClient.delete(`/roles/${roleId}`);
  }

  // ========== 权限管理相关 ==========

  /**
   * 获取权限列表
   * @param params 查询参数
   * @returns 权限列表
   */
  static async getPermissions(params?: PermissionListParams): Promise<Permission[]> {
    const response = await apiClient.get<Permission[]>('/permissions', {
      params,
    });
    return response.data;
  }

  /**
   * 获取权限详情
   * @param permissionId 权限ID
   * @returns 权限详细信息
   */
  static async getPermissionById(permissionId: string): Promise<Permission> {
    const response = await apiClient.get<Permission>(
      `/permissions/${permissionId}`
    );
    return response.data;
  }

  // ========== 统计数据相关 ==========

  /**
   * 获取用户统计数据
   * @returns 用户统计数据
   */
  static async getUserStatistics(): Promise<UserStatistics> {
    const response = await apiClient.get<UserStatistics>('/users/statistics');
    return response.data;
  }

  /**
   * 获取角色统计数据
   * @returns 角色统计数据
   */
  static async getRoleStatistics(): Promise<RoleStatistics> {
    const response = await apiClient.get<RoleStatistics>('/roles/statistics');
    return response.data;
  }

  // ========== 操作日志相关 ==========

  /**
   * 获取用户操作日志
   * @param userId 用户ID
   * @param params 查询参数
   * @returns 操作日志列表
   */
  static async getUserOperationLogs(
    userId: string,
    params?: {
      page?: number;
      pageSize?: number;
      operation?: string;
    }
  ): Promise<{
    logs: UserOperationLog[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const response = await apiClient.get(`/users/${userId}/logs`, {
      params,
    });
    return response.data;
  }

  // ========== 导出功能 ==========

  /**
   * 导出用户列表
   * @param params 查询参数
   * @returns 文件下载URL
   */
  static async exportUsers(params?: UserListParams): Promise<string> {
    const response = await apiClient.get('/users/export', {
      params,
      responseType: 'blob',
    });
    
    // 创建下载链接
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `users_${Date.now()}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    
    return '导出成功';
  }
}

export default UserService;


// ===================== V5.6 用户分页适配层（origin/main权威契约） =====================

/** V5.6用户行（后端UserListResponseDto逐字对齐 + V5.6扩展字段可选透传） */
export interface UserRow {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: string; // 'admin' | 'project_manager' | 'user'（后端字符串枚举）
  status: string; // 'active' | 'disabled'（DTO语义，后端由isActive映射）
  createdAt?: string;
  // V5.6扩展字段（后端在途，present-if-any透传）
  phone?: string;
  department?: string;
  position?: string;
  bio?: string;
  preferences?: Record<string, unknown>;
  feishuOpenId?: string;
  avatarUrl?: string;
  lastLoginAt?: string | null;
  loginCount?: number;
}

export interface UserQuery {
  role?: string;
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number; // ≤100（UserQueryDto @Max(100)）
}

export interface UserPageResponse {
  users: UserRow[];
  total: number;
  page: number;
  pageSize: number;
}

const asStr = (v: unknown): string => (v == null ? '' : String(v));

export const userManagementService = {
  /** 分页查询（参数逐字对齐UserQueryDto；后端分页在途时返回全量由页面slice兜底） */
  getUsersPaged: async (query: UserQuery = {}): Promise<UserPageResponse> => {
    const response = await apiClient.get('/users', { params: query });
    const raw = (response.data ?? {}) as Record<string, unknown>;
    const list = Array.isArray(raw.users) ? (raw.users as Record<string, unknown>[]) : [];
    return {
      users: list.map((u) => ({
        id: asStr(u.id),
        username: asStr(u.username),
        email: asStr(u.email),
        displayName: asStr(u.displayName) || asStr(u.username),
        role: asStr(u.role) || 'user',
        status: asStr(u.status) || 'active',
        createdAt: u.createdAt as string | undefined,
        phone: u.phone as string | undefined,
        department: u.department as string | undefined,
        position: u.position as string | undefined,
        bio: u.bio as string | undefined,
        preferences: u.preferences as Record<string, unknown> | undefined,
        feishuOpenId: u.feishuOpenId as string | undefined,
        avatarUrl: (u.avatarUrl ?? u.avatar) as string | undefined,
        lastLoginAt: (u.lastLoginAt ?? null) as string | null,
        loginCount: typeof u.loginCount === 'number' ? u.loginCount : undefined,
      })),
      total: typeof raw.total === 'number' ? raw.total : list.length,
      page: typeof raw.page === 'number' ? raw.page : (query.page ?? 1),
      pageSize:
        typeof raw.pageSize === 'number' ? raw.pageSize : (query.pageSize ?? 20),
    };
  },

  /** 更新用户状态（PUT /users/:id/status，端点过门前页面侧disabled不触发） */
  updateUserStatusV56: async (
    id: string,
    status: 'active' | 'disabled',
  ): Promise<{ success: boolean; message?: string }> => {
    const response = await apiClient.put(`/users/${id}/status`, { status });
    return response.data;
  },
};
