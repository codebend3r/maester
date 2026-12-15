import { describe, expect, it } from 'bun:test'
import { TOKEN_GROUPS, parseTokens } from '@raven/core'
import { groupTokens, sectionNumber } from '@/lib/designPage'

const TOKENS = parseTokens(`
  :root {
    --color-night: #15201e;
    --space-0: 0.25rem;
    --radius-sm: 4px;
    --space-1: 0.5rem;
  }
`)

describe('groupTokens', () => {
  it('puts each token in the first group that has it, leaves out the rest and the empty groups', () => {
    const groups = groupTokens({
      tokens: TOKENS,
      groups: [
        {
          name: 'Spacing',
          has: (token) => token.group === TOKEN_GROUPS.space,
          sample: () => 'bar',
        },
        { name: 'Empty', has: () => false, sample: () => 'none' },
        {
          name: 'Rest',
          has: (token) => token.group !== TOKEN_GROUPS.colour,
          sample: (name) => name,
        },
      ],
    })
    expect(
      groups.map((group) => [group.name, group.rows.map((row) => `${row.name} ${row.sample}`)]),
    ).toEqual([
      ['Spacing', ['--space-0 bar', '--space-1 bar']],
      ['Rest', ['--radius-sm --radius-sm']],
    ])
  })
})

describe('sectionNumber', () => {
  it('numbers a section by its place, in two digits', () => {
    expect(sectionNumber({ order: ['logo', 'colour'], id: 'colour' })).toBe('02')
  })
})
