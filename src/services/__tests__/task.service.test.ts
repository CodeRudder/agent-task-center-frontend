/**
 * task.service 契约测试（F1接线A方案，Architect 06:10规格）
 * #13第四形态：mock以真HTTP留档body为ground truth——tasks域单层envelope
 * （task.controller无手工内包装，Architect抽验）
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from '@/services/api';
import { taskService } from '@/services/task.service';

vi.mock('@/services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const mockedApi = vi.mocked(api, true);

// 真实包深的后端任务载荷（uuid主键）
const backendTask = {
  id: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
  title: '接线验证任务',
  description: 'body',
  status: 'todo',
  priority: 'high',
  progress: 0,
  dueDate: '2026-12-31T00:00:00.000Z',
  assignments: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const envelopeBody = {
  success: true,
  statusCode: 200,
  message: 'Success',
  data: backendTask,
  timestamp: '2026-12-01T00:00:00.000Z',
};

describe('task.service.getTask', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should_pass_uuid_string_raw_and_unwrap_single_envelope', async () => {
    mockedApi.get.mockResolvedValueOnce({ data: envelopeBody });
    const uuid = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
    const task = await taskService.getTask(uuid);
    // uuid直传：URL含原始uuid（parseInt=NaN病回归断言）
    expect(mockedApi.get).toHaveBeenCalledWith(`/tasks/${uuid}`);
    // 单unwrap：返回载荷本体而非信封（信封字段不应泄漏）
    expect(task.id).toBe(uuid);
    expect(task.title).toBe('接线验证任务');
    expect((task as unknown as Record<string, unknown>).success).toBeUndefined();
  });

  it('should_not_mangle_task_id_to_nan', async () => {
    mockedApi.get.mockResolvedValueOnce({ data: envelopeBody });
    const uuid = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
    await taskService.getTask(uuid);
    const calledUrl = vi.mocked(mockedApi.get).mock.calls[0][0] as string;
    expect(calledUrl).not.toContain('NaN');
    expect(calledUrl).toBe('/tasks/3f2504e0-4f89-11d3-9a0c-0305e82c3301');
  });
});
