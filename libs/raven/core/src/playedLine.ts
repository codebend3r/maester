type WithinLengthProps = { value: number; length: number }

// `value` kept between the start and `length`.
export const withinLength = ({ value, length }: WithinLengthProps): number =>
  Math.min(length, Math.max(0, value))

type PlayedOfProps = { at: number; duration: number }

// How far along a player's line the spot `at` is, 0 to 1; at its start while the length is not known.
export const playedFractionOf = ({ at, duration }: PlayedOfProps): number =>
  duration > 0 ? withinLength({ value: at, length: duration }) / duration : 0

// The same as a width or an offset: `'40%'`.
export const playedShareOf = (spot: PlayedOfProps): `${number}%` =>
  `${playedFractionOf(spot) * 100}%`
