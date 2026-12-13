/**
 * V5 Token管理页（designer v1.1，US-T1~T4）
 * Agent×Token聚合列表：状态查看/生成/轮换/撤销；列表零Token字符串（T1-AC4）
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Select, Space, Table, Tag, Tooltip, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import { agentService } from '@/services/agent.service';
import { TokenStatus, deriveTokenState } from '@/types/agent';
import type { AgentTokenIssued } from '@/types';
import type { Agent } from '@/services/agent.service';
import GenerateTokenModal from '@/components/TokenManagement/GenerateTokenModal';
import OneTimeTokenModal from '@/components/TokenManagement/OneTimeTokenModal';
import RevokeConfirmDialog from '@/components/TokenManagement/RevokeConfirmDialog';

type StatusFilter = 'all' | TokenStatus;

const PAGE_SIZE = 20;

const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }) : '—';

const relativeDays = (iso?: string | null): string | null => {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000));
  if (days <= 0) return null;
  return `${days}天后`;
};

const relativePast = (iso?: string | null) => {
  if (!iso) return '—';
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}小时前`;
  return `${Math.floor(hours / 24)}天前`;
};

const statusBadge = (state: TokenStatus) => {
  if (state === TokenStatus.ACTIVE) return <Tag color="success">● 活跃</Tag>;
  if (state === TokenStatus.EXPIRED) return <Tag color="default">● 已过期</Tag>;
  return <Tag color="default">○ 未生成</Tag>;
};

const TokenManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // 弹窗状态
  const [generateOpen, setGenerateOpen] = useState(false);
  const [presetAgentId, setPresetAgentId] = useState<string | undefined>(undefined);
  const [issuing, setIssuing] = useState(false);
  const [issuedToken, setIssuedToken] = useState<AgentTokenIssued | null>(null);
  const [issuedAgentName, setIssuedAgentName] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<Agent | null>(null);
  const [revoking, setRevoking] = useState(false);

  // fetch-all：limit=100逐页拉全量，保住"状态筛选跨全量Agent"语义
  // （Token状态是前端派生字段，后端无对应筛参；仅server分页会让筛选困在单页内）
  const loadAgents = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const limit = 100;
      const first = await agentService.getTokenAgents({ page: 1, limit });
      const collected = [...first.items];
      const totalPages = Math.min(Math.ceil(first.total / limit), 50); // 硬顶50页防护
      for (let p = 2; p <= totalPages; p += 1) {
        // eslint-disable-next-line no-await-in-loop
        const next = await agentService.getTokenAgents({ page: p, limit });
        collected.push(...next.items);
        if (next.items.length === 0) break;
      }
      setAgents(collected);
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      setLoadError(status === 403 ? '仅管理员可访问' : '加载失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  // 客户端筛选 + 排序（未生成排最后→名称）
  const rows = useMemo(() => {
    const filtered =
      statusFilter === 'all'
        ? agents
        : agents.filter((a) => deriveTokenState(a.tokenKeyId, a.apiTokenExpiresAt) === statusFilter);
    const order: Record<TokenStatus, number> = {
      [TokenStatus.ACTIVE]: 0,
      [TokenStatus.EXPIRED]: 0,
      [TokenStatus.NONE]: 1,
    };
    return [...filtered].sort(
      (a, b) => order[deriveTokenState(a.tokenKeyId, a.apiTokenExpiresAt)] - order[deriveTokenState(b.tokenKeyId, b.apiTokenExpiresAt)] || a.name.localeCompare(b.name),
    );
  }, [agents, statusFilter]);

  // expiresInDays/note：后端token端点暂无DTO解析（Dev1参数片落地前忽略），发body向前兼容
  const handleGenerate = async (
    agentId: string,
    expiresInDays: number | undefined,
    note: string,
  ) => {
    const agent = agents.find((a) => a.id === agentId);
    setIssuing(true);
    try {
      // -1(永久)不得下发：后端校验仅收7/30/90（v1.0.6已实装，200包错/td005起真400）；
      // 永久语义=省略expiresInDays（service层expiresAt:null），两代后端通用
      const body = { expiresInDays: expiresInDays === -1 ? undefined : expiresInDays, note: note || undefined };
      // 已有Token走轮换端点，否则新建
      const issued = agent?.tokenKeyId
        ? await agentService.regenerateApiToken(agentId, body)
        : await agentService.issueApiToken(agentId, body);
      setGenerateOpen(false);
      setPresetAgentId(undefined);
      setIssuedToken(issued);
      setIssuedAgentName(agent?.name ?? '');
      await loadAgents(); // 该Agent状态→活跃置顶
    } catch {
      message.error('生成失败，请稍后重试');
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await agentService.revokeApiToken(revokeTarget.id);
      message.success('Token已撤销');
      setRevokeTarget(null);
      await loadAgents(); // T3-AC4：状态回"未生成"占位
    } catch {
      message.error('撤销失败，状态未变更（以后端确认为准）');
    } finally {
      setRevoking(false);
    }
  };

  const columns: ColumnsType<Agent> = [
    {
      title: 'Agent',
      dataIndex: 'name',
      render: (_, record) => (
        <a onClick={() => navigate(`/agents/${record.id}`)}>🤖 {record.name}</a>
      ),
    },
    {
      title: 'Token状态',
      key: 'tokenStatus',
      render: (_, record) => statusBadge(deriveTokenState(record.tokenKeyId, record.apiTokenExpiresAt)),
    },
    {
      title: '创建时间',
      key: 'createdAt',
      render: (_, record) => (
        <Tooltip title={record.createdAt}>{formatDate(record.createdAt)}</Tooltip>
      ),
    },
    {
      title: '最后使用',
      key: 'lastApiAccessAt',
      render: (_, record) => relativePast(record.lastApiAccessAt),
    },
    {
      title: '过期时间',
      key: 'apiTokenExpiresAt',
      render: (_, record) => {
        const state = deriveTokenState(record.tokenKeyId, record.apiTokenExpiresAt);
        if (!record.tokenKeyId) return '—';
        if (state === TokenStatus.EXPIRED) return `已过期于${formatDate(record.apiTokenExpiresAt)}`;
        if (!record.apiTokenExpiresAt) return '—（永久）';
        const days = relativeDays(record.apiTokenExpiresAt);
        const soon = new Date(record.apiTokenExpiresAt).getTime() - Date.now() <= 7 * 24 * 3600 * 1000;
        return (
          <span style={soon ? { color: '#fa8c16' } : undefined} data-testid={soon ? 'expiry-warning' : undefined}>
            {days ?? '即将过期'}
          </span>
        );
      },
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => {
        const state = deriveTokenState(record.tokenKeyId, record.apiTokenExpiresAt);
        if (state === TokenStatus.NONE) {
          return (
            <Button
              type="link"
              onClick={() => {
                setPresetAgentId(record.id);
                setGenerateOpen(true);
              }}
            >
              生成
            </Button>
          );
        }
        return (
          <Space>
            {state === TokenStatus.EXPIRED && (
              <Button
                type="link"
                onClick={() => {
                  setPresetAgentId(record.id);
                  setGenerateOpen(true);
                }}
              >
                重新生成
              </Button>
            )}
            <Button type="link" danger onClick={() => setRevokeTarget(record)}>
              撤销
            </Button>
          </Space>
        );
      },
    },
  ];

  if (loadError) {
    return <Alert type={loadError.includes('管理员') ? 'warning' : 'error'} showIcon message={loadError} style={{ margin: 24 }} />;
  }

  return (
    <div style={{ padding: 24 }}>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Token管理</h2>
        <Space>
          <Select
            value={statusFilter}
            style={{ width: 140 }}
            onChange={(v) => setStatusFilter(v)}
            options={[
              { value: 'all', label: '全部' },
              { value: TokenStatus.NONE, label: '未生成' },
              { value: TokenStatus.ACTIVE, label: '活跃' },
              { value: TokenStatus.EXPIRED, label: '已过期' },
            ]}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setPresetAgentId(undefined);
              setGenerateOpen(true);
            }}
          >
            生成Token
          </Button>
        </Space>
      </Space>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={{
          pageSize: PAGE_SIZE,
          pageSizeOptions: [10, 20, 50, 100], // v1.0.21 R3: 显式钉≤100（size changer关闭, 钉为文档性契约）
          showSizeChanger: false,
          showTotal: (t) => `共 ${t} 个Agent`,
        }}
        locale={{
          emptyText: agents.length === 0 ? '先创建Agent才能生成Token' : '当前筛选下无结果',
        }}
      />

      <GenerateTokenModal
        open={generateOpen}
        agents={agents}
        initialAgentId={presetAgentId}
        issuing={issuing}
        onCancel={() => {
          setGenerateOpen(false);
          setPresetAgentId(undefined);
        }}
        onGenerate={handleGenerate}
      />
      <OneTimeTokenModal
        open={issuedToken !== null}
        token={issuedToken}
        agentName={issuedAgentName}
        onClose={() => setIssuedToken(null)} // 关闭即销毁内存明文（T2-AC3）
      />
      <RevokeConfirmDialog
        open={revokeTarget !== null}
        agentName={revokeTarget?.name ?? ''}
        confirming={revoking}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
      />
    </div>
  );
};

export default TokenManagementPage;
