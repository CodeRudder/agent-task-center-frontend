/**
 * U1 内联编辑字段（FE批线第8项，决策010-U1可拆）
 * 设计冻结U1：单行字段失焦自动提交（500ms防抖可配置），描述字段显式保存；
 * 提交协议=字段级PATCH+expectedVersion（D1）；409=无force覆盖（D3）→toast+loadTask自愈，
 * 本地输入保留（草稿区语义）；status禁入（D2）——本组件不受理status
 */
import React, { useEffect, useRef, useState } from 'react';
import { Button, Input, InputNumber, Select, DatePicker, Spin } from 'antd';
import { EditOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Task } from '@/types/task';

export interface InlineEditFieldProps {
  /** 字段名（U1六可编辑字段之一，status禁入由调用方保证） */
  field: 'title' | 'description' | 'priority' | 'progress' | 'dueDate' | 'assigneeId';
  value: Task['title' | 'description' | 'priority' | 'progress' | 'dueDate' | 'assigneeId'];
  version: number | undefined;
  label?: string;
  /** 渲染为多行文本域（描述字段显式保存） */
  multiline?: boolean;
  /** 失焦自动提交防抖ms（默认500，可配置）；multiline显式保存模式忽略 */
  debounceMs?: number;
  options?: { value: string | number; label: string }[];
  onCommit: (field: InlineEditFieldProps['field'], value: unknown, version: number) => Promise<void>;
  disabled?: boolean;
  renderDisplay: (value: InlineEditFieldProps['value']) => React.ReactNode;
}

const InlineEditField: React.FC<InlineEditFieldProps> = ({
  field,
  value,
  version,
  multiline,
  debounceMs = 500,
  options,
  onCommit,
  disabled,
  renderDisplay,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<unknown>(value);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef<unknown>(value);

  useEffect(() => {
    if (!editing) { setDraft(value); draftRef.current = value; }
  }, [value, editing]);

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  const commit = async (submitValue: unknown) => {
    if (typeof version !== 'number') { setError('版本信息未加载，请刷新后重试'); return; }
    setSubmitting(true);
    setError(null);
    try {
      await onCommit(field, submitValue, version);
      setEditing(false);
    } catch {
      // 409/校验错误：本地草稿保留（D3草稿区语义），错误由store层toast直读API details（D2）
      setError('提交未生效，输入已保留，请核对后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const scheduleCommit = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    // 未变更不提交：避免no-op PATCH引发版本空转（乐观锁语义下无意义写）
    if (draftRef.current === value) return;
    debounceRef.current = setTimeout(() => commit(draftRef.current), debounceMs);
  };

  const beginEdit = () => { if (!disabled) { setDraft(value); draftRef.current = value; setEditing(true); } };

  const cancel = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setDraft(value); draftRef.current = value; setEditing(false); setError(null);
  };

  if (!editing) {
    return (
      <span
        data-testid={`inline-field-${field}`}
        onClick={beginEdit}
        style={{ cursor: disabled ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
      >
        {renderDisplay(value)}
        {!disabled && <EditOutlined style={{ color: '#999', fontSize: 12 }} />}
      </span>
    );
  }

  return (
    <span data-testid={`inline-edit-${field}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {multiline ? (
        <Input.TextArea
          autoFocus
          rows={4}
          value={String(draft ?? '')}
          onChange={(e) => { setDraft(e.target.value); draftRef.current = e.target.value; }}
          style={{ minWidth: 360 }}
        />
      ) : options ? (
        <Select
          autoFocus
          value={draft as string | number}
          options={options}
          onChange={(v) => { setDraft(v); draftRef.current = v; }}
          style={{ minWidth: 140 }}
        />
      ) : field === 'progress' ? (
        <InputNumber
          autoFocus
          min={0}
          max={100}
          value={draft as number}
          onChange={(v) => { setDraft(v ?? 0); draftRef.current = v ?? 0; }}
        />
      ) : field === 'dueDate' ? (
        <DatePicker
          autoFocus
          value={draft ? dayjs(String(draft)) : null}
          onChange={(d) => { const v = d ? d.toISOString() : undefined; setDraft(v); draftRef.current = v; }}
        />
      ) : (
        <Input
          autoFocus
          value={String(draft ?? '')}
          onChange={(e) => { setDraft(e.target.value); draftRef.current = e.target.value; }}
          onBlur={() => scheduleCommit()}
          onPressEnter={() => commit(draftRef.current)}
          style={{ minWidth: 240 }}
        />
      )}
      {/* 描述（multiline）显式保存；单行字段亦有显式按钮兜底 */}
      <Button
        type="primary"
        size="small"
        icon={<CheckOutlined />}
        loading={submitting}
        onClick={() => { if (debounceRef.current) clearTimeout(debounceRef.current); commit(draftRef.current); }}
        data-testid={`inline-save-${field}`}
      >
        保存
      </Button>
      <Button size="small" icon={<CloseOutlined />} onClick={cancel} />
      {submitting && <Spin size="small" />}
      {error && <span style={{ color: '#cf1322', fontSize: 12 }} data-testid={`inline-error-${field}`}>{error}</span>}
    </span>
  );
};

export default InlineEditField;
