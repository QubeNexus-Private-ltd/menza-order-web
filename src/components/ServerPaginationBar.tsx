import React from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';

interface ServerPaginationBarProps {
  loadedCount: number;
  totalCount: number;
  page: number;
  totalPages: number;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  itemLabel?: string;
}

export default function ServerPaginationBar({
  loadedCount,
  totalCount,
  page,
  totalPages,
  hasMore,
  loadingMore,
  onLoadMore,
  itemLabel = 'restaurants',
}: ServerPaginationBarProps) {
  if (totalCount <= 0 || loadedCount <= 0) {
    return null;
  }

  const remaining = Math.max(0, totalCount - loadedCount);

  return (
    <div className="mt-2 flex flex-col items-center justify-center gap-3 pt-2">
      <p className="text-xs font-semibold text-stone-500">
        Showing <span className="font-extrabold text-[#18181B]">{loadedCount}</span> of{' '}
        <span className="font-extrabold text-[#18181B]">{totalCount}</span> {itemLabel}
        {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ''}
      </p>

      {hasMore && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={loadingMore}
          className="h-11 px-6 rounded-2xl bg-white hover:bg-stone-50 border border-[#E7E1DA] text-[#18181B] text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-2xs active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
        >
          {loadingMore ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#E85D04]" />
              <span>Loading more...</span>
            </>
          ) : (
            <>
              <span>Show More ({remaining} left)</span>
              <ChevronDown className="w-4 h-4 text-[#E85D04]" />
            </>
          )}
        </button>
      )}
    </div>
  );
}
