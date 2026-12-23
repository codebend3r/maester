import { StudioToolbar } from '@/components/StudioWall/StudioToolbar'
import { StudioWall } from '@/components/StudioWall/StudioWall'
import { useAddressSearch } from '@/lib/useSearch'
import type { SectionProps } from '@/pages/LibraryPage/sections/sectionParts'

// The studios behind the library's titles, as the wall of every library's is, counting this one's alone.
export const StudiosSection = ({ library, frame }: SectionProps) => {
  const search = useAddressSearch()
  return frame({
    tools: <StudioToolbar search={search} />,
    children: <StudioWall libraryId={library.id} search={search} />,
  })
}
