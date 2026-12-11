type SequenceArgs<Item, Result> = {
  items: readonly Item[]
  run: (item: Item) => Promise<Result>
}

// One at a time, in order: the arrs answer `database is locked` when they are hit in parallel.
export const inSequence = async <Item, Result>({
  items,
  run,
}: SequenceArgs<Item, Result>): Promise<Result[]> =>
  items.reduce<Promise<Result[]>>(
    async (done, item) => [...(await done), await run(item)],
    Promise.resolve([]),
  )
