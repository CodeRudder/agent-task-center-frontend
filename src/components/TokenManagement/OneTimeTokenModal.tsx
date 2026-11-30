/**
 * V5 一次性Token展示弹窗（designer v1.1 §3.2）
 * 安全约束：明文仅存于本组件链路内存，禁止写入store/localStorage/日志；关闭即销毁（T2-AC3）
 */
import React, { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal } from 'antd';
import type { AgentTokenIssued } from '@/types';

interface OneTimeTokenModalProps {
  open: boolean;
  token: AgentTokenIssued | null;
  agentName: string;
  /** 唯一的正常出口：用户确认已保存后关闭（父组件需同步清空token内存） */
  onClose: () => void;
}

const OneTimeTokenModal: React.FC<OneTimeTokenModalProps> = ({
  open,
  token,
  agentName,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setConfirmVisible(false);
    }
  }, [open]);

  // ESC→防误关二次确认（规格3.2）：自管理keydown（antd内建ESC直接关闭，不满足防误关语义）
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmVisible) {
        setConfirmVisible(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, confirmVisible]);

  const expiryText = token
    ? token.expiresAt
      ? `有效期至 ${new Date(token.expiresAt).toLocaleDateString('zh-CN')}`
      : '永久有效'
    : '';

  const handleCopyFallback = () => {
    // T2-AC1：clipboard API不可用时手动选中整行，由用户Ctrl+C
    const el = document.getElementById('v5-onetime-token-value') as HTMLInputElement | null;
    el?.select();
  };

  const handleCopy = async () => {
    if (!token) return;
    if (!navigator.clipboard) {
      handleCopyFallback();
      return;
    }
    try {
      await navigator.clipboard.writeText(token.token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      handleCopyFallback();
    }
  };

  return (
    <Modal
      open={open}
      title="⚠ Token已生成 — 仅本次显示"
      keyboard={false}
      closable={false}
      maskClosable={false}
      footer={null}
    >
      {token && (
        <>
          <Input
            id="v5-onetime-token-value"
            readOnly
            value={token.token}
            onFocus={(e) => e.target.select()}
            style={{ fontFamily: 'Fira Code, monospace', marginBottom: 12 }}
          />
          <div style={{ marginBottom: 8, color: '#666' }}>
            所属: {agentName} · {expiryText}
          </div>
          <Alert
            type="warning"
            showIcon
            message="关闭后无法再次查看"
            description="服务器仅存SHA-256哈希，无法找回明文。"
            style={{ marginBottom: 16 }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <Button type="default" onClick={handleCopy}>
              {copied ? '✓ 已复制' : '📋 复制'}
            </Button>
            <Button type="primary" onClick={onClose}>
              我已安全保存
            </Button>
          </div>
        </>
      )}

      {/* 防误关二次确认（T2-AC2） */}
      <Modal
        open={confirmVisible}
        title="确认关闭？"
        okText="确认关闭"
        cancelText="再看看"
        onOk={() => {
          setConfirmVisible(false);
          onClose();
        }}
        onCancel={() => setConfirmVisible(false)}
      >
        Token关闭后无法再次查看，丢失需撤销重新生成。确认已保存？
      </Modal>
    </Modal>
  );
};

export default OneTimeTokenModal;
