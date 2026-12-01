import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  type CaptionStyle,
  PICTURE_SUBTITLES,
  type PlaybackMode,
  SPEEDS,
  audioLabel,
  describeMode,
  isShowableSubtitle,
  subtitleLabel,
  playingAudio,
} from '@raven/core'
import { type ComponentType, type RefObject, useEffect, useId, useRef } from 'react'
import { Icon } from '@/components/Icon/Icon'
import {
  CAPTION_COLOUR_NAMES,
  CAPTION_SIZE_NAMES,
  CAPTION_SIZE_SHORT_NAMES,
  SETTINGS_MENU_COPY,
} from '@/components/Player/copy'
import { MENU_SECTIONS, MENU_TITLES, type MenuSection } from '@/components/Player/menus'
import { stepDownNote } from '@/components/Player/playbackFacts'
import type { PlayerQueue, QueueEntry } from '@/components/Player/PlayerServices'
import type { ChoiceGroup as Group, PlayChoices } from '@/components/Player/playChoices'
import type { StepDown } from '@/components/Player/usePlaybackLadder'
import styles from '@/components/Player/SettingsMenu.module.scss'
import type { SubtitleStatus } from '@/lib/useTrackCues'
import type { TrackSelection } from '@/components/Player/useTrackSelection'
import { classNames } from '@/lib/classNames'

const SUBTITLE_STATUS = {
  off: null,
  loading: SETTINGS_MENU_COPY.loadingSubtitles,
  ready: null,
  error: SETTINGS_MENU_COPY.subtitlesFailed,
} as const satisfies Record<SubtitleStatus, string | null>

type OptionProps = {
  name: string
  checked: boolean
  disabled?: boolean
  /** Whether the detail sits beside the label instead of under it. */
  isInline?: boolean
  label: string
  /** What the radio is called when the label on screen is a short form of it. */
  accessibleName?: string
  details?: string
  onSelect: () => void
}

const Option = ({
  name,
  checked,
  disabled,
  isInline,
  label,
  accessibleName,
  details,
  onSelect,
}: OptionProps) => (
  <label
    className={classNames([
      styles.option,
      disabled ? styles.disabled : '',
      isInline ? styles.inline : '',
    ])}
  >
    <input
      className={styles.radio}
      type="radio"
      name={name}
      checked={checked}
      disabled={disabled}
      aria-label={accessibleName}
      onChange={onSelect}
    />
    <span className={styles.label}>{label}</span>
    {!!details && <span className={styles.details}>{details}</span>}
  </label>
)

type RowChoice = Pick<OptionProps, 'label' | 'accessibleName' | 'onSelect'> & {
  key: string
  isChecked: boolean
}

type ChoiceRowProps = {
  /** Names the radio group, so the arrow keys move within it. */
  name: string
  legend: string
  choices: readonly RowChoice[]
}

/** A row of short choices side by side under their legend: the speeds, autoplay, the subtitle look. */
const ChoiceRow = ({ name, legend, choices }: ChoiceRowProps) => (
  <fieldset className={styles.group}>
    <legend className={styles.legend}>{legend}</legend>
    <div className={styles.choices}>
      {choices.map(({ key, isChecked, ...choice }) => (
        <Option key={key} name={name} checked={isChecked} {...choice} />
      ))}
    </div>
  </fieldset>
)

type GroupProps = {
  /** Names the radio group; the menu's heading where the group is the whole menu. */
  labelledBy: string
  selection: TrackSelection
  mode: PlaybackMode
  subtitleStatus: SubtitleStatus
  /** The ways the server offers; its `pictures` says whether a picture subtitle can be picked. */
  choices: PlayChoices | null
  /** How this device's subtitles look, on every video. */
  captionStyle: CaptionStyle
  onPickCaption: (change: Partial<CaptionStyle>) => void
}

const tracksNoteOf = ({ tracksFailed, tracksPending }: TrackSelection): string | null => {
  if (tracksFailed) return SETTINGS_MENU_COPY.tracksUnavailable
  return tracksPending ? SETTINGS_MENU_COPY.readingTracks : null
}

/** Whether the audio group has tracks to list, or only a note. */
const AUDIO_LISTS = { tracks: 'tracks', note: 'note' } as const

type AudioList = (typeof AUDIO_LISTS)[keyof typeof AUDIO_LISTS]

type AudioTracksProps = GroupProps

