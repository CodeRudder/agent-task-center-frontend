/**
 * @提及渲染（V5.0文本语法版，评审会pre-converged）。
 * 实现红线（architect 12-01）：严禁 regex→span→innerHTML 注入路径——
 * 会破坏 dangerouslySetInnerHTML=0 的 US-004 安全不变量。
 * 正确做法：split 成 文本段/提及段 数组，JSX map 渲染 span（纯插值）。
 *
 * 注：自CommentList迁出（v1.0.24候选⑤ B2 react-refresh/only-export-components——
 * 组件文件仅export组件；常量导出经allowConstantExport豁免不受影响）。
 */
import React from 'react';

export const renderContentWithMentions = (content: string): React.ReactNode => {
  // 捕获组分割：提及段以@开头，后接中英文/数字/下划线/连字符
  const segments = content.split(/(@[A-Za-z0-9_\u4e00-\u9fa5-]+)/g);
  return segments.map((seg, i) =>
    seg.startsWith('@') && seg.length > 1 ? (
      <span
        key={i}
        data-mention={seg}
        style={{ color: '#1677ff', fontWeight: 500 }}
      >
        {seg}
      </span>
    ) : (
      <React.Fragment key={i}>{seg}</React.Fragment>
    ),
  );
};
