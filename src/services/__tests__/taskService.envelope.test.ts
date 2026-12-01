/**
 * legacy taskService live消费面契约测试（Architect 07:01 cut前必修裁定）
 * #13第四形态：mock以真HTTP留档body为ground truth——tasks域单层envelope
 * live集：getTasks/getTask/createTask/updateTask/updateTaskStatus（store+GlobalSearchBox链）
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '@/services/api';
import { TaskService } from '@/services/taskService';

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockedApi = vi.mocked(apiClient, true);

const UUID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const UUID2 = '8f14e45f-ceea-467f-abf5-ee37d7a1b2e3';

const backendTask = (id: string, title = '任务') => ({
  id,
  title,
  description: 'body',
  status: 'todo',
  priority: 'high',
  progress: 0,
  dueDate: '2026-12-31T00:00:00.000Z',
  assignments: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const envelope = (data: unknown) => ({
  data: {
    success: true,
    statusCode: 200,
    message: 'Success',
    data,
    timestamp: '2026-12-01T00:00:00.000Z',
  },
});

describe('legacy TaskService live-methods envelope contract', () => {
  beforeEach(() => vi.clearAllMocks());

  it('getTasks_should_unwrap_single_envelope_and_return_items_total', async () => {
    // backend真形：findAll返回{items,total}（无page/totalPages，task.service.ts L113）
    mockedApi.get.mockResolvedValueOnce(envelope({ items: [backendTask(UUID), backendTask(UUID2)], total: 60 }));
    const res = await TaskService.getTasks({ status: 'todo' } as never, undefined, 2, 10);
    expect(mockedApi.get).toHaveBeenCalledWith('/tasks', { params: { status: 'todo', page: 2, pageSize: 10 } });
    expect(res.items).toHaveLength(2);
    expect(res.total).toBe(60);
    expect((res as unknown as Record<string, unknown>).success).toBeUndefined();
  });

  it('getTask_should_pass_uuid_raw_and_unwrap', async () => {
    mockedApi.get.mockResolvedValueOnce(envelope(backendTask(UUID)));
    const task = await TaskService.getTask(UUID);
    expect(mockedApi.get).toHaveBeenCalledWith(`/tasks/${UUID}`);
    expect(task.id).toBe(UUID);
    expect((task as unknown as Record<string, unknown>).statusCode).toBeUndefined();
  });

  it('createTask_should_unwrap_task_payload', async () => {
    mockedApi.post.mockResolvedValueOnce(envelope(backendTask(UUID, '新任务')));
    const task = await TaskService.createTask({ title: '新任务' } as never);
    expect(mockedApi.post).toHaveBeenCalledWith('/tasks', { title: '新任务' });
    expect(task.id).toBe(UUID);
  });

  it('updateTask_should_use_patch_and_unwrap_task_payload', async () => {
    // D7裁决：updateTask从PUT全量替换改为PATCH Merge Patch（v5-task-edit-api §2）
    mockedApi.patch.mockResolvedValueOnce(envelope(backendTask(UUID, '改题')));
    const task = await TaskService.updateTask(UUID, { title: '改题', expectedVersion: 3 } as never);
    expect(mockedApi.patch).toHaveBeenCalledWith(`/tasks/${UUID}`, { title: '改题', expectedVersion: 3 });
    expect(task.title).toBe('改题');
  });

  it('updateTaskStatus_should_unwrap_task_payload', async () => {
    const done = { ...backendTask(UUID), status: 'done' };
    mockedApi.patch.mockResolvedValueOnce(envelope(done));
    const task = await TaskService.updateTaskStatus(UUID, { status: 'done' } as never);
    expect(mockedApi.patch).toHaveBeenCalledWith(`/tasks/${UUID}/status`, { status: 'done' });
    expect(task.status).toBe('done');
  });
});
