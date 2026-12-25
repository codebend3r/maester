import { type Studio, studioPath } from '@raven/core'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

type StudioStepLinkProps = {
  studio: Studio
  libraryId: number | null
  className: string | undefined
  label: string
  // Whether it is the studio the page is on.
  isOpen?: boolean
  children: ReactNode
}

/**
 * A link from one studio's page to another's, which takes its place and keeps how the studios were
 * come to, so Back and Close leave them in one.
 */
export const StudioStepLink = ({
  studio,
  libraryId,
  className,
  label,
  isOpen = false,
  children,
}: StudioStepLinkProps) => {
  const { state } = useLocation()
  return (
    <Link
      to={studioPath({ studioKey: studio.key, libraryId })}
      replace
      state={state}
      className={className}
      aria-label={label}
      aria-current={isOpen ? 'page' : undefined}
    >
      {children}
    </Link>
  )
}
