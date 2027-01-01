// Each distinct value once, in the order they first come.
export const unique = (values: readonly string[]): string[] =>
  values.filter((value, index) => values.indexOf(value) === index)
