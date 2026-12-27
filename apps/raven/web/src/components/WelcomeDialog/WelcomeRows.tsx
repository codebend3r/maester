import { CAPTION_COLOUR_VALUES } from '@raven/core'
import { Icon, type IconName } from '@raven/ui'
import { CAPTION_COLOUR_NAMES, CAPTION_SIZE_NAMES, VIDEO_QUALITY_NAMES } from '@raven/ui/headless'
import { type ComponentType, useId, useState } from 'react'
import { type WelcomeChoices, audioNameOf } from '@/components/WelcomeDialog/choices'
import { WELCOME_COPY as COPY } from '@/components/WelcomeDialog/copy'
import {
  AudioPanel,
  LookPanel,
  type PanelProps,
  QualityPanel,
  SubtitlesPanel,
} from '@/components/WelcomeDialog/WelcomePanels'
import styles from '@/components/WelcomeDialog/WelcomeRows.module.scss'
import { languageNameOf } from '@/lib/languages'

type ValueProps = { choices: WelcomeChoices }

const AudioValue = ({ choices: { audioLanguage } }: ValueProps) => audioNameOf(audioLanguage)

const QualityValue = ({ choices: { videoQuality } }: ValueProps) =>
  VIDEO_QUALITY_NAMES[videoQuality]

const SubtitlesValue = ({ choices: { subtitles } }: ValueProps) => {
  if (!subtitles.on) return COPY.subtitlesOff
  const language =
    subtitles.language === null ? COPY.subtitleLanguageAny : languageNameOf(subtitles.language)
  return COPY.both({ first: COPY.subtitlesOn, second: language })
}

const LookValue = ({
  choices: {
    captionStyle: { size, colour },
  },
}: ValueProps) => (
  <span className={styles.lookValue}>
    <span
      className={styles.sample}
      style={{ color: CAPTION_COLOUR_VALUES[colour] }}
      aria-hidden="true"
    >
      {COPY.sample}
    </span>
    <span>
      {COPY.both({ first: CAPTION_SIZE_NAMES[size], second: CAPTION_COLOUR_NAMES[colour] })}
    </span>
  </span>
)

const WELCOME_ROWS = {
  audio: 'audio',
  quality: 'quality',
  subtitles: 'subtitles',
  look: 'look',
} as const

type WelcomeRow = (typeof WELCOME_ROWS)[keyof typeof WELCOME_ROWS]

type RowParts = {
  icon: IconName
  label: string
  // What is set now, said while the row is closed too.
  Value: ComponentType<ValueProps>
  // What changes it, under the row while it is open.
  Panel: ComponentType<PanelProps>
}

const ROW_PARTS = {
  [WELCOME_ROWS.audio]: {
    icon: 'volume',
    label: COPY.audio,
    Value: AudioValue,
    Panel: AudioPanel,
  },
  [WELCOME_ROWS.quality]: {
    icon: 'monitor',
    label: COPY.quality,
    Value: QualityValue,
    Panel: QualityPanel,
  },
  [WELCOME_ROWS.subtitles]: {
    icon: 'captions',
    label: COPY.subtitles,
    Value: SubtitlesValue,
    Panel: SubtitlesPanel,
  },
  [WELCOME_ROWS.look]: {
    icon: 'lettering',
    label: COPY.look,
    Value: LookValue,
    Panel: LookPanel,
  },
} as const satisfies Record<WelcomeRow, RowParts>

type RowProps = PanelProps & { row: WelcomeRow; isOpen: boolean; onToggle: () => void }

const Row = ({ row, isOpen, onToggle, choices, onChange }: RowProps) => {
  const panelId = useId()
  const { icon, label, Value, Panel } = ROW_PARTS[row]
  return (
    <li className={styles.item}>
      <button
        type="button"
        className={styles.row}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={onToggle}
      >
        <span className={styles.icon}>
          <Icon name={icon} />
        </span>
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>
          <Value choices={choices} />
        </span>
        <span className={styles.chevron}>
          <Icon name="expand" size={16} />
        </span>
      </button>
      {isOpen && (
        <div id={panelId} className={styles.panel}>
          <Panel choices={choices} onChange={onChange} />
        </div>
      )}
    </li>
  )
}

/**
 * What the welcome asks, a row each: a closed row says what is set now, and a press opens it in
 * place. One is open at a time, so the dialog stays short.
 */
export const WelcomeRows = ({ choices, onChange }: PanelProps) => {
  const [openRow, setOpenRow] = useState<WelcomeRow | null>(null)
  return (
    <ul className={styles.rows}>
      {Object.values(WELCOME_ROWS).map((row) => (
        <Row
          key={row}
          row={row}
          isOpen={row === openRow}
          onToggle={() => setOpenRow(row === openRow ? null : row)}
          choices={choices}
          onChange={onChange}
        />
      ))}
    </ul>
  )
}
