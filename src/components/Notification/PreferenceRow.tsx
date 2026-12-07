/**
 * 偏好单行 (v113 §1.4/§1.5-1: Switch行 48px高; 乐观保存在store, 失败Toast由页面承接)
 */
import React from 'react';
import { Switch, Tag } from 'antd';
import { PreferenceRowConfig } from '@/config/notificationPrefsConfig';

export interface PreferenceRowProps {
  row: PreferenceRowConfig;
  checked: boolean;
  disabled?: boolean;
  onToggle: (type: PreferenceRowConfig['type']) => void;
}

const PreferenceRow: React.FC<PreferenceRowProps> = ({ row, checked, disabled, onToggle }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
      padding: '6px 0',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div>
        <div style={{ fontSize: 14, color: '#1F2937' }}>{row.label}</div>
        <div style={{ fontSize: 12, color: '#6B7280' }}>{row.description}</div>
      </div>
      {row.highPriority && (
        <Tag style={{ marginInlineStart: 0, fontSize: 12, color: '#991B1B', background: '#FEE2E2', borderColor: 'transparent' }}>
          高优
        </Tag>
      )}
    </div>
    <Switch
      checked={checked}
      disabled={disabled}
      onChange={() => onToggle(row.type)}
      data-testid={`pref-switch-${row.type}`}
      aria-label={`${row.label}开关`}
    />
  </div>
);

export default PreferenceRow;
