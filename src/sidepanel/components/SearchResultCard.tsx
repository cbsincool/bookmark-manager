import React from 'react';
import type { SearchResult } from '@/shared/types';
import { t } from '../i18n';

interface SearchResultCardProps {
  readonly result: SearchResult;
  readonly isRecommended?: boolean;
  /** 多选模式：点击卡片主体切换勾选，而不是打开链接 */
  readonly isSelecting?: boolean;
  readonly isSelected?: boolean;
  readonly onToggleSelect?: (id: string) => void;
}

export function SearchResultCard({
  result,
  isRecommended,
  isSelecting = false,
  isSelected = false,
  onToggleSelect,
}: SearchResultCardProps) {
  const { bookmark, hybridScore } = result;

  const toggle = () => onToggleSelect?.(bookmark.id);

  return (
    <div className="result-card" data-selected={isSelected}>
      <button
        type="button"
        onClick={toggle}
        className="select-btn"
        aria-label={t('search.selectItem')}
        aria-pressed={isSelected}
      >
        <span className="select-box" aria-hidden="true">
          {isSelected ? '✓' : ''}
        </span>
      </button>

      <a
        href={bookmark.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={
          isSelecting
            ? (e) => {
                e.preventDefault();
                toggle();
              }
            : undefined
        }
        className="flex min-w-0 flex-1 gap-2.5"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-gray-800">
              {isRecommended && (
                <span className="mr-1 text-[10px] text-primary" aria-hidden="true">
                  ★
                </span>
              )}
              {bookmark.title || 'Untitled'}
            </span>
            <span className="tabular flex-none text-[10px] text-gray-400">
              {Math.round(hybridScore * 100)}%
            </span>
          </span>

          <span className="mt-0.5 block truncate font-mono text-[10px] text-gray-400">
            {prettyUrl(bookmark.url)}
          </span>

          {bookmark.path && (
            <span className="mt-1 flex items-center gap-1 text-[10px] text-gray-400">
              <span className="tree-icon" aria-hidden="true">📁</span>
              <span className="truncate">{bookmark.path}</span>
            </span>
          )}
        </span>
      </a>
    </div>
  );
}

/** 去掉协议和末尾斜杠，让域名和路径先被看见 */
function prettyUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