const AudioTracks = ({ labelledBy, selection, mode }: AudioTracksProps) => {
  const { tracks, audio, shouldPlayPickedAudio, pickAudio } = selection
  const playing = playingAudio({ mode, tracks, audio, shouldPlayPickedAudio })
  return (tracks?.audio ?? []).map((track) => {
    const label = audioLabel(track)
    return (
      <Option
        key={track.index}
        name={`${labelledBy}-audio`}
        checked={track.index === playing}
        label={label.name}
        details={label.details}
        onSelect={() => pickAudio(track.index)}
      />
    )
  })
}

type AudioNoteProps = GroupProps

const AudioNote = ({ selection }: AudioNoteProps) => (
  <p className={styles.note}>{tracksNoteOf(selection) ?? SETTINGS_MENU_COPY.noAudioTracks}</p>
)

const AUDIO_VIEWS = {
  [AUDIO_LISTS.tracks]: AudioTracks,
  [AUDIO_LISTS.note]: AudioNote,
} as const satisfies Record<AudioList, ComponentType<GroupProps>>

type AudioGroupProps = GroupProps

const AudioGroup = (group: AudioGroupProps) => {
  const hasTracks = (group.selection.tracks?.audio.length ?? 0) > 0
  const List = AUDIO_VIEWS[hasTracks ? AUDIO_LISTS.tracks : AUDIO_LISTS.note]
  return (
    <fieldset className={styles.group} aria-labelledby={group.labelledBy}>
      <List {...group} />
    </fieldset>
  )
}

type SubtitleGroupProps = GroupProps

type CaptionLookProps = Pick<GroupProps, 'labelledBy' | 'captionStyle' | 'onPickCaption'>

/** This device's subtitle size and colour: one look for every video, kept as it is picked. */
const CaptionLook = ({ labelledBy, captionStyle, onPickCaption }: CaptionLookProps) => (
  <>
    <ChoiceRow
      name={`${labelledBy}-caption-size`}
      legend={SETTINGS_MENU_COPY.subtitleSize}
      choices={Object.values(CAPTION_SIZES).map((size) => ({
        key: size,
        label: CAPTION_SIZE_SHORT_NAMES[size],
        accessibleName: CAPTION_SIZE_NAMES[size],
        isChecked: size === captionStyle.size,
        onSelect: () => onPickCaption({ size }),
      }))}
    />
    <ChoiceRow
      name={`${labelledBy}-caption-colour`}
      legend={SETTINGS_MENU_COPY.subtitleColour}
      choices={Object.values(CAPTION_COLOURS).map((colour) => ({
        key: colour,
        label: CAPTION_COLOUR_NAMES[colour],
        isChecked: colour === captionStyle.colour,
        onSelect: () => onPickCaption({ colour }),
      }))}
    />
  </>
)

const SubtitleGroup = ({
  labelledBy,
  selection,
  subtitleStatus,
  choices,
  captionStyle,
  onPickCaption,
}: SubtitleGroupProps) => {
  const { tracks, subtitle, pickSubtitle } = selection
  const pictures = choices?.pictures ?? PICTURE_SUBTITLES.hidden
  const subtitleId = subtitle?.id ?? null
  const tracksNote = tracksNoteOf(selection)
  const subtitleNote = SUBTITLE_STATUS[subtitleStatus]
  return (
    <>
      <fieldset className={styles.group} aria-labelledby={labelledBy}>
        <Option
          name={`${labelledBy}-subtitles`}
          checked={subtitleId == null}
          label={SETTINGS_MENU_COPY.off}
          onSelect={() => pickSubtitle(null)}
        />
        {(tracks?.subtitles ?? []).map((track) => {
          const label = subtitleLabel({ track, pictures })
          return (
            <Option
              key={track.id}
              name={`${labelledBy}-subtitles`}
              checked={track.id === subtitleId}
              disabled={!isShowableSubtitle({ track, pictures })}
              label={label.name}
              details={label.details}
              onSelect={() => pickSubtitle(track.id)}
            />
          )
        })}
        {!!tracksNote && tracks == null && <p className={styles.note}>{tracksNote}</p>}
        {!!subtitleNote && <output className={styles.note}>{subtitleNote}</output>}
      </fieldset>
      <CaptionLook
        labelledBy={labelledBy}
        captionStyle={captionStyle}
        onPickCaption={onPickCaption}
      />
    </>
  )
}

type ChoiceGroupProps = {
  name: string
  group: Group
  select: PlayChoices['select']
}

const ChoiceGroup = ({ name, group, select }: ChoiceGroupProps) => (
  <fieldset className={styles.group}>
    <legend className={styles.legend}>{group.legend}</legend>
    {group.options.map((option) => (
      <Option
        key={option.label}
        name={name}
        checked={option.isChecked}
        label={option.label}
        isInline={group.isInline}
        details={option.details ?? undefined}
        onSelect={() => select(option.pick)}
      />
    ))}
  </fieldset>
)

