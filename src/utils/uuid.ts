/**
 * UUID形态校验（v1.0.9 E2，BUG-V108-05 FE半边）
 * 场景：存量任务assigneeId可能是历史JWT sub（非agent UUID）——提交前拦截，
 * 非法值不进PATCH payload（键省略=不动assignee），避免BE 400。
 * 口径：任意UUID形态（8-4-4-4-12 hex）即可，版本位不限制（与agent表生成策略解耦）。
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}
