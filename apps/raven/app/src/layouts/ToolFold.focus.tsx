import { ScrollView } from 'react-native'

import { Text } from '@/layouts/Text'
import { PanelOption, ToolPanel, usePanelStyles, useToolPanel } from '@/layouts/ToolPanel.focus'
import { PillFace, TvPill } from '@/layouts/TvPill.focus'
import { TOOL_PANEL_COPY } from '@/layouts/copy'
import type { ToolFoldProps } from '@/layouts/gridKit'
import { tvSize } from '@/theme/tvSizes'

const FOLD_WIDTH = tvSize(520)

type FocusToolFoldProps = Pick<
  ToolFoldProps,
  'label' | 'accessibilityLabel' | 'icon' | 'choices' | 'turn'
> & {
  // What the panel ends in, under its choices.
  foot?: ToolFoldProps['children']
}

/**
 * A few tools as one pill that says what is chosen, and the panel it opens under itself: every
 * choice on a line of its own, the one in use ticked, a sort's with the way it runs, which
 * pressing that line again turns round.
 */
export const FocusToolFold = ({
  label,
  accessibilityLabel,
  icon,
  choices,
  turn = null,
  foot,
}: FocusToolFoldProps) => {
  const { view, anchor, isOpen, open, close } = useToolPanel()
  const styles = usePanelStyles()
  const chosen = choices.find(({ isOn }) => isOn) ?? null
  const face = { icon, label, value: chosen?.label ?? null, note: turn?.label ?? null }
  return (
    <>
      <TvPill
        {...face}
        onPress={open}
        spoken={[accessibilityLabel, ...(turn === null ? [] : [turn.label])].join(', ')}
        view={view}
      />
      {isOpen && (
        <ToolPanel
          anchor={anchor}
          onClose={close}
          pill={<PillFace {...face} isFocused />}
          title={label}
          width={FOLD_WIDTH}
        >
          <ScrollView contentContainerStyle={styles.options}>
            {choices.map(({ key, label: name, isOn, onPress }, at) => {
              const way = isOn ? turn : null
              return (
                <PanelOption
                  key={key}
                  detail={way?.label ?? null}
                  detailIcon={way?.icon ?? null}
                  isOn={isOn}
                  isPreferred={chosen === null ? at === 0 : key === chosen.key}
                  label={name}
                  onPress={way?.onPress ?? onPress}
                />
              )
            })}
          </ScrollView>
          {foot}
          {turn !== null && <Text style={styles.hint}>{TOOL_PANEL_COPY.turn}</Text>}
        </ToolPanel>
      )}
    </>
  )
}
