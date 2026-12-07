/**
 * 免打扰设置区 (v113 §1.4/§1.5-3/§1.5-4 + ADR-017 §4纯FE语义)
 * 主开关/高优静默=单字段乐观; 时段=显式「保存时段」按钮(双字段+校验不乐观, AC-P4)
 * start==end内联错误; 未保存离开→beforeunload确认(AC-P7)
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Checkbox, Switch } from 'antd';
import { TimePicker } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { NotificationDndPrefs } from '@/types';
import { DND_DEFAULT_RANGE } from '@/config/notificationPrefsConfig';

export interface DndSectionProps {
  dnd: NotificationDndPrefs;
  saving: boolean;
  onToggleEnabled: () => void;
  onMuteHighPriorityChange: (value: boolean) => void;
  onSaveRange: (range: { start: string; end: string }) => Promise<void>;
}

const toDayjs = (v: string | undefined, fallback: string): Dayjs => dayjs(v || fallback, 'HH:mm');

const DndSection: React.FC<DndSectionProps> = ({ dnd, saving, onToggleEnabled, onMuteHighPriorityChange, onSaveRange }) => {
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  // 未保存的本地区间(dirty判定基准=服务端值)
  const saved = useMemo(
    () => [toDayjs(dnd.start, DND_DEFAULT_RANGE.start), toDayjs(dnd.end, DND_DEFAULT_RANGE.end)] as [Dayjs, Dayjs],
    [dnd.start, dnd.end],
  );
  const dirty = !!range && (range[0]?.format('HH:mm') !== saved[0].format('HH:mm') || range[1]?.format('HH:mm') !== saved[1].format('HH:mm'));

  const startStr = range?.[0]?.format('HH:mm') ?? dnd.start;
  const endStr = range?.[1]?.format('HH:mm') ?? dnd.end;
  const invalid = startStr === endStr;

  // AC-P7: 有未保存更改时拦截页面卸载
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const handleSave = async () => {
    if (invalid || !range?.[0] || !range[1]) return;
    await onSaveRange({ start: range[0].format('HH:mm'), end: range[1].format('HH:mm') });
    setRange(null); // 保存成功清编辑态
  };

  return (
    <Card
      size="small"
      title={
        <span style={{ fontSize: 16, fontWeight: 600 }}>
          <span style={{ marginRight: 6 }}>🌙</span>免打扰时段
        </span>
      }
      extra={
        <Switch
          checked={dnd.enabled}
          onChange={onToggleEnabled}
          disabled={saving}
          data-testid="dnd-enabled-switch"
          aria-label="免打扰主开关"
        />
      }
      style={{ marginBottom: 16 }}
      data-testid="dnd-section"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 14, color: '#1F2937' }}>每日</span>
        <TimePicker.RangePicker
          format="HH:mm"
          minuteStep={5}
          allowClear={false}
          order={false}
          disabled={saving}
          value={[range?.[0] ?? saved[0], range?.[1] ?? saved[1]]}
          onChange={(vals) => setRange(vals && vals[0] && vals[1] ? [vals[0], vals[1]] : null)}
          data-testid="dnd-range-picker"
          aria-label="免打扰时段选择"
        />
        <span style={{ fontSize: 14, color: '#1F2937' }}>至</span>
        <Button
          type="primary"
          size="small"
          disabled={saving || !dirty || invalid}
          onClick={handleSave}
          data-testid="dnd-save-button"
        >
          保存时段
        </Button>
      </div>
      {invalid && (
        <div style={{ marginTop: 8, fontSize: 13, color: '#B91C1C' }} data-testid="dnd-range-error">
          开始与结束时间不能相同
        </div>
      )}
      {dirty && !invalid && (
        <div style={{ marginTop: 8, fontSize: 13, color: '#92400E' }} data-testid="dnd-unsaved-hint">
          有未保存的时段更改，离开页面前请先保存
        </div>
      )}
      <div style={{ marginTop: 12 }}>
        <Checkbox
          checked={dnd.muteHighPriority}
          disabled={saving}
          onChange={(e) => onMuteHighPriorityChange(e.target.checked)}
          data-testid="dnd-mute-high-priority"
        >
          高优通知（指派/@提及）也静默
        </Checkbox>
      </div>
      <div style={{ marginTop: 8, fontSize: 12, color: '#6B7280' }}>
        ⓘ 免打扰期间通知照常入站，仅铃铛角标暂停实时提醒
      </div>
    </Card>
  );
};

export default DndSection;
