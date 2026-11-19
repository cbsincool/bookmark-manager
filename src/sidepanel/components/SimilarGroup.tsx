import React from 'react';
import type { SearchResultGroup } from '@/shared/types';
import { SearchResultCard } from './SearchResultCard';
import { t } from '../i18n';

interface SimilarGroupProps {
  readonly group: SearchResultGroup;
  readonly onToggle: () => void;
  readonly isSelecting: boolean;
  readonly selectedIds: readonly string[];
  readonly onToggleSelect: (id: string) => void;
}

export function SimilarGroup({
  group,
  onToggle,
  isSelecting,
  selectedIds,
  onToggleSelect,
}: SimilarGroupProps) {
  return (
    <div className="space-y-1.5">
      <SearchResultCard
        result={group.representative}
        isRecommended
        isSelecting={isSelecting}
        isSelected={selectedIds.includes(group.representative.bookmark.id)}
        onToggleSelect={onToggleSelect}
      />

      {group.similar.length > 0 && (
        <button
          onClick={onToggle}
          className="flex w-full items-center gap-1.5 px-1 py-1 text-left text-[11px] text-gray-500 transition-colors hover:text-primary"
        >
          <span
            className={`inline-block text-[9px] transition-transform duration-200 ${
              group.isExpanded ? '' : '-rotate-90'
            }`}
            aria-hidden="true"
          >
            ▾
          </span>
          {t('search.similarCount', { count: group.similar.length })}
        </button>
      )}

      {group.isExpanded && (
        <div className="ml-2 space-y-1.5 border-l border-outline pl-3">
          {group.similar.map((result) => (
            <SearchResultCard
              key={result.bookmark.id}
              result={result}
              isSelecting={isSelecting}
              isSelected={selectedIds.includes(result.bookmark.id)}
              onToggleSelect={onToggleSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}
