import type { RuleTester } from 'oxlint/plugins-dev'

/**
 * The oxlint plugin behind CLAUDE.md's comment rule: a comment that fits on one line uses `//`,
 * and a comment that spans more than one line is one `/** ... *\/` block. Every project's
 * `lint:ts` loads it through `tooling/oxlint/base.json`, and `oxlint --fix` rewrites each break in
 * place. A JSX comment stays `{/* ... *\/}`, a comment with code after it on the same line cannot
 * be `//`, and a tool's directive keeps the form its tool reads.
 */

// oxlint names its plugin types only through `RuleTester`, so they are read from its signature.
type Rule = Parameters<RuleTester['run']>[1]
type CreateRule = Extract<Rule, { create: unknown }>
type Context = Parameters<CreateRule['create']>[0]
type Comment = ReturnType<Context['sourceCode']['getAllComments']>[number]
type Range = Comment['range']

const PRINT_WIDTH = 100
const COMMENT_TYPES = { line: 'Line', block: 'Block' } as const
const JSX_EMPTY = 'JSXEmptyExpression'

const MESSAGES = {
  oneLine: 'a one-line comment uses //',
  multiLine: 'a comment over more than one line is /** ... */',
  stacked: 'a comment over more than one line is /** ... */, not stacked //',
} as const

type Edit = { range: Range; replacement: string; message: string }

const DIRECTIVE =
  /^(\/\/\/|\/\/\s*(@ts-|oxlint-|eslint-|prettier-|istanbul|c8 |#region|#endregion|@vite-ignore|spellchecker)|\/\*\s*(oxlint-|eslint-|@vite-ignore|webpack|[#@]__PURE__|istanbul|c8 |global )|\/\*!)/

type LineAround = { indent: string; isOwnLine: boolean; isLastOnLine: boolean }

type LineAroundProps = { text: string; range: Range }

const lineAround = ({ text, range: [start, end] }: LineAroundProps): LineAround => {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  const lineEnd = text.indexOf('\n', end)
  const before = text.slice(lineStart, start)
  const after = text.slice(end, lineEnd === -1 ? text.length : lineEnd)
  return {
    indent: before.match(/^\s*/)?.[0] ?? '',
    isOwnLine: before.trim() === '',
    isLastOnLine: after.trim() === '',
  }
}

const blockLines = (comment: string): string[] => {
  const inner = comment.replace(/^\/\*\*?/, '').replace(/\*\/$/, '')
  const lines = inner.split('\n').map((line) => line.replace(/^\s*\* ?/, '').trimEnd())
  const first = lines.findIndex((line) => line.trim() !== '')
  const last = lines.findLastIndex((line) => line.trim() !== '')
  if (first === -1) return []
  const [opening = '', ...rest] = lines.slice(first, last + 1)
  return [opening.trim(), ...rest]
}

type CommentEditProps = { text: string; comment: Comment }

const blockEdit = ({ text, comment: { range } }: CommentEditProps): Edit | undefined => {
  const source = text.slice(...range)
  const lines = blockLines(source)
  const { indent, isOwnLine, isLastOnLine } = lineAround({ text, range })
  const [only] = lines
  const isMultiLine = source.includes('\n')
  const fitsWidth = !!only && indent.length + '// '.length + only.length <= PRINT_WIDTH
  const canBeLine =
    lines.length === 1 && !!only && isLastOnLine && (!isMultiLine || !isOwnLine || fitsWidth)
  if (canBeLine) return { range, replacement: `// ${only}`, message: MESSAGES.oneLine }
  if (!isMultiLine || source.startsWith('/**')) return undefined
  return { range, replacement: source.replace(/^\/\*/, '/**'), message: MESSAGES.multiLine }
}

type RunsProps = { text: string; lines: Comment[] }

// Consecutive own-line `//` comments, each run one paragraph.
const runsOf = ({ text, lines }: RunsProps): Comment[][] =>
  lines.reduce<Comment[][]>((runs, comment) => {
    const last = runs.at(-1)
    const previous = last?.at(-1)
    const isNext = !!previous && /^[ \t]*\n[ \t]*$/.test(text.slice(previous.end, comment.start))
    if (!last || !isNext) return runs.concat([[comment]])
    return runs.with(runs.length - 1, [...last, comment])
  }, [])

type RunEditProps = { text: string; run: Comment[] }

const runEdit = ({ text, run }: RunEditProps): Edit | undefined => {
  const [first] = run
  const last = run.at(-1)
  if (run.length < 2 || !first || !last) return undefined
  const contents = run.map((comment) => comment.value.replace(/^ /, '').trimEnd())
  if (contents.some((line) => line.includes('*/'))) return undefined
  const { indent } = lineAround({ text, range: first.range })
  const body = contents.map((line) => (line === '' ? `${indent} *` : `${indent} * ${line}`))
  return {
    range: [first.start, last.end],
    replacement: ['/**', ...body, `${indent} */`].join('\n'),
    message: MESSAGES.stacked,
  }
}

type WithinProps = { comment: Comment; boxes: Range[] }

const isWithin = ({ comment, boxes }: WithinProps): boolean =>
  boxes.some(([start, end]) => comment.start >= start && comment.end <= end)

const commentForm: CreateRule = {
  meta: { type: 'layout', fixable: 'code' },
  create: (context) => {
    const { sourceCode } = context
    // `{/* ... */}` is the only comment JSX has, so the comment inside an empty expression stays.
    const jsxComments: Range[] = []
    return {
      JSXExpressionContainer: (node) => {
        if (node.expression.type === JSX_EMPTY) jsxComments.push(node.range)
      },
      'Program:exit': () => {
        const { text } = sourceCode
        const checked = sourceCode
          .getAllComments()
          .filter(
            (comment) =>
              !isWithin({ comment, boxes: jsxComments }) &&
              !DIRECTIVE.test(text.slice(...comment.range)),
          )
        const blocks = checked
          .filter((comment) => comment.type === COMMENT_TYPES.block)
          .flatMap((comment) => blockEdit({ text, comment }) ?? [])
        const ownLines = checked.filter(
          (comment) =>
            comment.type === COMMENT_TYPES.line &&
            lineAround({ text, range: comment.range }).isOwnLine,
        )
        const runs = runsOf({ text, lines: ownLines }).flatMap(
          (run) => runEdit({ text, run }) ?? [],
        )
        ;[...blocks, ...runs].forEach(({ range, replacement, message }) =>
          context.report({
            message,
            node: { range },
            fix: (fixer) => fixer.replaceTextRange(range, replacement),
          }),
        )
      },
    }
  },
}

// oxlint loads a plugin through its default export.
export default {
  meta: { name: 'maester' },
  rules: { 'comment-form': commentForm },
}
