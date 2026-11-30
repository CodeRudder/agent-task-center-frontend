/**
 * V5 撤销Token确认弹窗（designer v1.1 §4，T3-AC2原文文案）
 * 不乐观更新：以后端确认为准，失败状态不变（T3-AC4）
 */
import React from 'react';
import { Modal } from 'antd';

interface RevokeConfirmDialogProps {
  open: boolean;
  agentName: string;
  confirming?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const RevokeConfirmDialog: React.FC<RevokeConfirmDialogProps> = ({
  open,
  agentName,
  confirming,
  onCancel,
  onConfirm,
}) => (
  <Modal
    open={open}
    title="确认撤销Token？"
    okText="确认撤销"
    okButtonProps={{ danger: true }}
    cancelText="取消"
    confirmLoading={confirming}
    onCancel={onCancel}
    onOk={onConfirm}
  >
    撤销后
    <strong>该Agent将立即失去API访问能力</strong>
    （记录删除+缓存清除，API调用立即401）。所属: {agentName}
  </Modal>
);

export default RevokeConfirmDialog;
