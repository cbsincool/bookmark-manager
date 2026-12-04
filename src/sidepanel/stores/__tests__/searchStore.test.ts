import { beforeEach, describe, expect, it } from 'vitest';
import type { SearchResult, SearchResultGroup, SearchSection } from '@/shared/types';
import { useSearchStore } from '../searchStore';

function result(id: string): SearchResult {
  return {
    bookmark: { id, title: id, url: `https://example.com/${id}`, path: 'Bar' },
    fuzzyScore: 0.5,
    semanticScore: 0.5,
    rerankScore: 0,
    hybridScore: 0.5,
    tier: 'title',
    titleMatchScore: 0.8,
  };
}

function group(repId: string, similarIds: readonly string[]): SearchResultGroup {
  return {
    representative: result(repId),
    similar: similarIds.map(result),
    isExpanded: false,
  };
}

function section(tier: SearchSection['tier'], groups: readonly SearchResultGroup[]): SearchSection {
  return { tier, groups, isExpanded: true };
}

describe('searchStore.removeBookmarks', () => {
  beforeEach(() => {
    useSearchStore.setState({ query: 'x', sections: [], isLoading: false });
  });

  it('promotes the first similar item when the representative is deleted', () => {
    useSearchStore.setState({ sections: [section('title', [group('a', ['b', 'c'])])] });

    useSearchStore.getState().removeBookmarks(['a']);

    const [groups] = useSearchStore.getState().sections[0].groups;
    expect(groups.representative.bookmark.id).toBe('b');
    expect(groups.similar.map((r) => r.bookmark.id)).toEqual(['c']);
  });

  it('removes the group and its section when every item is deleted', () => {
    useSearchStore.setState({
      sections: [section('title', [group('a', ['b'])]), section('semantic', [group('c', [])])],
    });

    useSearchStore.getState().removeBookmarks(['a', 'b']);

    const sections = useSearchStore.getState().sections;
    expect(sections.map((s) => s.tier)).toEqual(['semantic']);
    expect(sections[0].groups[0].representative.bookmark.id).toBe('c');
  });

  it('keeps the representative when only a similar item is deleted', () => {
    useSearchStore.setState({ sections: [section('title', [group('a', ['b', 'c'])])] });

    useSearchStore.getState().removeBookmarks(['b']);

    const [groups] = useSearchStore.getState().sections[0].groups;
    expect(groups.representative.bookmark.id).toBe('a');
    expect(groups.similar.map((r) => r.bookmark.id)).toEqual(['c']);
  });

  it('leaves state untouched for an empty id list', () => {
    const initial = [section('title', [group('a', ['b'])])];
    useSearchStore.setState({ sections: initial });

    useSearchStore.getState().removeBookmarks([]);

    expect(useSearchStore.getState().sections).toBe(initial);
  });
});

describe('searchStore.applyMovedPath', () => {
  beforeEach(() => {
    useSearchStore.setState({ query: 'x', sections: [], isLoading: false });
  });

  it('updates the path of moved results and leaves the rest alone', () => {
    useSearchStore.setState({ sections: [section('title', [group('a', ['b'])])] });

    useSearchStore.getState().applyMovedPath(['a'], 'Bookmarks Bar/React');

    const [groups] = useSearchStore.getState().sections[0].groups;
    expect(groups.representative.bookmark.path).toBe('Bookmarks Bar/React');
    expect(groups.similar[0].bookmark.path).toBe('Bar');
  });

  it('ignores an empty id list', () => {
    const initial = [section('title', [group('a', [])])];
    useSearchStore.setState({ sections: initial });

    useSearchStore.getState().applyMovedPath([], 'Elsewhere');

    expect(useSearchStore.getState().sections).toBe(initial);
  });
});
