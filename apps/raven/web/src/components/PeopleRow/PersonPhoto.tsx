import { type CastMember, initialsOf } from '@raven/core'
import { type ComponentType, useState } from 'react'
import { api } from '@/lib/api'

// Whether a person shows their photo, or their initials where TMDB has none or it does not load.
const PHOTO_KINDS = { photo: 'photo', initials: 'initials' } as const
type PhotoKind = (typeof PHOTO_KINDS)[keyof typeof PHOTO_KINDS]

type PhotoViewProps = { photo: string | null; name: string; onFail: () => void }

type PhotoProps = PhotoViewProps

const Photo = ({ photo, onFail }: PhotoProps) => (
  <img src={photo ?? undefined} alt="" loading="lazy" decoding="async" onError={onFail} />
)

type InitialsProps = PhotoViewProps

const Initials = ({ name }: InitialsProps) => <span aria-hidden="true">{initialsOf(name)}</span>

const PERSON_PHOTOS = {
  [PHOTO_KINDS.photo]: Photo,
  [PHOTO_KINDS.initials]: Initials,
} as const satisfies Record<PhotoKind, ComponentType<PhotoViewProps>>

type PersonPhotoProps = { person: Pick<CastMember, 'personId' | 'name' | 'photoVersion'> }

// A person's photo, else their initials; the round frame is the container's to give.
export const PersonPhoto = ({ person }: PersonPhotoProps) => {
  // The photo that failed, so another person's, or a newer one of theirs, is still tried.
  const [failed, setFailed] = useState<string | null>(null)
  const url = api.photoUrl(person)
  const photo = url === failed ? null : url
  const View = PERSON_PHOTOS[photo === null ? PHOTO_KINDS.initials : PHOTO_KINDS.photo]
  return <View photo={photo} name={person.name} onFail={() => setFailed(url)} />
}
