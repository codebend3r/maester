import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '@playwright/test'
import { expectNoAxeViolations } from '@tooling/web/axe'
import { mailHtml } from '@/template'

const TEMPLATES = join(import.meta.dirname, '..', 'templates')

const LINK = 'https://raven.maester.tv/'

type Email = { name: string; html: string }

// The emails Supabase Auth sends, from their files, and the one layout the sign-up alert's all wear.
const EMAILS: readonly Email[] = [
  ...readdirSync(TEMPLATES).map((name) => ({
    name,
    html: readFileSync(join(TEMPLATES, name), 'utf8'),
  })),
  {
    name: 'the sign-up alert',
    html: mailHtml({
      heading: 'Welcome to Raven',
      paragraphs: ['Your account is approved.', 'Here is how to start.'],
      features: [{ title: 'Requests', text: 'Ask for a movie or a show.' }],
      closing: 'Enjoy the library.',
      action: { label: 'Open Raven', url: LINK },
      logo: `${LINK}brand/raven-mark-on-dark.png`,
    }),
  },
]

EMAILS.forEach(({ name, html }) =>
  test(`${name} has no axe-core violations`, async ({ page }) => {
    // The words are what is read; the mark is on the web app, which this suite never reaches.
    await page.route('**/*', (route) => route.abort())
    await page.setContent(html)
    await expectNoAxeViolations({ page })
  }),
)
