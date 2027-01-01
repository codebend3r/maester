import { Button, ButtonLink } from '@raven/ui'
import { SETTING_ROWS } from '@raven/ui/headless'
import { RowProblem } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SettingRow } from '@/components/SettingRows/SettingRow'
import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { APP_PATHS } from '@/lib/appPaths'
import { COMMON_COPY } from '@/lib/copy'
import { useSignOut } from '@/lib/useSignOut'
import { ProfileGroup } from '@/pages/SettingsPage/ProfileGroup'
import { ScrobblingGroup } from '@/pages/SettingsPage/ScrobblingGroup'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'

const ROWS = SETTING_ROWS.signIn

// The way to sign a TV in as this account, and the way out of it here.
const SignInGroup = () => {
  const end = useSignOut()
  return (
    <SettingGroup heading={ROWS.heading}>
      <SettingRow label={ROWS.signInTv} hint={ROWS.signInTvHint}>
        <ButtonLink to={APP_PATHS.link}>{ROWS.enterCode}</ButtonLink>
      </SettingRow>
      <SettingRow label={ROWS.signOut} hint={ROWS.signOutHint}>
        <Button disabled={end.isPending} onClick={() => end.mutate()}>
          {end.isPending ? COMMON_COPY.signingOut : COMMON_COPY.signOut}
        </Button>
      </SettingRow>
      {end.isError && <RowProblem>{SETTINGS_COPY.signOutFailed(end.error.message)}</RowProblem>}
    </SettingGroup>
  )
}

// The account and its profile, and its scrobbling, which a server without accounts keeps too.
export const AccountSection = () => {
  const access = useAccessState()
  const isApproved = access.kind === ACCESS_KINDS.approved
  return (
    <>
      {isApproved && <ProfileGroup account={access.account} />}
      <ScrobblingGroup />
      {isApproved && <SignInGroup />}
    </>
  )
}
