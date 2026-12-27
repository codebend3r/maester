import { LANGUAGE_FALLBACKS, languageName } from '@raven/core'

// The languages a viewer is offered for audio and subtitles, as the codes the files' tracks carry.
const LANGUAGE_TAGS = [
  'en',
  'es',
  'fr',
  'de',
  'it',
  'pt',
  'ja',
  'ko',
  'zh',
  'hi',
  'ar',
  'ru',
  'nl',
  'sv',
  'no',
  'da',
  'fi',
  'pl',
  'tr',
  'he',
  'th',
  'vi',
  'id',
  'el',
  'cs',
  'hu',
  'ro',
  'uk',
  'tl',
] as const

// A language by its English name, or its code when it has none known.
export const languageNameOf = (tag: string): string =>
  languageName({ tag, fallback: LANGUAGE_FALLBACKS.original }) ?? tag

type LanguageOption = { tag: string; name: string }

// Each offered language with its English name, by name; the language kept joins them when it is not offered.
export const languageOptionsWith = (kept: string | null): LanguageOption[] =>
  [...new Set([...LANGUAGE_TAGS, ...(kept === null ? [] : [kept])])]
    .map((tag) => ({ tag, name: languageNameOf(tag) }))
    .toSorted((a, b) => a.name.localeCompare(b.name))
