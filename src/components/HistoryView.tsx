import React from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import type { HistoryItem } from '../types/dictionary';
import { SwipeableRow } from './SwipeableRow';

interface HistoryViewProps {
  history: HistoryItem[];
  onSelectWord: (word: string) => void;
  onRemoveItem: (word: string) => void;
  onClearAll: () => void;
}

function formatTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onSelectWord,
  onRemoveItem,
  onClearAll,
}) => {
  if (history.length === 0) {
    return (
      <div className="ios-glass flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-500/12 text-slate-500 dark:text-slate-400">
          <Clock className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Lịch sử tra cứu trống
        </h2>
        <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          Các từ tiếng Anh bạn đã tra cứu sẽ được lưu tự động tại đây để xem lại nhanh.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Lịch sử tra cứu ({history.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lưu tối đa 100 từ gần nhất • Vuốt trái để xóa
          </p>
        </div>
        <button
          type="button"
          onClick={onClearAll}
          className="ios-glass-pill inline-flex min-h-10 select-none items-center gap-1.5 rounded-full border-rose-400/35 bg-rose-500/10 px-4 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/18 active:scale-95 dark:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" /> Xóa tất cả
        </button>
      </div>

      <div className="ios-glass divide-y divide-slate-900/6 overflow-hidden rounded-3xl dark:divide-white/8">
        {history.map((item) => (
          <SwipeableRow
            key={item.word}
            onDelete={() => onRemoveItem(item.word)}
          >
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-white/40 dark:hover:bg-white/5">
              <button
                type="button"
                onClick={() => onSelectWord(item.word)}
                className="min-h-11 min-w-0 flex-1 py-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {item.word}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {formatTime(item.lookedUpAt)}
                  </span>
                </div>
                {item.shortMeaning && (
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                    {item.shortMeaning}
                  </p>
                )}
              </button>
              <button
                type="button"
                onClick={() => onRemoveItem(item.word)}
                aria-label={`Xóa ${item.word} khỏi lịch sử`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-700 active:scale-90 dark:hover:bg-white/10 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </SwipeableRow>
        ))}
      </div>
    </div>
  );
};
