import { create } from 'zustand';
import type { SearchResult, SearchResultGroup, SearchSection } from '@/shared/types';

interface SearchState {
  readonly query: string;
  readonly sections: readonly SearchSection[];
  readonly isLoading: boolean;
  /** 搜索整体失败（后台异常），与「语义不可用但仍有字面匹配」区分开 */
  readonly searchError: string | null;
  /** 向量服务不可用：结果只来自标题/网址模糊匹配 */
  readonly semanticUnavailable: boolean;
  readonly setQuery: (q: string) => void;
  readonly setSections: (s: SearchSection[]) => void;
  readonly setLoading: (l: boolean) => void;
  readonly setSearchError: (error: string | null) => void;
  readonly setSemanticUnavailable: (unavailable: boolean) => void;
  readonly toggleGroup: (sectionIndex: number, groupIndex: number) => void;
  readonly toggleSection: (sectionIndex: number) => void;
  readonly removeBookmarks: (ids: readonly string[]) => void;
  readonly applyMovedPath: (ids: readonly string[], folderPath: string) => void;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  query: '',
  sections: [],
  isLoading: false,
  searchError: null,
  semanticUnavailable: false,
  setQuery: (query) => set({ query }),
  setSections: (sections) => set({ sections }),
  setLoading: (isLoading) => set({ isLoading }),
  setSearchError: (searchError) => set({ searchError }),
  setSemanticUnavailable: (semanticUnavailable) => set({ semanticUnavailable }),
  toggleGroup: (sectionIndex, groupIndex) => {
    const section = get().sections[sectionIndex];
    if (!section) return;

    const groups = section.groups.map((group, i) =>
      i === groupIndex ? { ...group, isExpanded: !group.isExpanded } : group,
    );
    const sections = get().sections.map((s, i) =>
      i === sectionIndex ? { ...s, groups } : s,
    );
    set({ sections });
  },
  toggleSection: (sectionIndex) => {
    const sections = get().sections.map((s, i) =>
      i === sectionIndex ? { ...s, isExpanded: !s.isExpanded } : s,
    );
    set({ sections });
  },
  /**
   * 删除后即时修剪结果。代表项被删时，把第一个「相似项」顶上，
   * 否则整组会失去锚点；组内删空则连组一起消失，避免留下空壳。
   */
  removeBookmarks: (ids) => {
    if (ids.length === 0) return;
    const removed = new Set(ids);

    const sections = get().sections
      .map((section) => {
        const groups: SearchResultGroup[] = [];

        for (const group of section.groups) {
          const remaining = [group.representative, ...group.similar].filter(
            (result) => !removed.has(result.bookmark.id),
          );
          if (remaining.length === 0) continue;

          const [representative, ...similar] = remaining;
          groups.push({ ...group, representative, similar });
        }

        return { ...section, groups };
      })
      .filter((section) => section.groups.length > 0);

    set({ sections });
  },
  /** 移动成功后只改本地路径，避免为了刷新一条路径重新跑一次语义搜索 */
  applyMovedPath: (ids, folderPath) => {
    if (ids.length === 0) return;
    const moved = new Set(ids);

    const update = (result: SearchResult): SearchResult =>
      moved.has(result.bookmark.id)
        ? { ...result, bookmark: { ...result.bookmark, path: folderPath } }
        : result;

    const sections = get().sections.map((section) => ({
      ...section,
      groups: section.groups.map((group) => ({
        ...group,
        representative: update(group.representative),
        similar: group.similar.map(update),
      })),
    }));

    set({ sections });
  },
}));
