import { type Credit, castMembers } from '@raven/core'
import { CAST_ROW_COPY } from '@/components/CastRow/copy'
import { PeopleRow } from '@/components/PeopleRow/PeopleRow'

type CastRowProps = {
  credits: readonly Credit[]
  title?: string
}

// Cast & Crew: everyone credited, each with their roles; nothing without credits.
export const CastRow = ({ credits, title = CAST_ROW_COPY.title }: CastRowProps) => {
  const members = castMembers(credits)
  return (
    members.length > 0 && (
      <PeopleRow
        members={members}
        title={title}
        earlier={CAST_ROW_COPY.earlier}
        later={CAST_ROW_COPY.later}
      />
    )
  )
}
