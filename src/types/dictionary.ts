export type DictionarySourceFilter = 'both' | 'tudien' | 'wiktionary';

export type SearchDirection = 'en-vi' | 'vi-en';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type ThemeMode = 'system' | 'light' | 'dark';

export type FontSizeOption = 'sm' | 'md' | 'lg';

export type SpeechRateOption = 'normal' | 'slow';

export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export interface CefrWordItem {
  word: string;
  ipa: string;
  shortMeaning: string;
  level: CefrLevel;
}

export interface ViEnResult {
  viPhrase: string;
  englishWords: string[];
  exact?: boolean;
}

export interface DictMeta {
  bookname: string;
  description: string;
  releaseTag: string;
  sourceUrl: string;
  wiktionaryUrl: string;
  wordCount: number;
  uniqueDefinitions: number;
  blockCount: number;
  buckets: Record<string, number>;
  cefrCounts?: Partial<Record<CefrLevel, number>>;
  viPhraseCount?: number;
  featuredWords: string[];
  generatedAt: string;
}

export interface SearchSuggestion {
  word: string;
  source: 'tudien' | 'wiktionary' | 'vi-en';
  exact?: boolean;
  subtitle?: string;
}

export interface TudienExample {
  en: string;
  vi?: string;
}

export interface TudienSense {
  number?: string;
  definition: string;
  examples: TudienExample[];
}

export interface TudienIdiom {
  phrase: string;
  meaning: string;
}

export interface TudienSection {
  title: string;
  kind: 'pos' | 'related' | 'etymology' | 'specialty' | 'other';
  senses: TudienSense[];
  idioms: TudienIdiom[];
  relatedWords: string[];
  topicWords: string[];
  notes: string[];
}

export interface TudienSubEntry {
  headword: string;
  cleanHeadword: string;
  ipaUk?: string;
  ipaUs?: string;
  ipa?: string;
  cefr?: string;
  sections: TudienSection[];
}

export interface TudienEntry {
  queryWord: string;
  matchedWord: string;
  matchedViaStem?: string;
  entries: TudienSubEntry[];
  rawHtml: string;
  sourceAttribution?: string;
}

export interface WiktionaryAudio {
  label: string;
  fileName: string;
  url?: string;
}

export interface WiktionarySense {
  definition: string;
  labels: string[];
  examples: string[];
  subSenses: string[];
}

export interface WiktionaryPosSection {
  pos: string;
  headLine?: string;
  senses: WiktionarySense[];
}

export interface WiktionaryEntry {
  word: string;
  pageTitle: string;
  pageUrl: string;
  ipa: string[];
  audio: WiktionaryAudio[];
  etymology?: string;
  posSections: WiktionaryPosSection[];
  synonyms: string[];
  antonyms: string[];
  derivedTerms: string[];
  relatedTerms: string[];
  fetchedAt: number;
  fromCache?: boolean;
}

export interface SavedWord {
  word: string;
  ipa?: string;
  cefr?: string;
  shortMeaning: string;
  savedAt: number;
  reviewCount?: number;
  mastered?: boolean;
  intervalDays?: number;
  easeFactor?: number;
  nextReviewAt?: number;
  lastReviewedAt?: number;
  tags?: string[];
  note?: string;
}

export interface HistoryItem {
  word: string;
  shortMeaning?: string;
  lookedUpAt: number;
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: FontSizeOption;
  defaultSource: DictionarySourceFilter;
  autoFetchWiktionary: boolean;
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  autoCheckUpdates: boolean;
}

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  downloadUrl: string;
  sha256?: string;
}

export interface GitHubReleaseInfo {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string;
  prerelease: boolean;
  assets: GitHubReleaseAsset[];
}

export interface UpdateCheckItem {
  repo: string;
  currentVersion: string;
  latestRelease: GitHubReleaseInfo | null;
  status: 'up-to-date' | 'update-available' | 'unconfigured' | 'error';
  otaBundleAsset?: GitHubReleaseAsset;
  otaManifestAsset?: GitHubReleaseAsset;
  recommendedAsset?: GitHubReleaseAsset;
  errorMessage?: string;
}

export interface FullUpdateReport {
  checkedAt: number;
  app: UpdateCheckItem;
  dictionary: UpdateCheckItem;
}
