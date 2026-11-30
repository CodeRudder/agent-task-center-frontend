/**
 * API通用类型定义
 */

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface FilterParams {
  search?: string;
  status?: string;
  type?: string;
  [key: string]: unknown;
}

export type ApiError = {
  message: string;
  code?: string;
  statusCode?: number;
};


// ---------- V5统一信封（架构文档§4：{success, data, error}） ----------

export interface ApiErrorInfo {
  code?: string;
  message: string;
  /** 字段级校验错误等附加信息 */
  details?: unknown;
}

/** 后端统一响应信封 */
export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: ApiErrorInfo;
  timestamp?: string;
}

/**
 * 解包信封：兼容 envelope 包装与裸数据两种返回形态（过渡期防御式）
 * - envelope: { success, data, error } → 返回 data
 * - 裸数据（历史端点未升级）→ 原样返回
 * @throws Error 当 success === false 时抛出后端错误信息
 */
export const unwrapEnvelope = <T>(payload: unknown): T => {
  if (
    payload !== null &&
    typeof payload === 'object' &&
    'success' in payload &&
    'data' in payload
  ) {
    const envelope = payload as ApiEnvelope<T>;
    if (envelope.success === false) {
      throw new Error(envelope.error?.message || '请求失败');
    }
    return envelope.data;
  }
  return payload as T;
};
