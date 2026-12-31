import {
  type FilterChoice,
  LISTING_FILTER_LABELS,
  type ListingFacets,
  type ListingFilter,
  type ListingFilters,
  filterToggled,
  pickedCount,
  pickedOf,
} from '@raven/core'
import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { Text } from '@/layouts/Text'
import { PanelOption, ToolPanel, usePanelStyles, useToolPanel } from '@/layouts/ToolPanel.focus'
import { PillFace, TvPill } from '@/layouts/TvPill.focus'
import { FILTER_COPY } from '@/layouts/copy'
import { type FilterFoldProps, foldLabelOf } from '@/layouts/gridKit'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

const PANEL = { width: tvSize(840), height: tvSize(656) } as const

type Group = ListingFacets['filters'][number]

type SummaryOfProps = { group: Group; filters: ListingFilters }

// What a filter is set to, at the end of its line: "Any", "Drama" or "4 picked".
const summaryOf = ({ group, filters }: SummaryOfProps): string => {
  const picked = pickedOf({ filters, filter: group.filter })
  if (picked.length === 0) return FILTER_COPY.any
  const first = group.choices.find(({ value }) => picked.includes(value))
  return picked.length === 1 && first !== undefined
    ? first.label
    : FILTER_COPY.picked(picked.length)
}

type FilterGroupsProps = {
  groups: readonly Group[]
  shown: ListingFilter | null
  filters: ListingFilters
  onShow: (filter: ListingFilter) => void
}

// The filters down the panel's left: the remote landing on one shows its choices beside it.
const FilterGroups = ({ groups, shown, filters, onShow }: FilterGroupsProps) => (
  <FocusBand>
    <View style={usePanelStyles().options}>
      {groups.map((group, at) => (
        <PanelOption
          key={group.filter}
          detail={summaryOf({ group, filters })}
          hasTick={false}
          isOn={group.filter === shown}
          isPreferred={at === 0}
          label={LISTING_FILTER_LABELS[group.filter]}
          onFocused={() => onShow(group.filter)}
          onPress={() => onShow(group.filter)}
        />
      ))}
    </View>
  </FocusBand>
)

type FilterChoicesProps = {
  choices: readonly FilterChoice[]
  picked: readonly string[]
  onToggle: (value: string) => void
}

// One filter's choices, each ticked while picked, with how many titles it would list.
const FilterChoices = ({ choices, picked, onToggle }: FilterChoicesProps) => (
  <FocusBand isFilling>
    <ScrollView contentContainerStyle={usePanelStyles().options}>
      {choices.map(({ value, label, count }) => {
        const isOn = picked.includes(value)
        return (
          <PanelOption
            key={value}
            detail={String(count)}
            isFaint={count === 0 && !isOn}
            isOn={isOn}
            label={label}
            onPress={() => onToggle(value)}
          />
        )
      })}
    </ScrollView>
  </FocusBand>
)

/**
 * A library's filters: a pill that says how many are on, and a panel of them, each filter down
 * the left and its choices beside it. Choices of one filter widen what it lets through, and each
 * filter narrows what the others do; the page and every count follow each press.
 */
export const FocusFilterFold = ({ facets, filters, match, onChange }: FilterFoldProps) => {
  const { view, anchor, isOpen, open, close } = useToolPanel()
  const [asked, setAsked] = useState<ListingFilter | null>(null)
  const styles = useStyles()
  const picked = pickedCount(filters)
  const groups = facets?.filters ?? []
  const shown = groups.find(({ filter }) => filter === asked) ?? groups[0] ?? null
  // A server too old to filter says nothing to filter by, and is offered no way to.
  if (groups.length === 0 && picked === 0) return null
  const face = {
    icon: APP_ICONS.filter,
    label: FILTER_COPY.label,
    value: picked === 0 ? null : FILTER_COPY.on(picked),
  }
  return (
    <>
      <TvPill
        {...face}
        onPress={open}
        spoken={
          face.value === null
            ? FILTER_COPY.label
            : foldLabelOf({ label: FILTER_COPY.label, values: [face.value] })
        }
        view={view}
      />
      {isOpen && (
        <ToolPanel
          {...PANEL}
          anchor={anchor}
          onClose={close}
          pill={<PillFace {...face} isFocused />}
          title={FILTER_COPY.panel}
        >
          <View style={styles.columns}>
            <View style={styles.groups}>
              <FilterGroups
                filters={filters}
                groups={groups}
                onShow={setAsked}
                shown={shown?.filter ?? null}
              />
            </View>
            {shown !== null && (
              <View
                key={shown.filter}
                accessibilityLabel={LISTING_FILTER_LABELS[shown.filter]}
                style={styles.choices}
              >
                <FilterChoices
                  choices={shown.choices}
                  onToggle={(value) =>
                    onChange(filterToggled({ filters, filter: shown.filter, value }))
                  }
                  picked={pickedOf({ filters, filter: shown.filter })}
                />
              </View>
            )}
          </View>
          <View style={styles.foot}>
            <Text style={styles.match}>{match ?? ''}</Text>
            <TvPill
              icon={APP_ICONS.close}
              label={FILTER_COPY.clear}
              onPress={() => onChange({})}
              spoken={FILTER_COPY.clear}
            />
          </View>
        </ToolPanel>
      )}
    </>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    columns: { flex: 1, flexDirection: 'row', gap: TV_SIZES.space4 },
    groups: { width: tvSize(360) },
    choices: { flex: 1 },
    foot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: TV_SIZES.space3,
      borderTopWidth: tvSize(1),
      borderTopColor: colours.line,
    },
    match: { color: colours.text, fontSize: tvSize(26), fontWeight: '600' },
  }),
)
