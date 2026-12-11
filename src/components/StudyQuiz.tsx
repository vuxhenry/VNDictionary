import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Ear,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { HistoryItem, SavedWord, SpeechRateOption } from '../types/dictionary';
import { speakWord } from '../services/speechService';
import { triggerHapticLight, triggerHapticSuccess } from '../services/capacitorService';

interface StudyQuizProps {
  mode: 'quiz' | 'dictation';
  bookmarks: SavedWord[];
  history: HistoryItem[];
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  onExit: () => void;
  onSelectWord: (word: string) => void;
}

const FALLBACK_DISTRACTORS: Array<{ word: string; shortMeaning: string }> = [
  { word: 'resilience', shortMeaning: 'khả năng phục hồi nhanh; tính kiên cường' },
  { word: 'sustainable', shortMeaning: 'bền vững, có thể duy trì lâu dài' },
  { word: 'algorithm', shortMeaning: 'thuật toán, quy trình tính toán từng bước' },
  { word: 'pragmatic', shortMeaning: 'thực tế, chú trọng hiệu quả thực tiễn' },
  { word: 'eloquent', shortMeaning: 'hùng biện, có tài ăn nói lưu loát' },
  { word: 'meticulous', shortMeaning: 'tỉ mỉ, kỹ lưỡng đến từng chi tiết' },
  { word: 'breakthrough', shortMeaning: 'bước đột phá, khám phá quan trọng' },
  { word: 'perspective', shortMeaning: 'góc nhìn, quan điểm, viễn cảnh' },
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const StudyQuiz: React.FC<StudyQuizProps> = ({
  mode,
  bookmarks,
  history,
  preferredAccent,
  speechRate,
  onExit,
  onSelectWord,
}) => {
  const [sessionSeed, setSessionSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);

  // Quiz state
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);

  // Dictation state
  const [typedAnswer, setTypedAnswer] = useState('');
  const [dictationChecked, setDictationChecked] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);

  const deck = useMemo(() => {
    void sessionSeed;
    const valid = bookmarks.filter((b) =>
      mode === 'quiz' ? Boolean(b.shortMeaning?.trim()) : true
    );
    const source = valid.length > 0 ? valid : bookmarks;
    return shuffleArray(source).slice(0, 12);
  }, [bookmarks, mode, sessionSeed]);

  const distractorPool = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of bookmarks) {
      if (b.shortMeaning?.trim()) map.set(b.word.toLowerCase(), b.shortMeaning.trim());
    }
    for (const h of history) {
      if (h.shortMeaning?.trim() && !map.has(h.word.toLowerCase())) {
        map.set(h.word.toLowerCase(), h.shortMeaning.trim());
      }
    }
    for (const f of FALLBACK_DISTRACTORS) {
      if (!map.has(f.word.toLowerCase())) map.set(f.word.toLowerCase(), f.shortMeaning);
    }
    return Array.from(map.entries()).map(([word, meaning]) => ({ word, meaning }));
  }, [bookmarks, history]);

  const currentCard = deck[index];

  const quizChoices = useMemo(() => {
    if (!currentCard || mode !== 'quiz') return [];
    const correctMeaning = currentCard.shortMeaning?.trim() || currentCard.word;
    const others = shuffleArray(
      distractorPool.filter(
        (d) =>
          d.word !== currentCard.word.toLowerCase() &&
          d.meaning.toLowerCase() !== correctMeaning.toLowerCase()
      )
    )
      .slice(0, 3)
      .map((d) => d.meaning);

    return shuffleArray([correctMeaning, ...others]);
  }, [currentCard, distractorPool, mode]);

  const handleRestart = () => {
    setSessionSeed((s) => s + 1);
    setIndex(0);
    setScore(0);
    setStreak(0);
    setFinished(false);
    setSelectedChoice(null);
    setTypedAnswer('');
    setDictationChecked('idle');
    setShowHint(false);
  };

  const handleNext = () => {
    if (index + 1 >= deck.length) {
      setFinished(true);
      void triggerHapticSuccess();
      return;
    }
    setIndex((i) => i + 1);
    setSelectedChoice(null);
    setTypedAnswer('');
    setDictationChecked('idle');
    setShowHint(false);
    void triggerHapticLight();
  };

  if (deck.length === 0) {
    return (
      <div className="ios-glass rounded-3xl p-6 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Hãy lưu ít nhất 1 từ có nghĩa để bắt đầu luyện tập.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="ios-glass-pill mt-4 rounded-full px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          Quay lại sổ tay
        </button>
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / deck.length) * 100);
    return (
      <div className="ios-glass-strong flex flex-col items-center rounded-[32px] px-6 py-10 text-center">
        <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg">
          <Trophy className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
          Hoàn thành phiên luyện tập!
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Bạn trả lời đúng <strong className="text-blue-600 dark:text-blue-400">{score}</strong> /{' '}
          {deck.length} câu ({pct}%)
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={handleRestart}
            className="ios-tint-btn inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white transition active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
            Luyện vòng mới
          </button>
          <button
            type="button"
            onClick={onExit}
            className="ios-glass-pill min-h-11 rounded-full px-5 py-2 text-sm font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
          >
            Về sổ tay
          </button>
        </div>
      </div>
    );
  }

  const handleChooseQuiz = (choice: string) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(choice);
    const isCorrect = choice === (currentCard.shortMeaning?.trim() || currentCard.word);
    if (isCorrect) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
      void triggerHapticSuccess();
    } else {
      setStreak(0);
      void triggerHapticLight();
    }
    speakWord(currentCard.word, preferredAccent, speechRate);
  };

  const handleCheckDictation = (e: React.FormEvent) => {
    e.preventDefault();
    if (dictationChecked !== 'idle') {
      handleNext();
      return;
    }
    const cleanInput = typedAnswer.trim().toLowerCase();
    const target = currentCard.word.trim().toLowerCase();
    if (!cleanInput) return;

    if (cleanInput === target) {
      setDictationChecked('correct');
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
      void triggerHapticSuccess();
    } else {
      setDictationChecked('wrong');
      setStreak(0);
      void triggerHapticLight();
    }
  };

  const maskedHint = currentCard.word
    .split('')
    .map((ch, i) => (i === 0 || i === currentCard.word.length - 1 || ch === ' ' ? ch : '_'))
    .join(' ');

  return (
    <div className="space-y-4 select-none">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            {mode === 'quiz' ? (
              <>
                <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Trắc nghiệm từ vựng
              </>
            ) : (
              <>
                <Ear className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                Nghe & Chép chính tả
              </>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Câu {index + 1} / {deck.length} • Đúng: {score}
            {streak >= 2 ? ` • Chuỗi ${streak} 🔥` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="ios-glass-pill min-h-10 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
        >
          Thoát
        </button>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/8 dark:bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300"
          style={{ width: `${Math.round(((index + 1) / deck.length) * 100)}%` }}
        />
      </div>

      {mode === 'quiz' ? (
        <div className="ios-glass-strong space-y-5 rounded-[30px] p-5 sm:p-6">
          <div className="space-y-2 text-center">
            {currentCard.cefr && (
              <span className="inline-block rounded-full bg-blue-500/15 px-3 py-0.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                CEFR {currentCard.cefr}
              </span>
            )}
            <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {currentCard.word}
            </div>
            {currentCard.ipa && (
              <div className="font-mono text-sm text-slate-500 dark:text-slate-400">
                {currentCard.ipa}
              </div>
            )}
            <button
              type="button"
              onClick={() => speakWord(currentCard.word, preferredAccent, speechRate)}
              className="ios-glass-pill mx-auto inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-blue-700 transition active:scale-95 dark:text-blue-300"
            >
              <Volume2 className="h-4 w-4" /> Nghe phát âm
            </button>
          </div>

          <div className="grid gap-2.5">
            {quizChoices.map((choice, cIdx) => {
              const correctMeaning = currentCard.shortMeaning?.trim() || currentCard.word;
              const isSelected = selectedChoice === choice;
              const isCorrect = choice === correctMeaning;

              let style =
                'ios-glass-subtle text-slate-800 hover:bg-white/70 dark:text-slate-100 dark:hover:bg-white/10';
              if (selectedChoice !== null) {
                if (isCorrect) {
                  style =
                    'border-emerald-500/60 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200';
                } else if (isSelected) {
                  style = 'border-rose-500/60 bg-rose-500/15 text-rose-900 dark:text-rose-200';
                } else {
                  style = 'ios-glass-subtle opacity-55 text-slate-500 dark:text-slate-400';
                }
              }

              return (
                <button
                  key={cIdx}
                  type="button"
                  disabled={selectedChoice !== null}
                  onClick={() => handleChooseQuiz(choice)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-medium transition active:scale-[0.99] ${style}`}
                >
                  <span className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900/8 text-[11px] font-bold dark:bg-white/12">
                      {String.fromCharCode(65 + cIdx)}
                    </span>
                    <span className="leading-snug">{choice}</span>
                  </span>
                  {selectedChoice !== null && isCorrect && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {selectedChoice !== null && isSelected && !isCorrect && (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedChoice !== null && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onExit();
                  onSelectWord(currentCard.word);
                }}
                className="text-xs font-semibold text-blue-600 underline dark:text-blue-400"
              >
                Xem mục từ chi tiết
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="ios-tint-btn min-h-11 rounded-full px-6 py-2 text-sm font-semibold text-white transition active:scale-95"
              >
                {index + 1 >= deck.length ? 'Xem kết quả' : 'Câu tiếp theo →'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleCheckDictation}
          className="ios-glass-strong space-y-5 rounded-[30px] p-5 sm:p-6"
        >
          <div className="space-y-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Nghe phát âm và gõ lại từ tiếng Anh
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => speakWord(currentCard.word, preferredAccent, 'normal')}
                className="ios-tint-btn inline-flex min-h-12 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white transition active:scale-95"
              >
                <Volume2 className="h-5 w-5" />
                Nghe (Chuẩn)
              </button>
              <button
                type="button"
                onClick={() => speakWord(currentCard.word, preferredAccent, 'slow')}
                className="ios-glass-pill inline-flex min-h-12 items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
              >
                <Volume2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Nghe chậm (0.7x)
              </button>
            </div>

            {currentCard.shortMeaning && (
              <p className="mx-auto max-w-md rounded-2xl bg-slate-900/4 px-3.5 py-2 text-sm text-slate-700 dark:bg-white/6 dark:text-slate-200">
                Nghĩa gợi ý: <strong>{currentCard.shortMeaning}</strong>
              </p>
            )}

            {showHint && dictationChecked === 'idle' && (
              <p className="font-mono text-sm font-bold tracking-widest text-blue-600 dark:text-blue-400">
                {maskedHint} ({currentCard.word.length} ký tự)
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
              disabled={dictationChecked !== 'idle'}
              placeholder="Nhập từ bạn nghe được..."
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="ios-glass-input w-full rounded-2xl px-4 py-3 text-center text-base font-semibold text-slate-900 placeholder-slate-400 focus:outline-none dark:text-white"
            />

            {dictationChecked === 'correct' && (
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4" />
                Chính xác! <span className="font-bold">{currentCard.word}</span>
                {currentCard.ipa && <span className="font-mono text-xs">{currentCard.ipa}</span>}
              </div>
            )}

            {dictationChecked === 'wrong' && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-rose-500/15 px-4 py-2.5 text-sm font-medium text-rose-800 dark:text-rose-200">
                <XCircle className="h-4 w-4" />
                Đáp án đúng là: <strong className="font-bold">{currentCard.word}</strong>
                {currentCard.ipa && <span className="font-mono text-xs">{currentCard.ipa}</span>}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            {dictationChecked === 'idle' ? (
              <button
                type="button"
                onClick={() => setShowHint(true)}
                className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Gợi ý chữ cái
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onExit();
                  onSelectWord(currentCard.word);
                }}
                className="text-xs font-semibold text-blue-600 underline dark:text-blue-400"
              >
                Xem mục từ chi tiết
              </button>
            )}

            <button
              type="submit"
              className="ios-tint-btn min-h-11 rounded-full px-6 py-2 text-sm font-semibold text-white transition active:scale-95"
            >
              {dictationChecked === 'idle'
                ? 'Kiểm tra'
                : index + 1 >= deck.length
                ? 'Xem kết quả'
                : 'Từ tiếp theo →'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
