import { CARD_SIZES, type CardSize } from '@/stores/cardSize'

export const CARD_SIZE_COPY = {
  group: 'Card size',
  smaller: 'Smaller cards',
  larger: 'Larger cards',
  sizes: {
    [CARD_SIZES.extraSmall]: 'Extra small',
    [CARD_SIZES.small]: 'Small',
    [CARD_SIZES.medium]: 'Medium',
    [CARD_SIZES.large]: 'Large',
    [CARD_SIZES.extraLarge]: 'Extra large',
  } as const satisfies Record<CardSize, string>,
} as const
