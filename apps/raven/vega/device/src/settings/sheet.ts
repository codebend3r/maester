import { create } from 'zustand'

import { VEGA_COPY } from '@/copy'

// One line of the sheet: a value to choose, or something to do.
export type SheetOption = {
  key: string
  label: string
  // What choosing it means; null where its name says it all.
  hint: string | null
  // Whether it is the value in use, which wears the tick and has the remote as the sheet opens.
  isChosen: boolean
  onChoose: () => void
}

// What the drawer at the right shows: a setting's choices, what may be done, or a question.
export type SettingsSheet = {
  title: string
  note: string | null
  options: readonly SheetOption[]
}

type OpenProps = {
  sheet: SettingsSheet
  // Hands the remote back to the row the sheet was opened from.
  onClosed: () => void
}

type SettingsSheetState = {
  // The sheet on screen; null with none.
  sheet: SettingsSheet | null
  onClosed: () => void
  open: (props: OpenProps) => void
  // Another sheet in the open one's place, as a question follows what was picked; its row stays the same.
  swap: (sheet: SettingsSheet) => void
  // Where the remote goes as the sheet closes, in place of its row, which what was picked takes away.
  landOn: (onClosed: () => void) => void
  close: () => void
}

const NOTHING = () => {}

// The one sheet Settings has open, which any row opens and the screen draws over everything.
export const useSettingsSheet = create<SettingsSheetState>((set, get) => ({
  sheet: null,
  onClosed: NOTHING,
  open: ({ sheet, onClosed }) => set({ sheet, onClosed }),
  swap: (sheet) => set({ sheet }),
  landOn: (onClosed) => set({ onClosed }),
  close: () => {
    const { onClosed } = get()
    set({ sheet: null, onClosed: NOTHING })
    onClosed()
  },
}))

type ConfirmSheetOfProps = { title: string; note: string; action: string; onConfirm: () => void }

// The keys of a question's two answers.
const ANSWERS = { cancel: 'cancel', confirm: 'confirm' } as const

// A question before something is done. It opens with the remote on Cancel, so a second press by mistake changes nothing.
export const confirmSheetOf = ({
  title,
  note,
  action,
  onConfirm,
}: ConfirmSheetOfProps): SettingsSheet => ({
  title,
  note,
  options: [
    {
      key: ANSWERS.cancel,
      label: VEGA_COPY.settings.cancel,
      hint: null,
      isChosen: false,
      onChoose: NOTHING,
    },
    { key: ANSWERS.confirm, label: action, hint: null, isChosen: false, onChoose: onConfirm },
  ],
})
