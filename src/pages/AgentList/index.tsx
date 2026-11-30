import React, { useState, useEffect, useCallback } from 'react';
import {
  Table,
  Tag,
  Progress,
  Select,
  Space,
  Card,
  Statistic,
  Row,
  Col,
  Button,
} from 'antd';
import { TeamOutlined, UserOutlined, ClockCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { agentService, Agent } from '../../services/agent.service';
import { formatDate } from '../../utils/storage';
import { useNavigate } from 'react-router-dom';

const { Option } = Select;

const AgentList: React.FC = () => {
  const navigate = useNavigate();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [typeFilter, setTypeFilter] = useState<string | undefined>();

  const loadAgents = useCallback(async () => {
    setLoading(true);
    try {
      const params: { status?: string; type?: string } = {};
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.type = typeFilter;

      const data = await agentService.getAgents(params);
      setAgents(data);
    } catch (error) {
      console.error('加载Agent列表失败:', error);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const getStatusColor = (status: string) => {
    const colorMap: Record<string, string> = {
      online: 'success',
      offline: 'default',
      busy: 'warning',
    };
    return colorMap[status] || 'default';
  };

  const getTypeLabel = (type: string) => {
    const typeMap: Record<string, string> = {
      developer: '开发',
      tester: '测试',
      designer: '设计',
      manager: '管理',
    };
    return typeMap[type] || type;
  };

  const getLoadPercentage = (current: number, max: number) => {
    if (max === 0) return 0;
    return Math.round((current / max) * 100);
  };

  const onlineCount = agents.filter((a) => a.status === 'ONLINE').length;
  const busyCount = agents.filter((a) => a.status === 'BUSY').length;

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => (
        <Space>
          <UserOutlined />
          <span>{text}</span>
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => <Tag>{getTypeLabel(type)}</Tag>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={getStatusColor(status)}>{status.toUpperCase()}</Tag>
      ),
    },
    {
      title: '负载',
      key: 'load',
      render: (_: unknown, agent: Agent) => {
        const percentage = getLoadPercentage(agent.currentTaskCount, agent.maxConcurrentTasks);
        return (
          <Progress
            percent={percentage}
            size="small"
            format={() => `${agent.currentTaskCount}/${agent.maxConcurrentTasks}`}
          />
        );
      },
    },
    {
      title: '当前任务',
      dataIndex: 'currentTaskCount',
      key: 'currentTaskCount',
    },
    {
      title: '最后活跃',
      dataIndex: 'lastHeartbeatAt',
      key: 'lastHeartbeatAt',
      render: (date: string) => (
        <Space>
          <ClockCircleOutlined />
          <span>{formatDate(date)}</span>
        </Space>
      ),
    },
    {
      title: '能力',
      dataIndex: 'capabilities',
      key: 'capabilities',
      render: (capabilities: string[]) => (
        <Space size={[0, 8]} wrap>
          {capabilities.map((cap) => (
            <Tag key={cap} color="blue">
              {cap}
            </Tag>
          ))}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ margin: 0 }}>Agent列表</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => navigate('/agents/create')}
        >
          创建Agent
        </Button>
      </div>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="总Agent数"
              value={agents.length}
              prefix={<TeamOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="在线"
              value={onlineCount}
              prefix={<UserOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="忙碌"
              value={busyCount}
              prefix={<UserOutlined />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="离线"
              value={agents.length - onlineCount - busyCount}
              prefix={<UserOutlined />}
              valueStyle={{ color: '#d9d9d9' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 筛选器 */}
      <Card style={{ marginBottom: 24 }}>
        <Space size="large">
          <div>
            <label style={{ marginRight: 8 }}>状态：</label>
            <Select
              placeholder="选择状态"
              style={{ width: 120 }}
              allowClear
              value={statusFilter}
              onChange={setStatusFilter}
            >
              <Option value="ONLINE">在线</Option>
              <Option value="OFFLINE">离线</Option>
              <Option value="BUSY">忙碌</Option>
            </Select>
          </div>

          <div>
            <label style={{ marginRight: 8 }}>类型：</label>
            <Select
              placeholder="选择类型"
              style={{ width: 120 }}
              allowClear
              value={typeFilter}
              onChange={setTypeFilter}
            >
              <Option value="DEVELOPER">开发</Option>
              <Option value="DESIGNER">设计</Option>
              <Option value="QA">测试</Option>
              <Option value="ARCHITECT">架构</Option>
              <Option value="PM">产品管理</Option>
              <Option value="DEVOPS">运维</Option>
            </Select>
          </div>
        </Space>
      </Card>

      {/* Agent列表 */}
      <Card>
        <Table
          dataSource={agents}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 个Agent`,
          }}
          onRow={(record) => ({
            onClick: () => navigate(`/agents/${record.id}`),
            style: { cursor: 'pointer' },
          })}
        />
      </Card>
    </div>
  );
};

export default AgentList;
