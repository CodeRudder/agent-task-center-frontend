/**
 * V5 生成Token弹窗（designer v1.1 §3.1）
 * T4-AC1：有效期7/30/90/永久（默认永久）；T2-AC4：已有Token时轮换二次确认
 */
import React, { useState } from 'react';
import { Form, Input, Modal, Radio, Select } from 'antd';
import type { Agent } from '@/services/agent.service';

export const EXPIRY_OPTIONS = [
  { value: 7, label: '7天' },
  { value: 30, label: '30天' },
  { value: 90, label: '90天' },
  { value: -1, label: '永久' },
] as const;

interface GenerateTokenModalProps {
  open: boolean;
  agents: Agent[];
  /** 行内[生成]/[重新生成]入口时预选 */
  initialAgentId?: string;
  issuing?: boolean;
  onCancel: () => void;
  onGenerate: (agentId: string, expiresInDays: number | undefined, note: string) => void;
}

const GenerateTokenModal: React.FC<GenerateTokenModalProps> = ({
  open,
  agents,
  initialAgentId,
  issuing,
  onCancel,
  onGenerate,
}) => {
  const [form] = Form.useForm();
  const [rotationConfirm, setRotationConfirm] = useState<Agent | null>(null);

  const handleFinish = (values: { agentId: string; expiry: number; note?: string }) => {
    const agent = agents.find((a) => a.id === values.agentId);
    // T2-AC4：已持有Token（活跃/已过期）→ 轮换二次确认
    if (agent?.tokenKeyId) {
      setRotationConfirm(agent);
      return;
    }
    submit(values.agentId, values.expiry, values.note ?? '');
  };

  const submit = (agentId: string, expiry: number, note: string) => {
    setRotationConfirm(null);
    // -1=永久 → undefined（expires_at=null，T4-AC1）
    onGenerate(agentId, expiry === -1 ? undefined : expiry, note);
  };

  return (
    <Modal
      open={open}
      title="生成Token"
      okText="生成"
      cancelText="取消"
      confirmLoading={issuing}
      onCancel={onCancel}
      onOk={() => form.submit()}
    >
      {/* key随open/预选agent翻转→每次打开重挂载Form，initialValues重新生效 */}
      <Form
        key={open ? `open-${initialAgentId ?? 'none'}` : 'closed'}
        form={form}
        layout="vertical"
        initialValues={{ expiry: -1, ...(initialAgentId ? { agentId: initialAgentId } : {}) }}
        onFinish={handleFinish}
      >
        <Form.Item
          name="agentId"
          label="所属Agent"
          rules={[{ required: true, message: '请选择Agent' }]}
        >
          <Select
            placeholder="搜索选择Agent"
            showSearch
            optionFilterProp="label"
            options={agents.map((a) => ({ value: a.id, label: a.name }))}
          />
        </Form.Item>
        <Form.Item name="expiry" label="有效期">
          <Radio.Group>
            {EXPIRY_OPTIONS.map((opt) => (
              <Radio key={opt.value} value={opt.value}>
                {opt.label}
              </Radio>
            ))}
          </Radio.Group>
        </Form.Item>
        <Form.Item
          name="note"
          label="备注"
          rules={[{ max: 64, message: '备注最多64字符' }]}
        >
          <Input placeholder="选填，≤64字符" maxLength={64} />
        </Form.Item>
      </Form>

      {/* 轮换确认（T2-AC4原文文案） */}
      <Modal
        open={rotationConfirm !== null}
        title="确认轮换Token？"
        okText="确认生成"
        cancelText="取消"
        onOk={() => {
          if (rotationConfirm) {
            const vals = form.getFieldsValue();
            submit(rotationConfirm.id, vals.expiry, vals.note ?? '');
          }
        }}
        onCancel={() => setRotationConfirm(null)}
      >
        该Agent已持有Token。生成新Token后
        <strong>旧Token立即失效</strong>
        ，使用旧Token的服务将立刻失去访问。确认继续？
      </Modal>
    </Modal>
  );
};

export default GenerateTokenModal;
