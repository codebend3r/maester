import { StyleSheet, Text } from 'react-native'

import { PosterCard } from '@/components/PosterCard'
import { Shelf, type ShelfLink } from '@/components/Shelf'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import type { FoundCard, FoundShelf } from '@/search/searchShelves'
import { COLOURS, FONT_SIZES, PERSON_PHOTO, POSTER } from '@/theme/tokens'

// What is opened, and the key of the card the remote comes back to; null where its shelf has none.
export type OpenFoundProps = { screen: Screen; leftFrom: string | null }

type OpenFound = (props: OpenFoundProps) => void

type FoundPosterProps = { card: FoundCard; isOpening: boolean; onOpen: OpenFound }

const FoundPoster = ({ card, isOpening, onOpen }: FoundPosterProps) => (
  <PosterCard
    title={card.title}
    poster={card.picture}
    job={card.job}
    size={card.job === null ? POSTER : PERSON_PHOTO}
    hasTVPreferredFocus={isOpening}
    onPress={() => onOpen({ screen: card.opens, leftFrom: card.key })}
  >
    {card.job !== null && (
      <>
        <Text numberOfLines={2} style={styles.name}>
          {card.title}
        </Text>
        <Text numberOfLines={2} style={styles.job}>
          {card.job}
        </Text>
      </>
    )}
  </PosterCard>
)

type LinkOfProps = { shelf: FoundShelf; onOpen: OpenFound }

// The way from a shelf of someone's titles to their page; none for any other shelf.
const linkOf = ({ shelf: { title, person, cards }, onOpen }: LinkOfProps): ShelfLink | null =>
  person === null
    ? null
    : {
        words: person.seeAll,
        said: `${person.seeAll}: ${title}`,
        onPress: () =>
          onOpen({
            screen: {
              kind: SCREEN_KINDS.person,
              personId: person.id,
              department: person.department,
              leftFrom: null,
            },
            leftFrom: cards[0]?.key ?? null,
          }),
      }

type FoundShelvesProps = {
  shelves: readonly FoundShelf[]
  // The card the remote starts on; null to leave it where it is.
  openingKey: string | null
  onOpen: OpenFound
}

// Shelves of titles and people, a person in a circle over their name and what they do.
export const FoundShelves = ({ shelves, openingKey, onOpen }: FoundShelvesProps) => (
  <>
    {shelves.map((shelf) => (
      <Shelf key={shelf.key} title={shelf.title} link={linkOf({ shelf, onOpen })}>
        {shelf.cards.map((card) => (
          <FoundPoster
            key={card.key}
            card={card}
            isOpening={card.key === openingKey}
            onOpen={onOpen}
          />
        ))}
      </Shelf>
    ))}
  </>
)

const styles = StyleSheet.create({
  name: { color: COLOURS.bark, fontSize: FONT_SIZES.body, textAlign: 'center' },
  job: { color: COLOURS.lichen, fontSize: FONT_SIZES.small, textAlign: 'center' },
})
