import {
  DESKTOP_REPLIES,
  DESKTOP_REQUESTS,
  type DesktopRequest,
  UPDATE_WORDS,
  type UpdateStatus,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { SETTING_ROWS } from '@raven/ui/headless'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { QueryRows } from '@/components/SettingRows/QueryRows'
import { RowProblem, RowSaid } from '@/components/SettingRows/RowNotes'
import { FactRow, SettingRow } from '@/components/SettingRows/SettingRow'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { readMain, refusalText } from '@/desktop/client'
import { handled } from '@/lib/handled'
import { DESKTOP_QUERY_KEYS } from '@/desktop/queryKeys'
import { UPDATES_COPY } from '@/desktop/settings/copy'
import { useDesktop } from '@/stores/desktop'

// When the release check last ran.
const checkedLine = (checkedAt: UpdateStatus['checkedAt']): string =>
  checkedAt === null
    ? UPDATES_COPY.notChecked
    : UPDATES_COPY.lastChecked(new Date(checkedAt).toLocaleString())

type ResultsOfProps = {
  status: UpdateStatus
  hasJustChecked: boolean
}

// The result lines a status holds; "newest" only from a check this visit just ran.
const resultsOf = ({ status, hasJustChecked }: ResultsOfProps): string[] => {
  const newer = status.latest === null ? [] : [UPDATE_WORDS.newer(status.latest)]
  const failed = status.problem === null ? [] : [`${UPDATE_WORDS.failed} ${status.problem}`]
  const lines = [...newer, ...failed]
  // A stored null `latest` says only that this session has not found one, not that none exists.
  if (lines.length === 0 && hasJustChecked) return [UPDATE_WORDS.current(status.current)]
  return lines
}

type UpdateRequest = Extract<
  DesktopRequest,
  { type: typeof DESKTOP_REQUESTS.setUpdateCheck | typeof DESKTOP_REQUESTS.checkForUpdates }
>

// Raven's version on this computer and its release check: when it last ran, the daily switch, and what it found.
export const UpdateRows = () => {
  const { client } = useDesktop()
  const queryClient = useQueryClient()
  const isCheckingNow = useRef(false)
  const [isChecking, setIsChecking] = useState(false)
  // Bumped on each answer, so the results remount and the live region speaks them again.
  const [round, setRound] = useState(0)
  const [hasJustChecked, setHasJustChecked] = useState(false)
  const [refusal, setRefusal] = useState('')
  // The switch as the person last set it, shown until main answers that pick.
  const [picked, setPicked] = useState<boolean | null>(null)
  const lastPick = useRef(0)

  const read = useQuery({
    queryKey: DESKTOP_QUERY_KEYS.updates,
    queryFn: async (): Promise<UpdateStatus> => {
      const reply = await readMain({
        client,
        request: { type: DESKTOP_REQUESTS.readUpdates },
        fallback: UPDATES_COPY.unreadable,
      })
      return reply.status
    },
    retry: false,
  })

  type SendProps = {
    request: UpdateRequest
    fallback: string
  }

  // Sends `request` and keeps the status main answers with; false when it answered otherwise.
  const send = async ({ request, fallback }: SendProps): Promise<boolean> => {
    setRefusal('')
    const reply = await client.request(request)
    if (reply.type !== DESKTOP_REPLIES.updates) {
      setRefusal(refusalText({ reply, fallback }))
      return false
    }
    queryClient.setQueryData(DESKTOP_QUERY_KEYS.updates, reply.status)
    return true
  }

  const setEnabled = async (isEnabled: boolean) => {
    lastPick.current += 1
    const pick = lastPick.current
    setPicked(isEnabled)
    await send({
      request: { type: DESKTOP_REQUESTS.setUpdateCheck, isEnabled },
      fallback: UPDATES_COPY.unchanged,
    })
    if (pick === lastPick.current) setPicked(null)
  }

  const checkNow = async () => {
    if (isCheckingNow.current) return
    isCheckingNow.current = true
    setIsChecking(true)
    const isAnswered = await send({
      request: { type: DESKTOP_REQUESTS.checkForUpdates },
      fallback: UPDATES_COPY.unchecked,
    })
    isCheckingNow.current = false
    setIsChecking(false)
    if (!isAnswered) return
    setHasJustChecked(true)
    setRound((current) => current + 1)
  }

  const openRelease = async () => {
    setRefusal('')
    const reply = await client.request({ type: DESKTOP_REQUESTS.openRelease })
    if (reply.type === DESKTOP_REPLIES.done) return
    setRefusal(refusalText({ reply, fallback: UPDATES_COPY.unopened }))
  }

  const status = read.data ?? null
  const results = status === null ? [] : resultsOf({ status, hasJustChecked })

  return (
    <>
      <QueryRows query={read}>
        {({ current, checkedAt, isEnabled, latest }) => (
          <>
            <FactRow
              label={SETTING_ROWS.about.version}
              hint={checkedLine(checkedAt)}
              value={current}
            />
            <SwitchRow
              label={UPDATES_COPY.checkDaily}
              hint={UPDATES_COPY.checkDailyHint}
              isOn={picked ?? isEnabled}
              onChange={(isOn) => handled(setEnabled(isOn))}
            />
            <SettingRow label={UPDATES_COPY.updates} hint={UPDATES_COPY.updatesHint}>
              {latest !== null && (
                <Button tone={BUTTON_TONES.primary} onClick={() => handled(openRelease())}>
                  {UPDATES_COPY.whatsNew}
                </Button>
              )}
              {/* aria-disabled, not disabled: disabling the focused button would drop focus to the page. */}
              <Button aria-disabled={isChecking} onClick={() => handled(checkNow())}>
                {UPDATES_COPY.checkNow}
              </Button>
            </SettingRow>
          </>
        )}
      </QueryRows>
      <RowSaid>{results.length > 0 && <span key={round}>{results.join(' ')}</span>}</RowSaid>
      {refusal !== '' && <RowProblem>{refusal}</RowProblem>}
    </>
  )
}
