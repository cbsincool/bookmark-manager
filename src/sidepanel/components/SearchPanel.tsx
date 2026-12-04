import React, { useEffect, useMemo, useState } from 'react';
import { useSearchStore } from '../stores/searchStore';
import { useSearch } from '../hooks/useSearch';
import { SimilarGroup } from './SimilarGroup';
import { MoveToFolderDialog, type FolderChoice } from './MoveToFolderDialog';
import { t } from '../i18n';

/** 二次确认的有效期：超时后按钮退回「删除」，避免误触 */
const CONFIRM_TIMEOUT_MS = 5000;
/** 删除结果提示自动消失 */
const STATUS_TIMEOUT_MS = 4500;

type Status = { readonly kind: 'ok' | 'error'; readonly text: string };

export function SearchPanel() {
  const {
    query,
    sections,
    isLoading,
    searchError,
    semanticUnavailable,
    setQuery,
    setSections,
    setSearchError,
    setSemanticUnavailable,
    toggleGroup,
    toggleSection,
    removeBookmarks,
    applyMovedPath,
  } = useSearchStore();
  const { search } = useSearch();

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const totalResults = sections.reduce((sum, section) => sum + sectionCount(section), 0);

  /** 「全选」只覆盖当前看得见的条目，折叠区里没露面的书签不参与批量删除 */
  const visibleIds = useMemo(
    () =>
      sections.flatMap((section) => {
        if (!section.isExpanded) return [];
        return section.groups.flatMap((group) => [
          group.representative.bookmark.id,
          ...(group.isExpanded ? group.similar.map((r) => r.bookmark.id) : []),
        ]);
      }),
    [sections],
  );

  const allSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), CONFIRM_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), STATUS_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds([]);
    setConfirming(false);
    setMoveOpen(false);
  };

  const enterSelection = () => {
    setSelectionMode(true);
    setSelectedIds([]);
    setConfirming(false);
    setStatus(null);
  };

  const toggleSelect = (id: string) => {
    // 直接点卡片上的勾选框也进入多选模式，不必先找「批量选择」
    setSelectionMode(true);
    setConfirming(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    setConfirming(false);
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    exitSelection();
    setStatus(null);
    setSearchError(null);
    setSemanticUnavailable(false);
    search(value);
  };

  const handleClear = () => {
    setQuery('');
    setSections([]);
    exitSelection();
    setStatus(null);
    setSearchError(null);
    setSemanticUnavailable(false);
  };

  const handleDelete = async () => {
    if (selectedIds.length === 0 || isDeleting) return;

    // 第一次点击只进入确认态，第二次才真的删
    if (!confirming) {
      setConfirming(true);
      return;
    }

    setIsDeleting(true);
    setConfirming(false);
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'DELETE_BOOKMARKS',
        ids: selectedIds,
      });

      if (!resp?.success) {
        setStatus({
          kind: 'error',
          text: t('search.deleteFailed', { error: resp?.error ?? t('search.unknownError') }),
        });
        return;
      }

      const { deletedIds, failedIds } = resp.data as {
        deletedIds: string[];
        failedIds: string[];
      };

      removeBookmarks(deletedIds);

      if (failedIds.length > 0) {
        setSelectedIds(failedIds);
        setStatus({
          kind: 'error',
          text: t('search.deletePartial', { count: failedIds.length }),
        });
      } else {
        exitSelection();
        setStatus({ kind: 'ok', text: t('search.deleteSuccess', { count: deletedIds.length }) });
      }
    } catch (err) {
      setStatus({ kind: 'error', text: t('search.deleteFailed', { error: String(err) }) });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMoved = (
    movedIds: readonly string[],
    folder: FolderChoice,
    failed: number,
  ) => {
    setMoveOpen(false);
    applyMovedPath(movedIds, folder.path);

    if (failed > 0) {
      const moved = new Set(movedIds);
      setSelectedIds((prev) => prev.filter((id) => !moved.has(id)));
      setStatus({ kind: 'error', text: t('search.movePartial', { count: failed }) });
      return;
    }

    exitSelection();
    setStatus({
      kind: 'ok',
      text: t('search.moveSuccess', { count: movedIds.length, folder: folder.path }),
    });
  };

  return (
    <div className="flex min-h-full flex-col gap-3 p-4">
      <div className="search-box">
        <span className="search-glyph" aria-hidden="true">
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5 14 14" />
          </svg>
        </span>
        <input
          type="text"
          value={query}
          onChange={handleQueryChange}
          placeholder={t('search.placeholder')}
          className="search-input"
          aria-label={t('search.placeholder')}
        />
        {isLoading ? (
          <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        ) : (
          query && (
            <button
              onClick={handleClear}
              className="search-clear"
              aria-label={t('search.clear')}
            >
              ×
            </button>
          )
        )}
      </div>

      <div className="flex min-h-[22px] items-center justify-between gap-2 px-1">
        <p className="truncate text-[11px] text-gray-500">
          {selectionMode
            ? t('search.selectHint')
            : query
              ? t('search.resultCount', { count: totalResults })
              : t('search.hint')}
        </p>
        {totalResults > 0 && (
          <button
            onClick={selectionMode ? toggleSelectAll : enterSelection}
            className="select-mode-btn"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <rect x="2.5" y="2.5" width="11" height="11" rx="3" />
              <path d="M5.3 8.2 7.2 10l3.5-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {selectionMode
              ? allSelected
                ? t('search.clearSelection')
                : t('search.selectAll')
              : t('search.selectMode')}
          </button>
        )}
      </div>

      {searchError && (
        <div className="banner banner-error">
          {t('search.failed', { error: searchError })}
        </div>
      )}

      {semanticUnavailable && !searchError && (
        <div className="banner banner-warn">{t('search.degraded')}</div>
      )}

      {status && (
        <div className={`banner ${status.kind === 'ok' ? 'banner-ok' : 'banner-error'}`}>
          {status.text}
        </div>
      )}

      {isLoading && query && totalResults === 0 && (
        <div className="flex items-center justify-center gap-2 py-10 text-[11px] text-gray-400">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          {t('search.searching')}
        </div>
      )}

      {totalResults === 0 && query && !isLoading && !searchError && (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-[15px] text-gray-300">
            ⌕
          </span>
          <p className="text-[12px] text-gray-500">{t('search.noResults')}</p>
          <p className="max-w-[220px] text-[10px] leading-relaxed text-gray-400">
            {t('search.noResultsHint')}
          </p>
        </div>
      )}

      {sections.map((section, sectionIndex) => (
        <div key={section.tier} className="space-y-2">
          <button
            onClick={() => toggleSection(sectionIndex)}
            className="group/section flex w-full items-center gap-2 py-1 text-left"
          >
            <span
              className={`inline-block text-[9px] text-gray-400 transition-transform duration-200 ${
                section.isExpanded ? '' : '-rotate-90'
              }`}
              aria-hidden="true"
            >
              ▾
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500 transition-colors group-hover/section:text-gray-700">
              {t(`search.tier.${section.tier}`)}
            </span>
            <span className="h-px flex-1 bg-outline" />
            <span className="tabular text-[10px] text-gray-400">{sectionCount(section)}</span>
          </button>

          {section.isExpanded && (
            <div className="space-y-2">
              {section.groups.map((group, groupIndex) => (
                <SimilarGroup
                  key={group.representative.bookmark.id}
                  group={group}
                  onToggle={() => toggleGroup(sectionIndex, groupIndex)}
                  isSelecting={selectionMode}
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                />
              ))}
            </div>
          )}
        </div>
      ))}

      {selectionMode && (
        <div className="selection-dock mt-auto">
          <span className="tabular text-[13px] font-semibold text-gray-800">
            {selectedIds.length}
          </span>
          <span className="text-[10px] text-gray-500">{t('search.selectedUnit')}</span>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={() => {
                setConfirming(false);
                setMoveOpen(true);
              }}
              disabled={selectedIds.length === 0 || isDeleting}
              className="btn-tonal"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="M2 5.5V4a1 1 0 0 1 1-1h3l1 1.5h5a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5.5Z" />
                <path d="M6 8.5h4M8.4 6.6 10.3 8.5 8.4 10.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {t('search.move')}
            </button>
            <button onClick={exitSelection} className="btn-text">
              {t('search.selectExit')}
            </button>
            <button
              onClick={handleDelete}
              disabled={selectedIds.length === 0 || isDeleting}
              className="btn-danger px-4"
            >
              {isDeleting
                ? t('search.deleting')
                : confirming
                  ? t('search.deleteConfirm', { count: selectedIds.length })
                  : t('search.delete')}
            </button>
          </div>
        </div>
      )}

      {moveOpen && (
        <MoveToFolderDialog
          ids={selectedIds}
          onClose={() => setMoveOpen(false)}
          onMoved={handleMoved}
        />
      )}
    </div>
  );
}

function sectionCount(section: { groups: readonly { similar: readonly unknown[] }[] }): number {
  return section.groups.reduce((sum, group) => sum + 1 + group.similar.length, 0);
}