type SpeedGroupProps = {
  name: string
  rate: number
  onPickRate: (rate: number) => void
}

const SpeedGroup = ({ name, rate, onPickRate }: SpeedGroupProps) => (
  <ChoiceRow
    name={`${name}-speed`}
    legend={SETTINGS_MENU_COPY.speed}
    choices={SPEEDS.map((speed) => ({
      key: String(speed),
      label: speed === 1 ? SETTINGS_MENU_COPY.normalSpeed : SETTINGS_MENU_COPY.rate(speed),
      isChecked: speed === rate,
      onSelect: () => onPickRate(speed),
    }))}
  />
)

type SwitchGroupProps = {
  /** Names the radio group. */
  name: string
  legend: string
  isOn: boolean
  onPick: (isOn: boolean) => void
}

/** A setting that is on or off, as two choices side by side. */
const SwitchGroup = ({ name, legend, isOn, onPick }: SwitchGroupProps) => (
  <ChoiceRow
    name={name}
    legend={legend}
    choices={[
      {
        key: SETTINGS_MENU_COPY.on,
        label: SETTINGS_MENU_COPY.on,
        isChecked: isOn,
        onSelect: () => onPick(true),
      },
      {
        key: SETTINGS_MENU_COPY.off,
        label: SETTINGS_MENU_COPY.off,
        isChecked: !isOn,
        onSelect: () => onPick(false),
      },
    ]}
  />
)

type AutoplayGroupProps = {
  name: string
  autoplay: boolean
  onPickAutoplay: (isOn: boolean) => void
}

/** Whether what is up next starts by itself once the video ends. */
const AutoplayGroup = ({ name, autoplay, onPickAutoplay }: AutoplayGroupProps) => (
  <SwitchGroup
    name={`${name}-autoplay`}
    legend={SETTINGS_MENU_COPY.autoplay}
    isOn={autoplay}
    onPick={onPickAutoplay}
  />
)

type QueueRowProps = { entry: QueueEntry; onPlay: (entry: QueueEntry) => void }

/** One video of the queue: a press plays it, but for the one on screen. */
const QueueRow = ({ entry, onPlay }: QueueRowProps) => (
  <li>
    <button
      type="button"
      className={styles.entry}
      aria-current={entry.isCurrent}
      disabled={entry.isCurrent}
      onClick={() => onPlay(entry)}
    >
      <span className={styles.entryLabel}>{entry.label}</span>
      <span className={styles.entryDetail}>
        {entry.isCurrent ? SETTINGS_MENU_COPY.nowPlaying : entry.detail}
      </span>
    </button>
  </li>
)

type MenuBodyProps = GroupProps & {
  /** Names the menu's own radio groups. */
  name: string
  rate: number
  steppedDown: StepDown | null
  onPickRate: (rate: number) => void
  autoplay: boolean
  onPickAutoplay: (isOn: boolean) => void
  onShowInfo: () => void
  onHandoff?: () => void
  handoffLabel?: string
  queue: PlayerQueue | null
  onPlayEntry: (entry: QueueEntry) => void
}

type PlaybackBodyProps = MenuBodyProps

/** How the file is reaching the browser, Playback info, a host's handoff, then the speed and autoplay. */
const PlaybackBody = ({
  mode,
  name,
  rate,
  steppedDown,
  choices,
  onPickRate,
  autoplay,
  onPickAutoplay,
  onShowInfo,
  onHandoff,
  handoffLabel,
}: PlaybackBodyProps) => (
  <>
    {choices?.groups.map((each, index) => (
      <ChoiceGroup
        key={each.legend}
        name={`${name}-choice-${index}`}
        group={each}
        select={choices.select}
      />
    ))}
    <div className={styles.playing}>
      {(choices?.groups.length ?? 0) === 0 && <p className={styles.mode}>{describeMode(mode)}</p>}
      {!!steppedDown && <p className={styles.note}>{stepDownNote(steppedDown)}</p>}
      <button type="button" className={styles.info} onClick={onShowInfo}>
        <span>{SETTINGS_MENU_COPY.playbackInfo}</span>
        <Icon name="next" size={16} />
      </button>
      {!!onHandoff && !!handoffLabel && (
        <button type="button" className={styles.handoff} onClick={onHandoff}>
          <Icon name="play" size={18} />
          <span>{handoffLabel}</span>
        </button>
      )}
    </div>
    <SpeedGroup name={name} rate={rate} onPickRate={onPickRate} />
    <AutoplayGroup name={name} autoplay={autoplay} onPickAutoplay={onPickAutoplay} />
  </>
)

