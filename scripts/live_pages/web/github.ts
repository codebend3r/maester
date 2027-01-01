import { COPY, JOB_NAMES, SAID } from '@/copy'
import { escape, putOrHide, IDS } from '@/dom'
import { JOB_STATES, type Job, type PullRequest, type Run } from '@/model'
import { since } from '@/time'

const ORDER = Object.keys(JOB_NAMES)

const byState = (one: Job, other: Job) =>
  ORDER.indexOf(one.state) - ORDER.indexOf(other.state) || one.name.localeCompare(other.name)

const dot = ({ name, state, link }: Job) => {
  const said = `${escape(name)}: ${JOB_NAMES[state]}`
  return `<li><a class="${state}" href="${escape(link)}" title="${said}" aria-label="${said}"></a></li>`
}

const busyRow = ({ name, state, link, started }: Job) =>
  `<li class="${state}"><a href="${escape(link)}">${escape(name)}</a>${state === JOB_STATES.fail ? `<span>${COPY.failed}</span>` : since(started)}</li>`

type Group = { pull: PullRequest; group: PullRequest['groups'][number] }
const groupBox = ({ pull: { pr, url }, group: { title, jobs } }: Group) => {
  const sorted = jobs.toSorted(byState)
  const counts = Object.entries(JOB_NAMES)
    .map(([state, name]) => ({ name, count: jobs.filter((job) => job.state === state).length }))
    .filter(({ count }) => count)
    .map(({ name, count }) => `${count} ${name}`)
  const busy = sorted.filter(
    ({ state }) => state === JOB_STATES.fail || state === JOB_STATES.running,
  )
  const link = `<a href="${escape(url)}">${SAID.pullRequest(escape(pr))}</a>`
  const live = busy.length ? `<ul class="live">${busy.map(busyRow).join('')}</ul>` : ''
  return `<section class="checks"><h2>${escape(title)}</h2><p>${SAID.checked({ counts: counts.join(', '), link })}</p><ul class="dots">${sorted.map(dot).join('')}</ul>${live}</section>`
}

export const drawGithub = ({ github }: Run) =>
  putOrHide({
    id: IDS.github,
    html: (github?.groups ?? [])
      .map((group) => github && groupBox({ pull: github, group }))
      .join(''),
  })
