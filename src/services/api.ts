/**
 * Axios API 客户端配置
 */
import axios, { AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import { unwrapEnvelope } from '@/types/api';

// env变量统一为VITE_API_URL；baseURL只走相对路径/api/v1（P0环境隔离，禁止host硬编码/localhost兜底）
const API_BASE_URL = (import.meta as unknown as { env: Record<string, string | boolean> }).env.VITE_API_URL as string || '/api/v1';

// 🔍调试日志仅DEV环境启用（生产/TEST构建零开销）
const DEBUG_API = (import.meta as unknown as { env: Record<string, string | boolean> }).env.DEV === true;

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器 - 添加Token
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('accessToken');
    
    // 先设置 Authorization 头
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    if (DEBUG_API) {
      console.log('🔍 [API]', config.method?.toUpperCase(), config.url,
        '| auth:', config.headers?.Authorization ? 'yes' : 'no');
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器 - 处理错误和Token刷新
apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  async (error: AxiosError) => {
    if (DEBUG_API) {
      console.error('🔍 [API ERR]', error.config?.method?.toUpperCase(), error.config?.url,
        '|', error.response?.status, error.message);
    }

    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
      _rateLimitRetry?: boolean;
    };

    // 429限流：读Retry-After退避后重试一次（架构文档§4；上限30s防挂死）
    if (
      error.response?.status === 429 &&
      !originalRequest._rateLimitRetry
    ) {
      originalRequest._rateLimitRetry = true;
      const retryAfterRaw = error.response.headers?.['retry-after'];
      const retryAfterSeconds = retryAfterRaw ? parseFloat(String(retryAfterRaw)) : NaN;
      const waitMs = Number.isFinite(retryAfterSeconds)
        ? Math.min(Math.max(retryAfterSeconds * 1000, 500), 30_000)
        : 2000;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      return apiClient(originalRequest);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        if (refreshToken) {
          const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refreshToken,
          });

          // 兼容V5信封 {success, data:{accessToken}} 与旧裸 {accessToken}
          const { accessToken } = unwrapEnvelope<{ accessToken?: string }>(response.data);
          if (!accessToken) throw new Error('refresh响应缺少accessToken');
          localStorage.setItem('accessToken', accessToken);

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          }

          return apiClient(originalRequest);
        }
      } catch (refreshError) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        // V5登录规格1.4：会话过期登出→登录页提示条+回跳原路径
        const currentPath = window.location.pathname;
        const query = currentPath === '/login' ? '' : `?redirect=${encodeURIComponent(currentPath)}&expired=1`;
        window.location.href = `/login${query}`;
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

/**
 * 带ETag缓存的GET请求
 */
export const getWithETag = async <T = unknown>(
  url: string,
  config?: InternalAxiosRequestConfig
): Promise<AxiosResponse<T>> => {
  const etagKey = `etag:${url}`;
  const storedEtag = localStorage.getItem(etagKey);

  const requestConfig: InternalAxiosRequestConfig = {
    ...config,
  };

  // 添加If-None-Match头
  if (storedEtag) {
    if (!requestConfig.headers) {
      requestConfig.headers = {} as InternalAxiosRequestConfig['headers'];
    }
    (requestConfig.headers as Record<string, string>)['If-None-Match'] = storedEtag;
  }

  const response = await apiClient.get<T>(url, requestConfig);

  // 如果返回新数据，存储ETag
  if (response.status === 200 && response.headers['etag']) {
    localStorage.setItem(etagKey, response.headers['etag']);
  }

  return response;
};

export default apiClient;
