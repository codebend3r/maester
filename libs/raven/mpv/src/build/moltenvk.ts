import { resolve } from 'node:path'

type MoltenvkBuildCommandsProps = {
  source: string
  buildRoot: string
}

type MoltenvkDerivedDataOfProps = Pick<MoltenvkBuildCommandsProps, 'buildRoot'>

/**
 * Where Xcode keeps MoltenVK's build state. A build starts by removing it with the sources: kept
 * across a fresh copy of the sources, it tells Xcode the dependencies are built, so the script
 * phases that write External/build/Latest's frameworks never run again and the package fails.
 */
export const moltenvkDerivedDataOf = ({ buildRoot }: MoltenvkDerivedDataOfProps) =>
  resolve(buildRoot, 'xcode-derived-data')

export const moltenvkBuildCommands = ({ source, buildRoot }: MoltenvkBuildCommandsProps) => {
  // Upstream packaging removes External/build/Intermediates while Xcode is still running.
  const derivedData = moltenvkDerivedDataOf({ buildRoot })
  return [
    {
      cwd: source,
      args: [
        'xcodebuild',
        'build',
        '-quiet',
        '-project',
        'ExternalDependencies.xcodeproj',
        '-scheme',
        'ExternalDependencies-macOS',
        '-configuration',
        'Release',
        '-destination',
        'generic/platform=macOS',
        '-derivedDataPath',
        resolve(derivedData, 'moltenvk-external'),
        'ARCHS=arm64',
        'ONLY_ACTIVE_ARCH=YES',
        'CODE_SIGNING_ALLOWED=NO',
      ],
    },
    {
      cwd: source,
      args: [
        'xcodebuild',
        'build',
        '-quiet',
        '-project',
        'MoltenVKPackaging.xcodeproj',
        '-scheme',
        'MoltenVK Package (macOS only)',
        '-configuration',
        'Release',
        '-destination',
        'generic/platform=macOS',
        '-derivedDataPath',
        resolve(derivedData, 'moltenvk-package'),
        'ARCHS=arm64',
        'ONLY_ACTIVE_ARCH=YES',
        'CODE_SIGNING_ALLOWED=NO',
      ],
    },
  ]
}
