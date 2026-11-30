/**
 * DeleteConfirmationDialog测试（V5重写：当前行为断言，替代2026-03-06隔离版）
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import DeleteConfirmationDialog from '..';

const renderDialog = (props: Partial<Parameters<typeof DeleteConfirmationDialog>[0]> = {}) => {
  const onClose = vi.fn();
  const onConfirm = vi.fn();
  render(
    <DeleteConfirmationDialog
      isOpen
      title="确认删除任务"
      message="确定要删除此任务吗？此操作不可恢复。"
      onClose={onClose}
      onConfirm={onConfirm}
      {...props}
    />,
  );
  return { onClose, onConfirm };
};

describe('DeleteConfirmationDialog', () => {
  it('should_render_title_and_message_when_open', () => {
    renderDialog();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('确认删除任务')).toBeInTheDocument();
    expect(screen.getByText('确定要删除此任务吗？此操作不可恢复。')).toBeInTheDocument();
  });

  it('should_not_render_when_closed', () => {
    renderDialog({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should_render_item_info_rows', () => {
    renderDialog({
      itemInfo: [
        { label: '任务名', value: '实现登录页' },
        { label: '负责人', value: 'dev1' },
      ],
    });
    expect(screen.getByText('任务名')).toBeInTheDocument();
    expect(screen.getByText('实现登录页')).toBeInTheDocument();
    expect(screen.getByText('负责人')).toBeInTheDocument();
    expect(screen.getByText('dev1')).toBeInTheDocument();
  });

  it('should_call_onConfirm_with_default_confirm_text', () => {
    const { onConfirm } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: /确\s*认\s*删\s*除/ }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('should_support_custom_confirm_text', () => {
    const { onConfirm } = renderDialog({ confirmText: '确认撤销' });
    fireEvent.click(screen.getByRole('button', { name: /确\s*认\s*撤\s*销/ }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('should_call_onClose_on_cancel', () => {
    const { onClose } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should_disable_buttons_while_loading', () => {
    renderDialog({ loading: true });
    expect(screen.getByRole('button', { name: /确\s*认\s*删\s*除/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /取\s*消/ })).toBeDisabled();
  });

  it('should_apply_danger_styling_by_default', () => {
    renderDialog();
    const iconWrap = screen.getByRole('dialog').querySelector('.bg-red-100');
    expect(iconWrap).toBeInTheDocument();
  });
});
