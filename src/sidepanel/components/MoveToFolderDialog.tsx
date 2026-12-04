import React, { useEffect, useMemo, useState } from 'react';
import { t } from '../i18n';

export interface FolderChoice {
  readonly id: string;
  readonly title: string;
  readonly path: string;
  readonly depth: number;
  readonly count: number;
}

interface MoveResultData {
  readonly moved: number;
  readonly failed: number;
  readonly failures: readonly string[];
  readonly movedIds: readonly string[];
}

interface MoveToFolderDialogProps {
  readonly ids: readonly string[];
  readonly onClose: () => void;
  readonly onMoved: (movedIds: readonly string[], folder: FolderChoice, failed: number) => void;
}

/**
 * 批量移动的目录选择器。
 *
 * 侧边栏很窄，树形控件放不下：用「筛选框 + 缩进列表」代替。
 * 点目录只做选中，还要再点底部按钮才执行——移动是可逆的，
 * 但搬错目录再找回同样麻烦，多一步确认值得。
 */
export function MoveToFolderDialog({ ids, onClose, onMoved }: MoveToFolderDialogProps) {
  const [folders, setFolders] = useState<readonly FolderChoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('');
  const [targetId, setTargetId] = useState('');
  const [isMoving, setIsMoving] = useState(false);
  const [moveError, setMoveError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const resp = await chrome.runtime.sendMessage({ type: 'GET_FOLDER_CHOICES' });
        if (!alive) return;
        if (resp?.success) {
          setFolders(resp.data as FolderChoice[]);
        } else {
          setLoadError(resp?.error ?? t('search.unknownError'));
        }
      } catch (err) {
        if (alive) setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        if (alive) setIsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isMoving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMoving, onClose]);

  const needle = filter.trim().toLowerCase();
  const filtered = useMemo(
    () => (needle ? folders.filter((f) => f.path.toLowerCase().includes(needle)) : folders),
    [folders, needle],
  );

  const target = folders.find((f) => f.id === targetId);

  const handleMove = async () => {
    if (!target || isMoving) return;

    setIsMoving(true);
    setMoveError('');
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'MOVE_BOOKMARKS',
        ids,
        targetFolderId: target.id,
      });
      if (!resp?.success) {
        setMoveError(t('search.moveFailed', { error: resp?.error ?? t('search.unknownError') }));
        return;
      }
      const result = resp.data as MoveResultData;
      onMoved(result.movedIds ?? [], target, result.failed);
    } catch (err) {
      setMoveError(
        t('search.moveFailed', { error: err instanceof Error ? err.message : String(err) }),
      );
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <div
      className="move-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isMoving) onClose();
      }}
    >
      <div className="move-sheet" role="dialog" aria-modal="true" aria-labelledby="move-title">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="move-title" className="text-[14px] font-semibold text-gray-900">
              {t('search.moveTitle')}
            </h2>
            <p className="mt-0.5 text-[11px] text-gray-500">
              {t('search.moveSelected', { count: ids.length })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isMoving}
            className="move-close"
            aria-label={t('search.moveClose')}
          >
            ×
          </button>
        </div>

        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('search.moveSearch')}
          className="field"
          autoFocus
          aria-label={t('search.moveSearch')}
        />

        <div className="move-list">
          {isLoading && (
            <p className="flex items-center justify-center gap-2 px-3 py-8 text-[11px] text-gray-400">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              {t('search.moveLoading')}
            </p>
          )}

          {!isLoading && loadError && (
            <p className="px-3 py-4 text-[11px] text-danger">
              {t('search.moveLoadFailed', { error: loadError })}
            </p>
          )}

          {!isLoading && !loadError && filtered.length === 0 && (
            <p className="px-3 py-8 text-center text-[11px] text-gray-400">
              {t('search.moveEmpty')}
            </p>
          )}

          {!isLoading &&
            !loadError &&
            filtered.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => setTargetId(folder.id)}
                data-active={folder.id === targetId}
                className="move-folder"
                style={{ paddingLeft: 12 + folder.depth * 12 }}
              >
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-gray-800">
                    {folder.title || folder.path}
                  </span>
                  <span className="tabular flex-none text-[10px] text-gray-400">
                    {folder.count}
                  </span>
                </span>
                {needle && (
                  <span className="mt-0.5 block truncate text-[10px] text-gray-400">
                    {folder.path}
                  </span>
                )}
              </button>
            ))}
        </div>

        {moveError && <div className="banner banner-error">{moveError}</div>}

        <div className="move-actions">
          <button type="button" onClick={onClose} disabled={isMoving} className="btn-text">
            {t('search.moveCancel')}
          </button>
          <button
            type="button"
            onClick={handleMove}
            disabled={!target || isMoving}
            className="btn-grad"
          >
            {isMoving && (
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
            )}
            {isMoving
              ? t('search.moving')
              : target
                ? t('search.moveAction', { count: ids.length })
                : t('search.moveNeedTarget')}
          </button>
        </div>
      </div>
    </div>
  );
}
