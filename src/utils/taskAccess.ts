/**
 * P3-01（QA复验候选2立案，PM 06:47裁决）：FE写面权限谓词——与BE task-access.ts canAccessTask
 * 终裁谓词严格镜像（creator ∨ assignee ∨ admin，全写面update/updateProgress/updateStatus唯一判据）。
 * 非属主(role=user)任务详情只读态：流转入口按此渲染，403不可达；通用操作不在本谓词范围。
 */
import { UserRole } from '@/types/auth';
import type { User } from '@/types/auth';
import type { Task } from '@/types/task';

export const canWriteTask = (
  user: Pick<User, 'id' | 'role'> | null | undefined,
  task: Pick<Task, 'createdBy' | 'assigneeId'>
): boolean => {
  if (!user) return false;
  return (
    task.createdBy === user.id ||
    (task.assigneeId != null && task.assigneeId === user.id) ||
    user.role === UserRole.ADMIN
  );
};
