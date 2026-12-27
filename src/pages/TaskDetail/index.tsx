import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Card,
  Descriptions,
  Tag,
  Progress,
  Button,
  Space,
  Divider,
  message,
  Avatar,
  Result,
} from 'antd';
import {
  EditOutlined,
  DeleteOutlined,
  CheckOutlined,
  CloseOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons';
import TaskService from '@/services/taskService';
import useAuthStore from '@/stores/authStore';
import { canWriteTask } from '@/utils/taskAccess';
import Skeleton from '@/components/Skeleton';
import type { Task, FinalTaskStatus, UpdateTaskStatusRequest } from '@/types/task';
import { mapLegacyStatus } from '../../types/task';
import { formatDate, getPriorityColor } from '../../utils/storage';
import { isRateLimitError, extractBackendMessage, RATE_LIMIT_TOAST } from '@/utils/apiError';
import CommentList from '../../components/Comment/CommentList';
import { Modal } from '@/components/Modal';
import TaskEditModal from '../../components/TaskEditModal';

import InlineEditField from '../../components/Task/inline/InlineEditField';
import { useTaskStore } from '@/stores/taskStore';
import { useAgentStore } from '@/stores/agentStore';

// V5终审3态：legacy值先归一
const getStatusColor = (status: string): string => {
  const normalized = mapLegacyStatus(status);
  const colorMap: Record<string, string> = {
    todo: 'default',
    in_progress: 'processing',
    completed: 'success',
  };
  return colorMap[normalized] || 'default';
};

const getStatusText = (status: string): string => {
  const normalized = mapLegacyStatus(status);
  const textMap: Record<string, string> = {
    todo: '待办',
    in_progress: '进行中',
    completed: '已完成',
  };
  return textMap[normalized] || normalized;
};

// BUG-05（V6.2 B池，spec §2.3）：状态操作按钮组——todo→[开始任务]（主蓝）、in_progress→[标记完成]（绿）、
// completed→无流转按钮+灰字完成时间。目标态=canonical流转映射；按钮可见性以后端nextStatuses为权威
// （缺失时fallback放行，非法流转由后端400兜底——architect裁定禁FE硬编码流转矩阵）。
const FLOW_TARGET: Record<Exclude<FinalTaskStatus, 'completed'>, FinalTaskStatus> = {
  todo: 'in_progress',
  in_progress: 'completed',
};

const TaskDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const loadTask = useCallback(async () => {
    if (!id) return;
    
    try {
      setLoading(true);
      const taskData = await TaskService.getTask(id); // uuid直传，parseInt=NaN病（F1接线A方案）
      setTask(taskData);
    } catch (error) {
      // TD-003/T2口径+F1A-4：404/400同中性页——不存在/无访问/垃圾id（ParseUUIDPipe
      // 400）无差异响应防探测，禁跳转禁toast；其余（网络/5xx）保legacy链
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 404 || status === 400) {
        setNotFound(true);
      } else {
        message.error('加载任务失败');
        navigate('/tasks');
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  // BUG-05：详情页状态流转唯一入口（PATCH /tasks/{id}/status，§4）——版本取本地task（详情页自持
  // task useState与store不同源）；成功setTask刷新（含completedAt/nextStatuses），409重拉自愈
  const handleStatusTransition = async () => {
    if (!task || typeof task.version !== 'number') {
      message.warning('任务版本信息未加载，请刷新后重试');
      loadTask();
      return;
    }
    const normalized = mapLegacyStatus(task.status);
    if (normalized === 'completed') return;
    const payload: UpdateTaskStatusRequest = {
      status: FLOW_TARGET[normalized],
      expectedVersion: task.version,
    };
    try {
      const updated = await TaskService.updateTaskStatus(String(task.id), payload);
      setTask(updated);
      message.success('状态已更新');
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 409) {
        message.warning('任务已被他人修改，已刷新最新版本，请重试');
        await loadTask();
        return;
      }
      // BUG-03（V6.2 B池）：429专属文案；非法流转后端400拦截，前端toast显示错误信息（spec §2.3）
      if (isRateLimitError(error)) {
        message.error(RATE_LIMIT_TOAST);
        return;
      }
      // STATUS_TRANSITION_INVALID（§4.4）：error.message主文案+nextStatuses引导（原编辑modal口径迁移）；
      // 其余400形态走apiError透传（details/message首条），无结构化信息回退通用兜底
      const body = (
        error as {
          response?: {
            data?: {
              error?: { code?: string; message?: string; details?: Array<{ field?: string; message?: string }> };
            };
          };
        }
      ).response?.data;
      if (body?.error?.code === 'STATUS_TRANSITION_INVALID') {
        const nexts = (body.error?.details ?? []).find((d) => d.field === 'nextStatuses')?.message;
        message.error(`${body.error?.message ?? '状态流转被拒绝'}${nexts ? `，可先切换到 ${nexts}` : ''}`);
        return;
      }
      message.error(extractBackendMessage(error) ?? '状态流转失败，请重试');
    }
  };

  const { updateTask, loadTask: reloadTask } = useTaskStore();
  // P3-01：写面谓词FE镜像（creator∨assignee∨admin）——非属主只读态，流转按钮隐藏403不可达
  const { user } = useAuthStore();
  // V108-04修复：/tasks/:id/edit路由不存在（catch-all弹回首页）——编辑改弹TaskEditModal（与列表页同一PATCH组件）
  const [editModalOpen, setEditModalOpen] = useState(false);
  const { assigneeOptions, loadAssigneeOptions } = useAgentStore();

  // 自愈加载（v1.0.9 C-4成对）：直开详情URL时独立拉负责人选项（原agents依赖列表页预热遗留面）
  // v1.0.11 深链锚点: /tasks/:id#comment-:cid → 滚动定位+高亮 (designer稿§3.4-2)
  const location = useLocation();
  useEffect(() => {
    const hash = location.hash || '';
    if (!hash.startsWith('#comment-')) return;
    const cid = hash.slice('#comment-'.length);
    let tries = 0;
    // FE#8：恢复定时器句柄保存（原实现裸setTimeout，卸载后成孤儿timer操作detached节点）
    let restoreTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setInterval(() => {
      const el = document.getElementById(`comment-${cid}`);
      tries += 1;
      if (el) {
        clearInterval(timer);
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        (el as HTMLElement).style.background = '#FFFBEB';
        restoreTimer = setTimeout(() => {
          (el as HTMLElement).style.background = '';
        }, 1600);
      } else if (tries > 25) {
        clearInterval(timer); // ~7.5s后放弃(评论未加载/无此评论)
      }
    }, 300);
    // FE#8：cleanup与clearInterval并列补clearTimeout，卸载即撤销恢复回调
    return () => {
      clearInterval(timer);
      clearTimeout(restoreTimer);
    };
  }, [location.hash]);

  useEffect(() => {
    if (assigneeOptions.length === 0) {
      loadAssigneeOptions().catch(() => {
        /* 降级空选项不白屏 */
      });
    }
  }, [assigneeOptions.length, loadAssigneeOptions]);
  // U1（FE批线第8项，决策010可拆）：字段级内联提交——PATCH仅带目标字段+expectedVersion（D1）
  // 409（VERSION_CONFLICT）由InlineEditField catch保留草稿（D3草稿区语义）；此处reload自愈版本
  const handleInlineCommit = async (
    field: 'title' | 'description' | 'priority' | 'progress' | 'dueDate' | 'assigneeId',
    value: unknown,
    version: number,
  ) => {
    if (!task) return;
    try {
      await updateTask(String(task.id), { [field]: value, expectedVersion: version } as never);
      await loadTask(); // 本地task useState与store分离，成功后重拉防UI陈旧（U1首跑发现）
    } catch {
      await reloadTask(String(task.id)); // 版本自愈：拉服务端最新版本，本地输入由InlineEditField保留
      throw new Error('inline-commit-failed');
    }
  };

  const agentOptions = (assigneeOptions ?? []).map((a) => ({ value: a.id, label: a.name }));


  useEffect(() => {
    loadTask();
  }, [loadTask]);

  const handleDelete = async () => {
    if (!task) return;
    
    try {
      await TaskService.deleteTask(task.id);
      message.success('删除成功');
      navigate('/tasks');
    } catch (error) {
      message.error('删除失败');
    }
  };

  // BUG-02（V6.2 B池，spec §2.3）：详情加载态Skeleton骨架占位——禁spinner转圈（走查单场景一1.1：
  // 进度区域Skeleton骨架灰条、数值位灰条占位，无空值闪断）。QA DOM探测锚点=skeleton testid+pulse类，
  // 全程无.ant-spin-spinning节点
  if (loading) {
    return (
      <div data-testid="task-detail-skeleton">
        <div style={{ marginBottom: 24 }}>
          <Skeleton width={96} height={32} />
        </div>
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <Skeleton width={320} height={32} />
            <Space>
              <Skeleton width={72} height={32} />
              <Skeleton width={72} height={32} />
              <Skeleton width={72} height={32} />
            </Space>
          </div>
          <Skeleton height={48} style={{ marginBottom: 16 }} />
          <Skeleton height={48} style={{ marginBottom: 16 }} />
          {/* 进度区骨架：进度条灰条+数值位灰条占位（防空值闪断） */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <Skeleton variant="rectangular" width={140} height={8} />
            <Skeleton variant="text" width={48} height={16} />
          </div>
          <Skeleton height={48} style={{ marginBottom: 16 }} />
          <Divider style={{ marginBottom: 16 }} />
          <Skeleton height={120} variant="rectangular" />
        </Card>
      </div>
    );
  }

  if (notFound || !task) {
    return (
      <Result
        status="404"
        title="任务不存在或您无权访问"
        subTitle="请确认任务信息，或返回任务列表查看其他任务"
        extra={
          <Button type="primary" onClick={() => navigate('/tasks')}>
            返回任务列表
          </Button>
        }
      />
    );
  }

  // BUG-05：状态操作按钮组渲染节点（spec §2.3三态映射；nextStatuses为可见性权威，缺失fallback放行）
  const normalizedStatus = mapLegacyStatus(task.status);
  // P3-05（PM 04:51终裁·v1全口径，稿§一单一谓词纪律）：canWriteTask=本页全部写面唯一判据，
  // 此处一次性求值；流转按钮/编辑/删除/评论输入（透传CommentList）与6处内联字段disabled
  // 全挂同一谓词——不新增任何per-face特判
  const canWrite = canWriteTask(user, task);
  const nextStatuses: string[] = task.nextStatuses ?? [];
  const flowTarget = normalizedStatus === 'completed' ? undefined : FLOW_TARGET[normalizedStatus];
  const flowAllowed =
    flowTarget !== undefined &&
    (nextStatuses.length === 0 || nextStatuses.includes(flowTarget)) &&
    canWrite;
  const statusFlowNode =
    normalizedStatus === 'completed' ? (
      <span data-testid="detail-completed-marker" style={{ color: '#999', fontSize: 14 }}>
        已完成{task.completedAt ? ` · 完成时间 ${formatDate(task.completedAt)}` : ''}
      </span>
    ) : flowAllowed && normalizedStatus === 'todo' ? (
      <Button type="primary" data-testid="detail-flow-start" onClick={handleStatusTransition}>
        开始任务
      </Button>
    ) : flowAllowed ? (
      <Button
        data-testid="detail-flow-complete"
        onClick={handleStatusTransition}
        style={{ color: '#fff', backgroundColor: '#52c41a', borderColor: '#52c41a' }}
      >
        标记完成
      </Button>
    ) : null;

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate('/tasks')}
        >
          返回
        </Button>
      </div>

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h1>
            <InlineEditField
              field="title"
              value={task.title}
              version={task.version}
              onCommit={handleInlineCommit}
              disabled={!canWrite}
              renderDisplay={(v) => <span>{v}</span>}
            />
          </h1>
          <Space>
            {/* P3-05（稿§二#2）：编辑入口非属主隐藏——403不可达动作不显示，DOM零残留 */}
            {canWrite && (
              <Button
                icon={<EditOutlined />}
                onClick={() => setEditModalOpen(true)}
              >
                编辑
              </Button>
            )}
            {/* BUG-05：状态操作按钮组（spec §2.3；completed态=灰字完成时间，无流转按钮） */}
            {statusFlowNode}
            {/* P3-05（稿§二#3）：删除按钮非属主隐藏——高危动作UI不诱导（BE 403守卫在） */}
            {canWrite && (
              <Button
                danger
                icon={<DeleteOutlined />}
                onClick={handleDelete}
              >
                删除
              </Button>
            )}
          </Space>
        </div>

        <Descriptions bordered column={2}>
          <Descriptions.Item label="任务状态">
            <Tag color={getStatusColor(task.status)}>
              {getStatusText(mapLegacyStatus(task.status))}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="优先级">
            <InlineEditField
              field="priority"
              value={task.priority}
              version={task.version}
              onCommit={handleInlineCommit}
              disabled={!canWrite}
              options={[
                { value: 'low', label: 'low' },
                { value: 'medium', label: 'medium' },
                { value: 'high', label: 'high' },
                { value: 'urgent', label: 'urgent' },
              ]}
              renderDisplay={(v) => <Tag color={getPriorityColor(v as string)}>{v}</Tag>}
            />
          </Descriptions.Item>
          <Descriptions.Item label="进度">
            <InlineEditField
              field="progress"
              value={task.progress}
              version={task.version}
              onCommit={handleInlineCommit}
              disabled={!canWrite}
              renderDisplay={(v) => <Progress percent={Number(v ?? 0)} style={{ width: 140 }} />}
            />
          </Descriptions.Item>
          <Descriptions.Item label="截止日期">
            <InlineEditField
              field="dueDate"
              value={task.dueDate}
              version={task.version}
              onCommit={handleInlineCommit}
              disabled={!canWrite}
              renderDisplay={(v) => formatDate(v as string)}
            />
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {formatDate(task.createdAt)}
          </Descriptions.Item>
          <Descriptions.Item label="更新时间">
            {formatDate(task.updatedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="负责人（U1可内联改派）" span={2}>
            {/* 契约核实（15:40架构师提示①）：PATCH面=task.assigneeId（后端Task实体列，UUID字符串）；
                assignments=展示面派生数组（agentId/agentName/role），二者非同源不改名 */}
            <InlineEditField
              field="assigneeId"
              value={task.assigneeId}
              version={task.version}
              onCommit={handleInlineCommit}
              disabled={!canWrite}
              options={agentOptions}
              renderDisplay={(v) => {
                const agent = (assigneeOptions ?? []).find((a) => a.id === v);
                const assignment = (task.assignments ?? []).find((x) => x.agentName === agent?.name);
                if (assignment) {
                  return (
                    <Space>
                      <Tag icon={<Avatar size="small">{assignment.agentName[0]}</Avatar>}>
                        {assignment.agentName} ({assignment.role})
                      </Tag>
                    </Space>
                  );
                }
                return agent ? `${agent.name}` : v ? String(v) : '未分配';
              }}
            />
            {/* FE-02：assignments数组守卫语义已并入上方renderDisplay（(task.assignments ?? [])） */}
          </Descriptions.Item>
        </Descriptions>

        <Divider />

        <div>
          <h3>任务描述</h3>
          <InlineEditField
            field="description"
            value={task.description}
            version={task.version}
            multiline
            onCommit={handleInlineCommit}
            disabled={!canWrite}
            renderDisplay={(v) => (
              <p style={{ lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{v || '（空，点击添加描述）'}</p>
            )}
          />
        </div>

        <Divider />

        {/* P3-05（稿§二#5）：新评论输入框属主闸——谓词结果透传（单一判据不下沉组件内重算），
            评论列表条目读价值保留；P1裁定=非属主不加灰字说明（PM 04:47采纳designer推荐） */}
        <CommentList taskId={String(task.id)} canWrite={canWrite} />

        {task.metadata?.acceptComment && (
          <div>
            <h3>验收记录</h3>
            <Card style={{ backgroundColor: '#f6ffed', borderColor: '#52c41a' }}>
              <Tag color="success" icon={<CheckOutlined />} style={{ marginBottom: 8 }}>
                已通过验收
              </Tag>
              <p style={{ marginBottom: 0 }}>{task.metadata.acceptComment}</p>
              {task.metadata.acceptedAt && (
                <p style={{ color: '#999', fontSize: 12, marginTop: 8 }}>
                  验收时间: {formatDate(task.metadata.acceptedAt)}
                </p>
              )}
            </Card>
          </div>
        )}

        {task.metadata?.rejectReason && (
          <div>
            <h3>驳回记录</h3>
            <Card style={{ backgroundColor: '#fff2f0', borderColor: '#ff4d4f' }}>
              <Tag color="error" icon={<CloseOutlined />} style={{ marginBottom: 8 }}>
                已驳回
              </Tag>
              <p style={{ marginBottom: 8 }}>{task.metadata.rejectReason}</p>
              {task.metadata.requiredChanges && task.metadata.requiredChanges.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <strong>需要修改：</strong>
                  <ul style={{ marginTop: 4, marginBottom: 0 }}>
                    {task.metadata.requiredChanges.map((change, index) => (
                      <li key={index}>{change}</li>
                    ))}
                  </ul>
                </div>
              )}
              {task.metadata.rejectedAt && (
                <p style={{ color: '#999', fontSize: 12, marginTop: 8 }}>
                  驳回时间: {formatDate(task.metadata.rejectedAt)}
                </p>
              )}
            </Card>
          </div>
        )}
      </Card>
      {/* V108-04：编辑弹窗（复用列表页同款TaskEditModal，PATCH+expectedVersion） */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="编辑任务"
        size="lg"
      >
        {editModalOpen && task && (
          <TaskEditModal taskId={String(task.id)} onClose={() => setEditModalOpen(false)} />
        )}
      </Modal>
    </div>
  );
};

export default TaskDetail;
