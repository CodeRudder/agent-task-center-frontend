/**
 * BUG-03（V6.2 B池，spec §2.3 + 走查单3.2/3.4 + 全局规范§0-4）：后端错误details透传工具层
 * - 400字段级：优先 error.details[{field,message}] 首条，其次 message 数组首条/字符串，再次 error.message
 *   ——toast文案透传后端可读原文（如"progress不得超过100"），禁JSON裸奔/Unknown error
 * - 429限流：专属文案【请求过于频繁，请稍后重试】（走查单3.4；api.ts拦截器已做Retry-After退避重试一次，
 *   二次429落至此层呈现专属文案）
 * - 提取不到结构化信息时返回undefined，由调用方落通用兜底文案
 */

/** 429专属文案（走查单3.4/全局§0-4硬性要求） */
export const RATE_LIMIT_TOAST = '请求过于频繁，请稍后重试';

/** axios错误体结构（details契约=v5-task-edit-api/error.details[{field,message}]） */
interface ApiErrorShape {
  response?: {
    status?: number;
    data?: {
      message?: string | string[];
      error?: {
        message?: string;
        details?: Array<{ field?: string; message?: string }>;
      };
    };
  };
}

/** 判定429限流（/api/v1限流响应） */
export function isRateLimitError(error: unknown): boolean {
  return (error as ApiErrorShape)?.response?.status === 429;
}

/**
 * 提取后端字段级可读文案（首条优先——多字段并发校验失败时首个即触发点）
 * @returns 可读文案；无结构化信息时undefined（调用方兜底）
 */
export function extractBackendMessage(error: unknown): string | undefined {
  const data = (error as ApiErrorShape)?.response?.data;
  if (!data) return undefined;

  // 形态①：error.details[{field,message}]（v1.0.7+ DTO 400契约，dev1已就位）
  const details = data.error?.details;
  if (Array.isArray(details)) {
    const first = details.find(
      (d) => d && typeof d.message === 'string' && d.message.trim().length > 0
    );
    if (first) return first.message;
  }

  // 形态②：message数组（class-validator批量校验形态）/字符串
  const msg = data.message;
  if (Array.isArray(msg)) {
    const first = msg.find((m) => typeof m === 'string' && m.trim().length > 0);
    if (first) return first;
  }
  if (typeof msg === 'string' && msg.trim().length > 0) return msg;

  // 形态③：error.message（业务错误码响应体）
  const errMsg = data.error?.message;
  if (typeof errMsg === 'string' && errMsg.trim().length > 0) return errMsg;

  return undefined;
}
