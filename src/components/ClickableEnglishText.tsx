import React from 'react';

interface ClickableEnglishTextProps {
  text: string;
  onWordClick: (word: string) => void;
  italic?: boolean;
}

export const ClickableEnglishText: React.FC<ClickableEnglishTextProps> = ({
  text,
  onWordClick,
  italic = true,
}) => {
  const tokens = text.split(/([A-Za-z][A-Za-z'-]{1,})/);
  const baseTextClass = italic
    ? 'italic text-slate-800 dark:text-slate-200'
    : 'text-slate-800 dark:text-slate-200';

  return (
    <>
      {tokens.map((token, idx) => {
        if (/^[A-Za-z][A-Za-z'-]{1,}$/.test(token)) {
          const clean = token.replace(/^'+|'+$/g, '');
          if (clean.length >= 2) {
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onWordClick(clean)}
                title={`Tra từ "${clean}"`}
                className={`inline rounded px-0.5 underline-offset-2 transition hover:bg-blue-500/12 hover:text-blue-700 hover:underline active:bg-blue-500/20 dark:hover:text-blue-300 ${baseTextClass}`}
              >
                {token}
              </button>
            );
          }
        }
        return (
          <span key={idx} className={baseTextClass}>
            {token}
          </span>
        );
      })}
    </>
  );
};
