/**
 * 任务编辑模态框组件
 */
import React, { useState, useEffect } from 'react';
import { isValidUuid } from '@/utils/uuid';
import { useTaskStore } from '@/stores/taskStore';
import { useAgentStore } from '@/stores/agentStore';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Textarea } from '@/components/Textarea';
import { Select } from '@/components/Select';
import { TaskStatus, TaskPriority } from '@/types/task';
import { isConflictError, getServerVersion } from '@/services/taskService';
import { useToast } from '@/hooks/useToast';
import ToastContainer from '@/components/Toast';
import { Upload, X } from 'lucide-react';

interface TaskEditModalProps {
  taskId: string;
  onClose: () => void;
}

const TaskEditModal: React.FC<TaskEditModalProps> = ({ taskId, onClose }) => {
  const { updateTask, updateTaskStatus, currentTask, loadTask, isLoading } = useTaskStore();
  const { assigneeOptions, loadAssigneeOptions } = useAgentStore();

  // 自愈加载（v1.0.9 C-4成对）：弹窗挂载即拉负责人选项（直开场景兜底）
  useEffect(() => {
    if (assigneeOptions.length === 0) {
      loadAssigneeOptions().catch(() => {
        /* 错误已入store.error，下拉降级为空选项不白屏 */
      });
    }
  }, [assigneeOptions.length, loadAssigneeOptions]);
  const { toasts, showToast, removeToast } = useToast();

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    // status已移出PATCH payload：状态流转唯一入口为 /status 端点（v5-task-edit-api §4）
    progress: 0,
    priority: 'medium' as TaskPriority,
    assigneeId: '',
    dueDate: '',
    tags: [] as string[],
  });

  const [tagInput, setTagInput] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  useEffect(() => {
    loadTask(taskId);
    // zustand action引用稳定（store创建后不变），补全deps满足exhaustive-deps且不会引发重跑
  }, [taskId, loadTask]);

  useEffect(() => {
    if (currentTask && currentTask.id === taskId) {
      setFormData({
        title: currentTask.title,
        description: currentTask.description,
        progress: currentTask.progress ?? 0,
        priority: currentTask.priority,
        // E2守卫（V108-05 FE半边，rc3升级）：语法合法∪名单成员双闸——legacy JWT sub可呈UUID形态
        // 但FK无主（QA rc2实证a0000000-…-0001→PATCH 400），FE无FK探测能力则以assignee-options
        // 成员性兜底；名单未载入时保持原值（挂载自愈加载到达后本effect重归一化）
        assigneeId:
          isValidUuid(currentTask.assigneeId) &&
          (assigneeOptions.length === 0 ||
            assigneeOptions.some((o) => o.id === currentTask.assigneeId))
            ? currentTask.assigneeId
            : '',
        dueDate: currentTask.dueDate || '',
        tags: currentTask.tags ?? [], // FE-01c(3)：v1.0.6后端任务无tags字段，undefined会让.length/.map白屏
      });
    }
  }, [currentTask, taskId, assigneeOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 乐观锁前置守卫（v1.0.7 B3）：expectedVersion缺失→后端必400 VERSION_MISSING，先拦截并引导刷新
    if (!currentTask || typeof currentTask.version !== 'number') {
      showToast('任务版本信息未加载，请刷新后重试', 'error');
      loadTask(taskId);
      return;
    }

    // 字段级校验（v5-task-edit-api §2.3 校验矩阵）
    const title = formData.title.trim();
    if (!title) {
      showToast('请输入任务标题', 'error');
      return;
    }
    if (title.length > 100) {
      showToast('任务标题不超过100字符', 'error');
      return;
    }
    if (formData.description.length > 2000) {
      showToast('任务描述不超过2000字符', 'error');
      return;
    }
    if (formData.progress < 0 || formData.progress > 100) {
      showToast('进度必须在0-100之间', 'error');
      return;
    }

    try {
      await updateTask(taskId, {
        title, // trim后提交（§2.3：纯空白=400）
        description: formData.description,
        progress: formData.progress,
        priority: formData.priority,
        // E2守卫（rc3升级）：非法assigneeId省键提交；名单已载入时非成员id（FK无主防
        // 载入竞态漏网）同样省键——省键=不改动负责人，DB侧原值保留零丢失
        assigneeId:
          assigneeOptions.length > 0 &&
          !assigneeOptions.some((o) => o.id === formData.assigneeId)
            ? undefined
            : isValidUuid(formData.assigneeId)
              ? formData.assigneeId
              : undefined,
        dueDate: formData.dueDate || undefined,
        // 乐观锁（§3）：携带打开弹窗时的版本号
        expectedVersion: currentTask.version,
        // tags死字段已删除（A1-2）：UpdateTaskDto白名单无tags（同CreateTaskDto，10:52实弹400）
      });

      showToast('任务更新成功', 'success');
      onClose();
    } catch (error) {
      // 409并发冲突（§3.3）：提示刷新，保留弹窗内容供用户决策
      if (isConflictError(error)) {
        const v = getServerVersion(error);
        showToast(`任务已被他人修改（当前版本 ${v ?? '未知'}），请刷新查看最新后重试`, 'warning', 6000);
        loadTask(taskId); // 拉取最新数据（含新version），用户可直接重试
        return;
      }
      // v1.0.7 新400错误码映射（docs/impact/v107-frontend-impact.md B3/F2）
      const errorCode: string | undefined = (
        error as { response?: { data?: { error?: { code?: string } } } }
      )?.response?.data?.error?.code;
      if (errorCode === 'VERSION_MISSING') {
        showToast('任务版本信息缺失（可能已被他人更新），已为你刷新，请重试', 'warning', 6000);
        loadTask(taskId);
        return;
      }
      if (errorCode === 'TASK_STATUS_IMMUTABLE_HERE') {
        showToast('状态变更请使用状态流转按钮，编辑弹窗不支持直接改状态', 'warning', 6000);
        return;
      }
      console.error('更新任务失败:', error);
      showToast('更新任务失败，请重试', 'error');
    }
  };

  // 状态流转：唯一入口走 /status 端点（§4），经store的updateTaskStatus
  const handleStatusChange = async (newStatus: TaskStatus) => {
    if (!currentTask) return;
    try {
      await updateTaskStatus(taskId, newStatus);
      showToast('状态已更新', 'success');
    } catch (error) {
      // 409并发冲突（§8.4）：版本过期→刷新取新version，用户可直接重试（复用编辑路径模式）
      if (isConflictError(error)) {
        const v = getServerVersion(error);
        showToast(`任务已被他人修改（当前版本 ${v ?? '未知'}），已刷新，请重试`, 'warning', 6000);
        loadTask(taskId);
        return;
      }
      // VERSION_MISSING前置拦截（store解析不到本地version时抛出）
      if (!(error as { response?: unknown })?.response && (error as Error)?.message?.includes('请刷新')) {
        showToast((error as Error).message, 'error', 6000);
        loadTask(taskId);
        return;
      }
      // STATUS_TRANSITION_INVALID（§4.4）：错误详情携带from/to/nextStatuses，前端拼引导文案，零硬编码
      const body = error?.response?.data;
      const details: Array<{ field: string; message: string }> = body?.error?.details ?? [];
      const nexts = details.find((d) => d.field === 'nextStatuses')?.message;
      const guide = nexts ? `，可先切换到 ${nexts}` : '';
      const msg = `${body?.error?.message || '状态流转被拒绝'}${guide}`;
      showToast(msg, 'warning', 6000);
    }
  };

  // 流转选项口径（architect 11:26裁定）：
  // 优先后端nextStatuses；缺失时fallback=TaskStatus枚举全集（全部可点），由后端400兜底。
  // 严禁前端硬编码流转矩阵——矩阵唯一权威在后端（PM裁定）。
  const statusOptions: Array<{ value: TaskStatus; label: string }> = (() => {
    const labelOf: Record<TaskStatus, string> = {
      todo: '待办',
      in_progress: '进行中',
      review: '评审中',
      done: '已完成',
      blocked: '已阻塞',
    }; // 仅展示文案，非流转矩阵
    const source = currentTask?.nextStatuses as TaskStatus[] | undefined;
    const list = source && source.length > 0 ? source : (Object.keys(labelOf) as TaskStatus[]);
    return list.map((st) => ({ value: st, label: labelOf[st] }));
  })();

  const handleAddTag = () => {
    const tag = tagInput.trim();
    if (tag && !formData.tags.includes(tag)) {
      setFormData({ ...formData, tags: [...formData.tags, tag] });
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag: string) => {
    setFormData({ ...formData, tags: formData.tags.filter((t) => t !== tag) });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    setFiles([...files, ...selectedFiles]);
  };

  const handleRemoveFile = (index: number) => {
    setFiles(files.filter((_, i: number) => i !== index));
  };

  // assignee-options投影（v1.0.9）：仅id/name消费
  const agentOptions = (assigneeOptions ?? []).map((agent) => ({
    value: agent.id,
    label: agent.name,
  }));

  // 格式化日期为datetime-local所需的格式
  const formatDueDate = (dateString: string) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toISOString().slice(0, 16);
  };

  if (!currentTask || currentTask.id !== taskId) {
    return <div className="text-center py-8">加载中...</div>;
  }

  return (
    <>
      {toasts.length > 0 && <ToastContainer toasts={toasts} onRemove={removeToast} />}
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* 标题 */}
      <Input
        label="任务标题"
        value={formData.title}
        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
        placeholder="请输入任务标题"
        required
      />

      {/* 描述 */}
      <Textarea
        label="任务描述"
        value={formData.description}
        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
        placeholder="请输入任务描述"
        rows={4}
      />

      {/* 状态和优先级 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Select
          label="状态流转"
          options={statusOptions}
          value={currentTask.status}
          onChange={(value) => handleStatusChange(value as TaskStatus)}
          placeholder="选择目标状态（仅允许合法流转）"
        />

        <Select
          label="优先级"
          options={[
            { value: 'low', label: '低' },
            { value: 'medium', label: '中' },
            { value: 'high', label: '高' },
            { value: 'urgent', label: '紧急' },
          ]}
          value={formData.priority}
          onChange={(value) => setFormData({ ...formData, priority: value as TaskPriority })}
        />
      </div>

      {/* 进度（v5-task-edit-api §2.3：0-100） */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          完成进度：{formData.progress}%
        </label>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={formData.progress}
          onChange={(e) => setFormData({ ...formData, progress: Number(e.target.value) })}
          className="w-full accent-blue-500"
        />
      </div>

      {/* 负责人和截止日期 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Select
          label="负责人"
          options={agentOptions}
          value={formData.assigneeId}
          onChange={(value) => setFormData({ ...formData, assigneeId: value })}
          placeholder="请选择负责人"
        />

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            截止日期
          </label>
          <input
            type="datetime-local"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            value={formatDueDate(formData.dueDate)}
            onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
          />
        </div>
      </div>

      {/* 标签 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          标签
        </label>
        <div className="flex gap-2">
          <Input
            type="text"
            placeholder="输入标签后按回车或点击添加"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTag())}
          />
          <Button type="button" variant="secondary" onClick={handleAddTag}>
            添加
          </Button>
        </div>
        {formData.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {formData.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="hover:text-blue-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 附件 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          附件
        </label>
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
          <div className="flex items-center justify-center">
            <label className="cursor-pointer">
              <input
                type="file"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="flex flex-col items-center">
                <Upload className="h-8 w-8 text-gray-400 mb-2" />
                <span className="text-sm text-gray-600">点击上传新附件</span>
              </div>
            </label>
          </div>
        </div>
        {/* 新上传的文件 */}
        {files && files.length > 0 && (
          <div className="mt-2 space-y-2">
            <div className="text-sm text-gray-600">新上传:</div>
            {files.map((file: File, index: number) => (
              <div
                key={index}
                className="flex items-center justify-between p-2 bg-blue-50 rounded"
              >
                <span className="text-sm text-gray-700">{file.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemoveFile(index)}
                  leftIcon={<X className="h-4 w-4" />}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 操作按钮 */}
      <div className="flex justify-end gap-3 pt-4">
        <Button type="button" variant="secondary" onClick={onClose}>
          取消
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={isLoading}
          disabled={!currentTask || typeof currentTask.version !== 'number'}
        >
          保存修改
        </Button>
      </div>
    </form>
    </>
  );
};

export default TaskEditModal;
