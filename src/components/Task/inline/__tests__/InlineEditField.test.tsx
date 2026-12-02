/**
 * U1内联编辑字段单测（FE批线第8项）
 * should_xxx_when_xxx规范；覆盖：失焦防抖提交/显式保存/409草稿保留/版本缺失拦截/取消还原
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import InlineEditField from '../InlineEditField';

const commit = vi.fn().mockResolvedValue(undefined);

const renderField = (overrides: Partial<React.ComponentProps<typeof InlineEditField>> = {}) =>
  render(
    <InlineEditField
      field="title"
      value="原标题"
      version={3}
      onCommit={commit}
      renderDisplay={(v) => <span>{v}</span>}
      {...overrides}
    />,
  );

describe('InlineEditField', () => {
  beforeEach(() => { vi.clearAllMocks(); commit.mockResolvedValue(undefined); });

  it('should_enter_edit_mode_when_display_clicked', () => {
    renderField();
    fireEvent.click(screen.getByTestId('inline-field-title'));
    expect(screen.getByTestId('inline-edit-title')).toBeInTheDocument();
  });

  it('should_commit_on_blur_after_debounce_when_single_line', async () => {
    vi.useFakeTimers();
    renderField();
    fireEvent.click(screen.getByTestId('inline-field-title'));
    const input = screen.getByDisplayValue('原标题');
    fireEvent.change(input, { target: { value: '新标题' } });
    fireEvent.blur(input);
    await vi.advanceTimersByTimeAsync(500);
    expect(commit).toHaveBeenCalledWith('title', '新标题', 3);
    vi.useRealTimers();
  });

  it('should_commit_immediately_on_explicit_save', async () => {
    renderField({ field: 'description', multiline: true, value: '原描述' });
    fireEvent.click(screen.getByTestId('inline-field-description'));
    fireEvent.change(screen.getByDisplayValue('原描述'), { target: { value: '新描述' } });
    fireEvent.click(screen.getByTestId('inline-save-description'));
    await waitFor(() => expect(commit).toHaveBeenCalledWith('description', '新描述', 3));
  });

  it('should_keep_draft_when_commit_rejects', async () => {
    commit.mockRejectedValueOnce(new Error('inline-commit-failed'));
    renderField();
    fireEvent.click(screen.getByTestId('inline-field-title'));
    fireEvent.change(screen.getByDisplayValue('原标题'), { target: { value: '草稿标题' } });
    fireEvent.click(screen.getByTestId('inline-save-title'));
    await waitFor(() => expect(screen.getByTestId('inline-error-title')).toBeInTheDocument());
    expect((screen.getByDisplayValue('草稿标题') as HTMLInputElement).value).toBe('草稿标题');
  });

  it('should_block_commit_without_version', async () => {
    renderField({ version: undefined });
    fireEvent.click(screen.getByTestId('inline-field-title'));
    fireEvent.change(screen.getByDisplayValue('原标题'), { target: { value: 'X' } });
    fireEvent.click(screen.getByTestId('inline-save-title'));
    await waitFor(() => expect(screen.getByTestId('inline-error-title')).toBeInTheDocument());
    expect(commit).not.toHaveBeenCalled();
  });

  it('should_restore_value_when_cancel_clicked', () => {
    renderField();
    fireEvent.click(screen.getByTestId('inline-field-title'));
    fireEvent.change(screen.getByDisplayValue('原标题'), { target: { value: '临时' } });
    const buttons = screen.getAllByRole('button');
    fireEvent.click(buttons[buttons.length - 1]); // 取消按钮
    expect(screen.getByTestId('inline-field-title')).toBeInTheDocument();
    expect(screen.getByText('原标题')).toBeInTheDocument();
    expect(commit).not.toHaveBeenCalled();
  });

  it('should_not_commit_when_value_unchanged_on_blur', async () => {
    vi.useFakeTimers();
    renderField();
    fireEvent.click(screen.getByTestId('inline-field-title'));
    fireEvent.blur(screen.getByDisplayValue('原标题'));
    await vi.advanceTimersByTimeAsync(600);
    expect(commit).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
