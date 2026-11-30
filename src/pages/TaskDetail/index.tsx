import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Descriptions,
  Tag,
  Progress,
  Button,
  Space,
  Divider,
  message,
  Spin,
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
import { taskService, Task } from '../../services/task.service';
import { mapLegacyStatus } from '../../types/task';
import { useTaskStore } from '../../stores/task.store';
import { formatDate, getPriorityColor } from '../../utils/storage';
import CommentList from '../../components/Comment/CommentList';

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

const TaskDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { removeTask } = useTaskStore();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const loadTask = useCallback(async () => {
    if (!id) return;
    
    try {
      setLoading(true);
      const taskData = await taskService.getTask(id); // uuid直传，parseInt=NaN病（F1接线A方案）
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

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  const handleDelete = async () => {
    if (!task) return;
    
    try {
      await taskService.deleteTask(task.id);
      removeTask(task.id);
      message.success('删除成功');
      navigate('/tasks');
    } catch (error) {
      message.error('删除失败');
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '100px 0' }}>
        <Spin size="large" />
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
          <h1>{task.title}</h1>
          <Space>
            <Button
              icon={<EditOutlined />}
              onClick={() => navigate(`/tasks/${task.id}/edit`)}
            >
              编辑
            </Button>
            <Button
              danger
              icon={<DeleteOutlined />}
              onClick={handleDelete}
            >
              删除
            </Button>
          </Space>
        </div>

        <Descriptions bordered column={2}>
          <Descriptions.Item label="任务状态">
            <Tag color={getStatusColor(task.status)}>
              {getStatusText(mapLegacyStatus(task.status))}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="优先级">
            <Tag color={getPriorityColor(task.priority)}>
              {task.priority}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="进度">
            <Progress percent={task.progress} />
          </Descriptions.Item>
          <Descriptions.Item label="截止日期">
            {formatDate(task.dueDate)}
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {formatDate(task.createdAt)}
          </Descriptions.Item>
          <Descriptions.Item label="更新时间">
            {formatDate(task.updatedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="负责人" span={2}>
            {task.assignments.length > 0 ? (
              <Space>
                {task.assignments.map((assignment) => (
                  <Tag key={assignment.agentId} icon={<Avatar size="small">{assignment.agentName[0]}</Avatar>}>
                    {assignment.agentName} ({assignment.role})
                  </Tag>
                ))}
              </Space>
            ) : (
              '未分配'
            )}
          </Descriptions.Item>
        </Descriptions>

        <Divider />

        <div>
          <h3>任务描述</h3>
          <p style={{ lineHeight: 1.8 }}>{task.description}</p>
        </div>

        <Divider />

        <CommentList taskId={String(task.id)} />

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
    </div>
  );
};

export default TaskDetail;
