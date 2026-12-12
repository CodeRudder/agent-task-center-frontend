/**
 * 偏好分组容器 (v113 §1.4/§1.5-2 + A'案附则)
 * 组开关=Checkbox三态(checked/indeterminate); 派生域=仅本组渲染行(活跃键), 隐藏键不参与(防"全开但组半态")
 * 组切换一次PUT该组全部typePrefs (v113 §1.5-2)
 */
import React from 'react';
import { Card, Checkbox } from 'antd';
import { NotificationPreferences } from '@/types';
import { PreferenceGroupConfig } from '@/config/notificationPrefsConfig';
import PreferenceRow from './PreferenceRow';

export interface PreferenceGroupProps {
  group: PreferenceGroupConfig;
  prefs: NotificationPreferences;
  disabled?: boolean;
  onToggleType: (type: PreferenceGroupConfig['rows'][number]['type']) => void;
  onGroupToggle: (types: readonly PreferenceGroupConfig['rows'][number]['type'][], value: boolean) => void;
}

const PreferenceGroup: React.FC<PreferenceGroupProps> = ({ group, prefs, disabled, onToggleType, onGroupToggle }) => {
  const values = group.rows.map((r) => prefs.typePrefs[r.type]);
  const onCount = values.filter(Boolean).length;
  const allOn = onCount === values.length;
  const someOn = onCount > 0;

  return (
    <Card size="small" style={{ marginBottom: 16 }} data-testid={`pref-group-${group.key}`}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 16, fontWeight: 600, color: '#1F2937' }}>{group.title}</span>
        <Checkbox
          checked={allOn}
          indeterminate={someOn && !allOn}
          disabled={disabled}
          onChange={(e) => onGroupToggle(group.rows.map((r) => r.type), e.target.checked)}
          data-testid={`pref-group-checkbox-${group.key}`}
          aria-label={`${group.title}全组开关`}
        />
      </div>
      {group.rows.map((row) => (
        <PreferenceRow
          key={row.type}
          row={row}
          checked={prefs.typePrefs[row.type]}
          disabled={disabled}
          onToggle={onToggleType}
        />
      ))}
    </Card>
  );
};

export default PreferenceGroup;
