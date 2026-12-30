import { KEYS, isRecord } from '@raven/core'
import { Icon, classNames } from '@raven/ui'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Dotted } from '@/components/ItemHeader/ItemHeader'
import { SearchField } from '@/components/SearchField/SearchField'
import { SITE_SEARCH_COPY } from '@/components/SiteSearch/copy'
import {
  PICTURE_FRAMES,
  type PictureFrame,
  ROW_KINDS,
  type Row,
  SCOPE_PLANS,
  type Suggestion,
  scopeOf,
  useScopeSections,
} from '@/components/SiteSearch/searchSections'
import styles from '@/components/SiteSearch/SiteSearch.module.scss'
import { handled } from '@/lib/handled'
import { useOnScreen } from '@/lib/useOnScreen'
import { useAddressSearch } from '@/lib/useSearch'

// How many letters, spaces aside, the box waits for before it suggests.
const SUGGEST_AFTER_LETTERS = 3

// The box dims the page only while some of it is on the screen.
const ON_SCREEN_MARGIN = '0px'

// The query the suggestions are for: the settled text once it has enough letters, else none.
const suggestionQueryOf = (query: string): string =>
  query.replace(/\s+/g, '').length >= SUGGEST_AFTER_LETTERS ? query : ''

const FRAME_STYLES = {
  [PICTURE_FRAMES.poster]: styles.poster,
  [PICTURE_FRAMES.photo]: styles.photo,
} as const satisfies Record<PictureFrame, string | undefined>

type TitleRowProps = { suggestion: Suggestion }

const TitleRow = ({ suggestion }: TitleRowProps) => (
  <>
    <span className={FRAME_STYLES[suggestion.frame]}>{suggestion.picture}</span>
    <span className={styles.words}>
      <span className={styles.title}>{suggestion.title}</span>
      <span className={styles.facts}>
        <Dotted parts={suggestion.facts.filter((fact) => fact != null)} />
      </span>
    </span>
    {suggestion.aside}
  </>
)

type AllRowProps = { query: string }

const AllRow = ({ query }: AllRowProps) => (
  <span className={styles.all}>{SITE_SEARCH_COPY.seeAll(query)}</span>
)

type RowViewProps = {
  [ROW_KINDS.title]: TitleRowProps
  [ROW_KINDS.all]: AllRowProps
}

const ROW_VIEWS = {
  [ROW_KINDS.title]: TitleRow,
  [ROW_KINDS.all]: AllRow,
} as const satisfies ViewsOf<RowViewProps>

type RowViewOfProps = { row: Row; query: string }

const rowViewOf = ({ row, query }: RowViewOfProps): ViewOf<RowViewProps> => {
  if (row.kind === ROW_KINDS.title) return { key: ROW_KINDS.title, props: row }
  return { key: ROW_KINDS.all, props: { query } }
}

// Where the arrows move the pick: down from nothing to the first row, up from nothing to the last.
type StepProps = { from: number | null; step: 1 | -1; count: number }

const stepped = ({ from, step, count }: StepProps): number => {
  const start = from ?? (step === 1 ? -1 : count)
  return (start + step + count) % count
}

const ARROW_STEPS = { [KEYS.arrowDown]: 1, [KEYS.arrowUp]: -1 } as const satisfies Record<
  string,
  1 | -1
>

const isArrow = (key: string): key is keyof typeof ARROW_STEPS => key in ARROW_STEPS

type OptionIdProps = { listId: string; key: string }

// An option's id, by its row's key, which the box names as its active descendant.
const optionId = ({ listId, key }: OptionIdProps): string => `${listId}-${key}`

// What a link hands Home in its state to open with the cursor in the search.
export const SEARCH_ASK = { isSearchAsked: true } as const

// Whether a page's state asks for the search, as `SEARCH_ASK` does.
const asksForSearch = (state: unknown): boolean => isRecord(state) && !!state.isSearchAsked

type SiteSearchProps = { className?: string }

/**
 * The search at the top of every page: through every library and, under
 * what they hold, through everyone who acts in, directs or produces it, each
 * opening their page, and through every movie and show none of them holds,
 * each opening its Coming soon page, where it is requested; on Coming
 * soon's pages, through those alone. Once three letters are typed and the
 * typing pauses, a list under the box offers the first titles found, each
 * opening its page: Available, ending with the row that opens home on every
 * result, as Enter does, then People, then Not available. They are searched
 * apart and each shows as it answers. Its results are home's: on home the search
 * rides in the address as `?q=`, and anywhere else Enter opens home on it.
 * Focus dims the page behind the box while the box is on the screen, so
 * scrolling it away brings the page back and scrolling back dims it again.
 */
