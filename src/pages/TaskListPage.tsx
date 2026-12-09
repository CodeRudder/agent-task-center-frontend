/**
 * 任务列表页面
 */
import React, { useEffect, useState } from 'react';
import { useTaskStore } from '@/stores/taskStore';
import { useAgentStore } from '@/stores/agentStore';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Select } from '@/components/Select';
import { Modal } from '@/components/Modal';
import TaskCreateModal from '@/components/TaskCreateModal';
import TaskEditModal from '@/components/TaskEditModal';
import DeleteConfirmationDialog from '@/components/DeleteConfirmationDialog';
import { TaskStatus, TaskPriority, Task, FinalTaskStatus, mapLegacyStatus } from '@/types/task';
import {
  Search,
  Plus,
  Filter,
  MoreVertical,
  Edit,
  Trash2,
  CheckSquare,
  Square,
  Play,
  CheckCircle,
} from 'lucide-react';
import { Dropdown, message } from 'antd';
import TaskService from '@/services/taskService';
import useAuthStore from '@/stores/authStore';
import { canWriteTask } from '@/utils/taskAccess';
import { RATE_LIMIT_TOAST, extractBackendMessage } from '@/utils/apiError';

const TaskListPage: React.FC = () => {
  const { user } = useAuthStore(); // P3-01写面谓词镜像
  // 🔍 调试日志 - 组件开始渲染
  
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editTaskId, setEditTaskId] = useState<string | null>(null);
  
  // 删除确认弹窗状态
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<{ id: string; title: string } | null>(null);


  const {
    tasks,
    isLoading,
    pagination,
    filters,
    sorting,
    loadTasks,
    setFilters,
    setSorting,
  } = useTaskStore();

  const { loadAssigneeOptions } = useAgentStore();


  useEffect(() => {
    
    const loadData = async () => {
      try {
        await loadTasks();
        
        await loadAssigneeOptions();
        
      } catch (error) {
        console.error('🔍 useEffect错误:', error);
      }
    };
    
    loadData();
  }, []);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setFilters({ search: searchTerm || undefined });
      loadTasks();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchTerm, setFilters, loadTasks]);

  const handleStatusFilter = (value: string) => {
    setFilters({ status: value === 'all' ? undefined : (value as TaskStatus | FinalTaskStatus) });
    loadTasks();
  };

  const handlePriorityFilter = (value: string) => {
    setFilters({ priority: value === 'all' ? undefined : (value as TaskPriority) });
    loadTasks();
  };

  const handleSort = (sortBy: string) => {
    setSorting({
      sortBy: sortBy as any,
      sortOrder: sorting.sortBy === sortBy && sorting.sortOrder === 'asc' ? 'desc' : 'asc',
    });
    loadTasks();
  };

  const handlePageChange = (page: number) => {
    loadTasks(filters, sorting, page);
  };

  const handleViewTask = (taskId: string) => {
    window.location.href = `/tasks/${taskId}`;
  };

  const handleEditTask = (taskId: string) => {
    setEditTaskId(taskId);
  };

  const handleDeleteTask = async (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    
    setTaskToDelete({ id: task.id, title: task.title });
    setDeleteDialogOpen(true);
  };

  const confirmDeleteTask = async () => {
    if (!taskToDelete) return;
    
    try {
      await useTaskStore.getState().deleteTask(taskToDelete.id);
      setDeleteDialogOpen(false);
      setTaskToDelete(null);
      loadTasks();
    } catch (error) {
      console.error('删除任务失败:', error);
    }
  };

  // BUG-05连带（designer对照表收敛点3/QA E8）：行溢出菜单按status显隐流转项——
  // todo→[开始任务]、in_progress→[标记完成]、completed无流转项；编辑/删除=通用操作恒显。
  // 与详情页按钮组同语义：同一PATCH /tasks/{id}/status端点+expectedVersion（矩阵权威在后端）
  const buildRowMenuItems = (task: Task) => {
    const normalized = mapLegacyStatus(task.status);
    // P3-01：开始/完成流转项叠加写面谓词闸（creator∨assignee∨admin）——非属主403不可达
    const canTransitionRow = canWriteTask(user, task);
    return [
      { key: 'edit', icon: <Edit className="h-4 w-4" />, label: '编辑' },
      ...(normalized === 'todo' && canTransitionRow
        ? [{ key: 'start', icon: <Play className="h-4 w-4" />, label: '开始任务' }]
        : []),
      ...(normalized === 'in_progress' && canTransitionRow
        ? [{ key: 'complete', icon: <CheckCircle className="h-4 w-4" />, label: '标记完成' }]
        : []),
      { key: 'delete', danger: true, icon: <Trash2 className="h-4 w-4" />, label: '删除' },
    ];
  };

  const handleRowStatusTransition = async (task: Task, target: 'in_progress' | 'completed') => {
    if (typeof task.version !== 'number') {
      message.warning('任务版本信息未加载，请刷新后重试');
      loadTasks();
      return;
    }
    try {
      await TaskService.updateTaskStatus(String(task.id), {
        status: target,
        expectedVersion: task.version,
      });
      message.success('状态已更新');
      loadTasks(); // 状态徽章/菜单联动刷新（E8/D3不回退）
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 429) {
        message.error(RATE_LIMIT_TOAST); // BUG-03同层：429专属文案
        return;
      }
      if (status === 409) {
        message.warning('任务已被他人修改，已刷新，请重试');
        loadTasks();
        return;
      }
      message.error(extractBackendMessage(error) ?? '状态流转失败，请重试');
    }
  };

  const handleRowMenuClick = (task: Task, key: string) => {
    if (key === 'edit') handleEditTask(task.id);
    else if (key === 'delete') handleDeleteTask(task.id);
    else if (key === 'start') handleRowStatusTransition(task, 'in_progress');
    else if (key === 'complete') handleRowStatusTransition(task, 'completed');
  };

  // P2回归修复（QA 394e2ff复验发现）：BE三态收敛后status="completed"在V4五态map无匹配键→徽章渲染空白。
  // 经mapLegacyStatus归一后按终版3态取键，legacy值（done/review/blocked）同口径兼容不回退
  const getStatusText = (status: TaskStatus) => {
    const normalized = mapLegacyStatus(status);
    const statusMap: Record<FinalTaskStatus, string> = {
      todo: '待办',
      in_progress: '进行中',
      completed: '已完成',
    };
    return statusMap[normalized];
  };

  const getStatusColor = (status: TaskStatus) => {
    const normalized = mapLegacyStatus(status);
    const colorMap: Record<FinalTaskStatus, string> = {
      todo: 'bg-gray-100 text-gray-800',
      in_progress: 'bg-blue-100 text-blue-800',
      completed: 'bg-green-100 text-green-800',
    };
    return colorMap[normalized];
  };

  const getPriorityText = (priority: TaskPriority) => {
    const priorityMap: Record<TaskPriority, string> = {
      low: '低',
      medium: '中',
      high: '高',
      urgent: '紧急',
    };
    return priorityMap[priority];
  };

  const getPriorityColor = (priority: TaskPriority) => {
    const colorMap: Record<TaskPriority, string> = {
      low: 'bg-gray-100 text-gray-800',
      medium: 'bg-blue-100 text-blue-800',
      high: 'bg-orange-100 text-orange-800',
      urgent: 'bg-red-100 text-red-800',
    };
    return colorMap[priority];
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* 页面头部 */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">任务管理</h1>
        <p className="text-gray-600 mt-1">管理和跟踪所有任务</p>
      </div>

      {/* 操作栏 */}
      <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* 搜索和筛选 */}
          <div className="flex flex-col md:flex-row gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                type="text"
                placeholder="搜索任务标题..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>

            <Select
              options={[
                { value: 'all', label: '所有状态' },
                { value: 'todo', label: '待办' },
                { value: 'in_progress', label: '进行中' },
                { value: 'completed', label: '已完成' },
              ]}
              value={filters.status || 'all'}
              onChange={handleStatusFilter}
              placeholder="状态"
            />

            <Select
              options={[
                { value: 'all', label: '所有优先级' },
                { value: 'low', label: '低' },
                { value: 'medium', label: '中' },
                { value: 'high', label: '高' },
                { value: 'urgent', label: '紧急' },
              ]}
              value={filters.priority || 'all'}
              onChange={handlePriorityFilter}
              placeholder="优先级"
            />
          </div>

          {/* 操作按钮 */}
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreateModalOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              新建任务
            </Button>
          </div>
        </div>
      </div>

      {/* 任务列表 */}
      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">加载中...</div>
        ) : tasks.length === 0 ? (
          <div className="p-8 text-center text-gray-500">暂无任务</div>
        ) : (
          <>
            {/* 桌面端表格视图 */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th
                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:text-gray-700"
                      onClick={() => handleSort('title')}
                    >
                      标题
                      {sorting.sortBy === 'title' && (
                        <span>{sorting.sortOrder === 'asc' ? ' ↑' : ' ↓'}</span>
                      )}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      状态
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      优先级
                    </th>
                    {/* BUG-04（V6.2 B池，spec §2.1 TaskCard行结构）：硬性六列含"进度"列（标题·状态·优先级·进度·截止·操作） */}
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      进度
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      负责人
                    </th>
                    <th
                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:text-gray-700"
                      onClick={() => handleSort('dueDate')}
                    >
                      截止日期
                      {sorting.sortBy === 'dueDate' && (
                        <span>{sorting.sortOrder === 'asc' ? ' ↑' : ' ↓'}</span>
                      )}
                    </th>
                    <th
                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:text-gray-700"
                      onClick={() => handleSort('createdAt')}
                    >
                      创建时间
                      {sorting.sortBy === 'createdAt' && (
                        <span>{sorting.sortOrder === 'asc' ? ' ↑' : ' ↓'}</span>
                      )}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {tasks.map((task) => (
                    <tr
                      key={task.id}
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() => handleViewTask(task.id)}
                    >
                      <td className="px-4 py-4">
                        <div className="text-sm font-medium text-gray-900">{task.title}</div>
                        {task.tags && task.tags.length > 0 && (
                          <div className="flex gap-1 mt-1">
                            {task.tags.slice(0, 2).map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700"
                              >
                                {tag}
                              </span>
                            ))}
                            {task.tags.length > 2 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">
                                +{task.tags.length - 2}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                            task.status
                          )}`}
                        >
                          {getStatusText(task.status)}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getPriorityColor(
                            task.priority
                          )}`}
                        >
                          {getPriorityText(task.priority)}
                        </span>
                      </td>
                      {/* BUG-04：进度列——进度条(spec 64px)+百分比数字；数值口径Number(progress??0)与详情页一致 */}
                      <td className="px-4 py-4" data-testid={`task-progress-${task.id}`}>
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-gray-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-blue-500"
                              style={{ width: `${Number(task.progress ?? 0)}%` }}
                            />
                          </div>
                          <span className="text-sm text-gray-600">{Number(task.progress ?? 0)}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-600">
                        {task.assigneeName || '-'}
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-600">
                        {formatDate(task.dueDate || '')}
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-600">
                        {formatDate(task.createdAt)}
                      </td>
                      <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                        {/* BUG-05连带/QA E8：spec §2.1操作列=溢出菜单（⋮：编辑/开始/完成/删除） */}
                        <Dropdown
                          menu={{
                            items: buildRowMenuItems(task),
                            onClick: ({ key }) => handleRowMenuClick(task, key),
                          }}
                          trigger={['click']}
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`任务操作菜单-${task.title}`}
                            data-testid={`row-menu-${task.id}`}
                            leftIcon={<MoreVertical className="h-4 w-4" />}
                          />
                        </Dropdown>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 移动端卡片视图 */}
            <div className="md:hidden divide-y divide-gray-200">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  className="p-4 hover:bg-gray-50 cursor-pointer"
                  onClick={() => handleViewTask(task.id)}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="text-sm font-medium text-gray-900">{task.title}</h3>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(
                            task.status
                          )}`}
                        >
                          {getStatusText(task.status)}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getPriorityColor(
                            task.priority
                          )}`}
                        >
                          {getPriorityText(task.priority)}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 mb-2">{task.description?.slice(0, 50) || '无描述'}...</p>
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>负责人: {task.assigneeName || '-'}</span>
                        <span>进度: {Number(task.progress ?? 0)}%</span>
                        <span>截止: {formatDate(task.dueDate || '')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* 分页 */}
            {pagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t bg-gray-50 flex items-center justify-between">
                <div className="text-sm text-gray-600">
                  共 {pagination.total} 条记录，第 {pagination.page} / {pagination.totalPages} 页
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePageChange(pagination.page - 1)}
                    disabled={pagination.page === 1}
                  >
                    上一页
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePageChange(pagination.page + 1)}
                    disabled={pagination.page === pagination.totalPages}
                  >
                    下一页
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* 创建任务模态框 */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="新建任务"
        size="lg"
      >
        <TaskCreateModal onClose={() => setIsCreateModalOpen(false)} />
      </Modal>

      {/* 编辑任务模态框 */}
      <Modal
        isOpen={!!editTaskId}
        onClose={() => setEditTaskId(null)}
        title="编辑任务"
        size="lg"
      >
        {editTaskId && <TaskEditModal taskId={editTaskId} onClose={() => setEditTaskId(null)} />}
      </Modal>

      {/* 删除确认弹窗 */}
      <DeleteConfirmationDialog
        isOpen={deleteDialogOpen}
        onClose={() => {
          setDeleteDialogOpen(false);
          setTaskToDelete(null);
        }}
        onConfirm={confirmDeleteTask}
        title="确认删除任务"
        message="确定要删除此任务吗？"
        itemInfo={taskToDelete ? [
          { label: '任务标题', value: taskToDelete.title },
          { label: '任务ID', value: taskToDelete.id }
        ] : undefined}
      />

    </div>
  );
};

export default TaskListPage;
