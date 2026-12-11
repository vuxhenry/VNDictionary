export type DictionarySourceFilter = 'both' | 'tudien' | 'wiktionary';

export type ThemeMode = 'system' | 'light' | 'dark';

export type FontSizeOption = 'sm' | 'md' | 'lg';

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
  featuredWords: string[];
  generatedAt: string;
}

export interface SearchSuggestion {
  word: string;
  source: 'tudien' | 'wiktionary';
  exact?: boolean;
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
  githubAppRepo: string;
  autoCheckUpdates: boolean;
}

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  downloadUrl: string;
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
  recommendedAsset?: GitHubReleaseAsset;
  errorMessage?: string;
}

export interface FullUpdateReport {
  checkedAt: number;
  app: UpdateCheckItem;
  dictionary: UpdateCheckItem;
}