export const SiteSearch = ({ className }: SiteSearchProps) => {
  const id = useId()
  const listId = useId()
  const navigate = useNavigate()
  const { pathname, state } = useLocation()
  const input = useRef<HTMLInputElement>(null)
  // A way in that asks for the search, as a phone's More sheet's Search, puts the cursor in it.
  useEffect(() => {
    if (asksForSearch(state)) input.current?.focus()
  }, [state])
  const scope = scopeOf(pathname)
  const plan = SCOPE_PLANS[scope]
  const search = useAddressSearch({ page: '/', shouldWaitForEnter: true })
  const asked = suggestionQueryOf(search.query)
  const sections = useScopeSections({ scope, asked })
  const [isFocused, setFocused] = useState(false)
  const { ref: onScreenRef, isOnScreen } = useOnScreen(ON_SCREEN_MARGIN)
  // The text the list was dismissed on: Escape, Enter or a pick hide it until the text changes.
  const [dismissed, setDismissed] = useState<{ text: string } | null>(null)
  // Adjusting state during render is React's way to derive this from the previous render.
  if (dismissed !== null && dismissed.text !== search.text) setDismissed(null)
  /**
   * The pick, kept only for the query it was made on, and by its row's key:
   * a section answering late adds rows without moving the pick off its row.
   */
  const [pick, setPick] = useState<{ asked: string; key: string } | null>(null)
  const rows = sections.flatMap((section) => section.rows)
  const isShown = isFocused && asked !== '' && dismissed === null
  const pickedKey = pick?.asked === asked ? pick.key : null
  const pickedAt = rows.findIndex((row) => row.key === pickedKey)
  const picked = pickedAt === -1 ? null : pickedAt
  const pickedId =
    picked === null || pickedKey === null ? undefined : optionId({ listId, key: pickedKey })
  // The list scrolls on a short screen, so the arrows bring the pick into view.
  useEffect(() => {
    if (pickedId !== undefined)
      document.getElementById(pickedId)?.scrollIntoView({ block: 'nearest' })
  }, [pickedId])

  const dismiss = () => {
    setDismissed({ text: search.text })
    setPick(null)
  }

  const open = (row: Row) => {
    dismiss()
    if (row.kind === ROW_KINDS.all) {
      search.searchNow()
      return
    }
    handled(Promise.resolve(navigate(row.suggestion.to, { state: row.suggestion.state })))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // With no page of results, Enter opens the pick, else the first title.
    if (!plan.hasResultsPage && event.key === KEYS.enter) {
      event.preventDefault()
      const row = isShown ? rows[picked ?? 0] : undefined
      if (row) open(row)
      return
    }
    if (!isShown) return
    if (event.key === KEYS.escape) {
      event.preventDefault()
      dismiss()
      return
    }
    if (isArrow(event.key)) {
      event.preventDefault()
      const row = rows[stepped({ from: picked, step: ARROW_STEPS[event.key], count: rows.length })]
      if (row) setPick({ asked, key: row.key })
      return
    }
    if (event.key !== KEYS.enter) return
    const row = picked === null ? null : rows[picked]
    // Enter on no pick is the field's own: it opens home on the search.
    if (!row) {
      dismiss()
      return
    }
    event.preventDefault()
    open(row)
  }

  return (
    <search
      ref={onScreenRef}
      className={classNames([styles.search, isOnScreen && styles.onScreen, className])}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      <label htmlFor={id} className="visually-hidden">
        {plan.placeholder}
      </label>
      <SearchField
        ref={input}
        id={id}
        search={search}
        className={styles.input}
        placeholder={plan.placeholder}
        autoComplete="off"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- it is an input; a searchbox may not carry aria-expanded, a combobox may
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={isShown}
        aria-activedescendant={pickedId}
        onKeyDown={onKeyDown}
      />
      <span className={styles.icon}>
        <Icon name="search" size={20} />
      </span>
      {isShown && (
        <div
          id={listId}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a combobox's list of rich options (a poster and facts each), which no datalist or select draws
          role="listbox"
          aria-label={SITE_SEARCH_COPY.suggestions}
          className={styles.suggestions}
        >
          {sections.map((section) => (
            <ul
              key={section.key}
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/prefer-tag-over-role -- a listbox's group of options under its heading, which no optgroup draws
              role="group"
              aria-labelledby={section.heading === null ? undefined : `${listId}-${section.key}`}
              aria-busy={section.isBusy}
              className={styles.section}
            >
              {section.heading !== null && (
                <li role="presentation" id={`${listId}-${section.key}`} className={styles.heading}>
                  {section.heading}
                </li>
              )}
              {section.note !== null && (
                <li role="presentation" className={styles.note}>
                  {section.note}
                </li>
              )}
              {section.rows.map((row) => (
                // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the box's keys reach these options, as a combobox's do
                <li
                  key={row.key}
                  id={optionId({ listId, key: row.key })}
                  // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/prefer-tag-over-role -- an option element could not hold a poster and its facts
                  role="option"
                  aria-selected={row.key === pickedKey}
                  className={classNames([
                    styles.option,
                    row.kind === ROW_KINDS.all && styles.optionAll,
                  ])}
                  // The box keeps the focus, so the list stays up through the click.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => open(row)}
                >
                  <KeyedView<RowViewProps>
                    views={ROW_VIEWS}
                    view={rowViewOf({ row, query: asked })}
                  />
                </li>
              ))}
            </ul>
          ))}
        </div>
      )}
    </search>
  )
}
