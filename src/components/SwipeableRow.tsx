import React, { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { triggerHapticMedium } from '../services/capacitorService';

interface SwipeableRowProps {
  onDelete: () => void;
  deleteLabel?: string;
  children: React.ReactNode;
}

const ACTION_WIDTH = 84;
const FULL_DELETE_THRESHOLD = 155;

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  onDelete,
  deleteLabel = 'Xóa',
  children,
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const initialOffsetRef = useRef(0);
  const axisLockRef = useRef<'none' | 'x' | 'y'>('none');

  const revealedWidth = Math.max(0, -offsetX);
  const isRevealed = revealedWidth > 2;

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    startXRef.current = touch.clientX;
    startYRef.current = touch.clientY;
    initialOffsetRef.current = offsetX;
    axisLockRef.current = 'none';
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - startXRef.current;
    const dy = touch.clientY - startYRef.current;

    if (axisLockRef.current === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      axisLockRef.current = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
    }

    if (axisLockRef.current !== 'x') return;

    const next = Math.min(0, Math.max(-FULL_DELETE_THRESHOLD - 30, initialOffsetRef.current + dx));
    setOffsetX(next);
  };

  const handleTouchEnd = () => {
    setDragging(false);
    if (axisLockRef.current !== 'x') return;

    if (offsetX <= -FULL_DELETE_THRESHOLD) {
      setOffsetX(0);
      void triggerHapticMedium();
      onDelete();
    } else if (offsetX <= -ACTION_WIDTH * 0.5) {
      setOffsetX(-ACTION_WIDTH);
    } else {
      setOffsetX(0);
    }
    axisLockRef.current = 'none';
  };

  return (
    <div className="relative overflow-hidden">
      {/* Revealed Delete Action: strictly hidden (width 0) at rest so nothing bleeds through glass */}
      {isRevealed && (
        <div
          className="absolute inset-y-0 right-0 flex items-center justify-end overflow-hidden bg-gradient-to-l from-rose-600 to-rose-500"
          style={{
            width: revealedWidth,
            transition: dragging ? 'none' : 'width 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setOffsetX(0);
              void triggerHapticMedium();
              onDelete();
            }}
            className="flex h-full min-w-[84px] select-none flex-col items-center justify-center gap-0.5 px-3 text-xs font-semibold text-white active:opacity-80"
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">{deleteLabel}</span>
          </button>
        </div>
      )}

      {/* Foreground Sliding Row */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClickCapture={(e) => {
          // If row is currently swiped open, tapping it closes the drawer cleanly first
          if (offsetX < -10) {
            e.stopPropagation();
            e.preventDefault();
            setOffsetX(0);
          }
        }}
        style={{
          transform: isRevealed ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`relative ${isRevealed ? 'bg-white/95 dark:bg-slate-900/95' : 'bg-transparent'}`}
      >
        {children}
      </div>
    </div>
  );
};