type QueueBodyProps = MenuBodyProps

/** The session's videos in the order they play, then whether the next starts itself and whether they are shuffled. */
const QueueBody = ({
  labelledBy,
  name,
  queue,
  onPlayEntry,
  autoplay,
  onPickAutoplay,
}: QueueBodyProps) => (
  <>
    <ol className={styles.queue} aria-labelledby={labelledBy}>
      {(queue?.entries ?? []).map((entry) => (
        <QueueRow key={entry.key} entry={entry} onPlay={onPlayEntry} />
      ))}
    </ol>
    <AutoplayGroup name={name} autoplay={autoplay} onPickAutoplay={onPickAutoplay} />
    {!!queue?.shuffle && (
      <SwitchGroup
        name={`${name}-shuffle`}
        legend={SETTINGS_MENU_COPY.shuffle}
        isOn={queue.shuffle.isOn}
        onPick={queue.shuffle.set}
      />
    )}
  </>
)

const MENU_BODIES = {
  [MENU_SECTIONS.audio]: AudioGroup,
  [MENU_SECTIONS.subtitles]: SubtitleGroup,
  [MENU_SECTIONS.playback]: PlaybackBody,
  [MENU_SECTIONS.queue]: QueueBody,
} as const satisfies Record<MenuSection, ComponentType<MenuBodyProps>>

type SettingsMenuProps = {
  section: MenuSection
  menuRef: RefObject<HTMLDialogElement | null>
  selection: TrackSelection
  subtitleStatus: SubtitleStatus
  rate: number
  mode: PlaybackMode
  steppedDown?: StepDown | null
  /** The ways the file can play, when the viewer may pick one; a local file has one. */
  choices?: PlayChoices | null
  captionStyle: CaptionStyle
  onPickCaption: (change: Partial<CaptionStyle>) => void
  onPickRate: (rate: number) => void
  autoplay: boolean
  onPickAutoplay: (isOn: boolean) => void
  onShowInfo: () => void
  onClose: () => void
  onHandoff?: () => void
  handoffLabel?: string
  /** The session's videos, for the Queue menu; null where the video plays on its own. */
  queue: PlayerQueue | null
  onPlayEntry: (entry: QueueEntry) => void
}

/**
 * The menu a pill opens over the picture: the audio tracks, the subtitles
 * with the account's size and colour for them, or how the file is reaching the browser, with Playback info for the
 * detail, a host's handoff, and the speed and autoplay under them, or the queue with autoplay and shuffle. Each choice is a
 * native radio group, so the arrow keys, the space bar and screen readers
 * all work as they do anywhere else.
 */
export const SettingsMenu = ({
  section,
  menuRef,
  selection,
  subtitleStatus,
  rate,
  mode,
  steppedDown = null,
  choices = null,
  captionStyle,
  onPickCaption,
  onPickRate,
  autoplay,
  onPickAutoplay,
  onShowInfo,
  onClose,
  onHandoff,
  handoffLabel,
  queue,
  onPlayEntry,
}: SettingsMenuProps) => {
  const id = useId()
  const heading = `${id}-heading`
  const Body = MENU_BODIES[section]
  const groups = useRef<HTMLDivElement>(null)

  // Opening a menu puts the keyboard on its chosen option.
  useEffect(() => {
    const checked = groups.current?.querySelector<HTMLInputElement>('input:checked') ?? null
    if (checked !== null) checked.focus()
  }, [])

  return (
    <div className={styles.layer}>
      <dialog ref={menuRef} open className={styles.menu} aria-labelledby={heading}>
        <header className={styles.header}>
          <h2 id={heading} className={styles.heading}>
            {MENU_TITLES[section]}
          </h2>
          <button
            type="button"
            className={styles.close}
            aria-label={SETTINGS_MENU_COPY.closeMenu}
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <div ref={groups} className={styles.groups}>
          <Body
            labelledBy={heading}
            selection={selection}
            mode={mode}
            subtitleStatus={subtitleStatus}
            name={id}
            rate={rate}
            steppedDown={steppedDown}
            choices={choices}
            captionStyle={captionStyle}
            onPickCaption={onPickCaption}
            onPickRate={onPickRate}
            autoplay={autoplay}
            onPickAutoplay={onPickAutoplay}
            onShowInfo={onShowInfo}
            onHandoff={onHandoff}
            handoffLabel={handoffLabel}
            queue={queue}
            onPlayEntry={onPlayEntry}
          />
        </div>
      </dialog>
    </div>
  )
}
