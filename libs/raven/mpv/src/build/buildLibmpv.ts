import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fetchSources } from '@/build/fetchSources'
import { refreshSourceBundle } from '@/build/sourceBundle'
import { auditNative } from '@/build/auditNative'
import { moltenvkBuildCommands, moltenvkDerivedDataOf } from '@/build/moltenvk'
import { libmpvLinkLibraries, RPATHS, withLinkLibraries } from '@/build/linkage'
import {
  digest,
  inSequence,
  output,
  PATCHES,
  prefix,
  project,
  requireMacArm,
  resources,
  run,
  SHIPPED_LIBRARIES,
  work,
  write,
} from '@/build/context'
import { NATIVE_TARGETS } from '@/target'

requireMacArm()
// No installation or global Xcode selection here. CI supplies its own scoped toolchain.
await run({ args: ['xcrun', 'metal', '--version'] })
const locked = await fetchSources()
const src = (name: string) => resolve(work, 'sources', name)
const jobs = String(Math.max(1, Number(await output({ args: ['sysctl', '-n', 'hw.logicalcpu'] }))))
const sdk = await output({ args: ['xcrun', '--sdk', 'macosx', '--show-sdk-path'] })
const env = {
  CC: await output({ args: ['xcrun', '--find', 'clang'] }),
  CXX: await output({ args: ['xcrun', '--find', 'clang++'] }),
  OBJC: await output({ args: ['xcrun', '--find', 'clang'] }),
  OBJCXX: await output({ args: ['xcrun', '--find', 'clang++'] }),
  CPATH: '',
  C_INCLUDE_PATH: '',
  CPLUS_INCLUDE_PATH: '',
  LIBRARY_PATH: '',
  DYLD_LIBRARY_PATH: '',
  DYLD_FALLBACK_LIBRARY_PATH: '',
  MACOSX_DEPLOYMENT_TARGET: '12.0',
  SDKROOT: sdk,
  CFLAGS: `-O2 -fPIC -arch arm64 -mmacosx-version-min=12.0 -isysroot ${sdk} -I${prefix}/include`,
  CXXFLAGS: `-O2 -fPIC -arch arm64 -mmacosx-version-min=12.0 -isysroot ${sdk} -I${prefix}/include`,
  LDFLAGS: `-arch arm64 -mmacosx-version-min=12.0 -isysroot ${sdk} -L${prefix}/lib`,
  PKG_CONFIG_PATH: '',
  PKG_CONFIG_LIBDIR: `${prefix}/lib/pkgconfig:${prefix}/share/pkgconfig`,
  CMAKE_PREFIX_PATH: prefix,
  CMAKE_IGNORE_PREFIX_PATH: '/opt/homebrew;/usr/local',
  SOURCE_DATE_EPOCH: '1761868800',
  GIT_CEILING_DIRECTORIES: resolve(work, 'sources'),
}
await rm(resolve(work, 'sources'), { recursive: true, force: true })
await rm(moltenvkDerivedDataOf({ buildRoot: work }), { recursive: true, force: true })
await rm(prefix, { recursive: true, force: true })
await rm(resources, { recursive: true, force: true })
await mkdir(prefix, { recursive: true })
await inSequence({
  items: locked,
  each: async (source) => {
    await mkdir(src(source.name), { recursive: true })
    await run({
      args: [
        'tar',
        '-xzf',
        resolve(work, 'archives', `${source.name}.tar.gz`),
        '--strip-components=1',
        '-C',
        src(source.name),
      ],
    })
  },
})

type MesonProps = {
  name: string
  options: string[]
  stepEnv?: Record<string, string>
}

const meson = async ({ name, options, stepEnv = env }: MesonProps) => {
  const build = resolve(src(name), '_build')
  await run({
    args: [
      'meson',
      'setup',
      build,
      src(name),
      '--prefix',
      prefix,
      '--libdir=lib',
      '--buildtype=release',
      '--wrap-mode=nofallback',
      '-Dauto_features=disabled',
      '-Ddefault_library=static',
      '-Dprefer_static=true',
      ...options,
    ],
    env: stepEnv,
  })
  await run({ args: ['meson', 'compile', '-C', build, '-j', jobs], env: stepEnv })
  await run({ args: ['meson', 'install', '-C', build], env: stepEnv })
}
type CmakeProps = { name: string; options: string[] }

const cmake = async ({ name, options }: CmakeProps) => {
  const build = resolve(src(name), '_build')
  await run({
    args: [
      'cmake',
      '-S',
      src(name),
      '-B',
      build,
      '-G',
      'Ninja',
      '-DCMAKE_BUILD_TYPE=Release',
      `-DCMAKE_INSTALL_PREFIX=${prefix}`,
      '-DCMAKE_INSTALL_LIBDIR=lib',
      '-DCMAKE_OSX_ARCHITECTURES=arm64',
      '-DCMAKE_OSX_DEPLOYMENT_TARGET=12.0',
      '-DCMAKE_POSITION_INDEPENDENT_CODE=ON',
      '-DBUILD_SHARED_LIBS=OFF',
      '-DCMAKE_IGNORE_PREFIX_PATH=/opt/homebrew;/usr/local',
      '-DCMAKE_FIND_USE_PACKAGE_REGISTRY=OFF',
      '-DCMAKE_FIND_USE_SYSTEM_PACKAGE_REGISTRY=OFF',
      '-DCMAKE_POLICY_VERSION_MINIMUM=3.5',
      ...options,
    ],
    env,
  })
  await run({ args: ['cmake', '--build', build, '--parallel', jobs], env })
  await run({ args: ['cmake', '--install', build], env })
}

/**
 * Stage every MoltenVK dependency from checked archives. Its fetchDependencies script
 * clones full repositories, so we reproduce its staging/build steps without network.
 */
const mvk = src('moltenvk')
await inSequence({
  items: [
    'cereal',
    'SPIRV-Cross',
    'SPIRV-Headers',
    'SPIRV-Tools',
    'Volk',
    'Vulkan-Headers',
    'Vulkan-Tools',
  ],
  each: async (name) => {
    const source = locked.find((entry) => entry.name === name)
    if (!source) throw new Error(`Missing MoltenVK source: ${name}`)
    const revision = (
      await Bun.file(resolve(mvk, 'ExternalRevisions', `${name}_repo_revision`)).text()
    ).trim()
    if (revision !== source.commit) throw new Error(`MoltenVK revision mismatch: ${name}`)
    await cp(src(name), resolve(mvk, 'External', name), { recursive: true })
  },
})
await cp(src('SPIRV-Headers'), resolve(mvk, 'External/SPIRV-Tools/external/spirv-headers'), {
  recursive: true,
})
await run({
  args: [
    'unzip',
    '-o',
    '-q',
    resolve(mvk, 'Templates/spirv-tools/build.zip'),
    '-d',
    resolve(mvk, 'External/SPIRV-Tools'),
  ],
})
await inSequence({
  items: moltenvkBuildCommands({ source: mvk, buildRoot: work }),
  each: (command) => run({ ...command, env }),
})
await mkdir(resolve(prefix, 'lib/pkgconfig'), { recursive: true })
await mkdir(resolve(prefix, 'include'), { recursive: true })
await cp(
  resolve(mvk, 'Package/Release/MoltenVK/dynamic/dylib/macOS/libMoltenVK.dylib'),
  resolve(prefix, 'lib/libMoltenVK.dylib'),
)
/**
 * MoltenVK's include/MoltenVK is a symlink to its API folder. Copied as a link it points
 * into native-build/sources, outside the prefix, and Nx refuses to restore a cached output
 * holding such a link, so the headers are copied as files.
 */
await cp(resolve(mvk, 'MoltenVK/include/MoltenVK'), resolve(prefix, 'include/MoltenVK'), {
  recursive: true,
  dereference: true,
})
await cp(resolve(src('Vulkan-Headers'), 'include/vulkan'), resolve(prefix, 'include/vulkan'), {
  recursive: true,
})
await cp(resolve(src('Vulkan-Headers'), 'include/vk_video'), resolve(prefix, 'include/vk_video'), {
  recursive: true,
})
await write({
  path: resolve(prefix, 'lib/pkgconfig/vulkan.pc'),
  content: `prefix=${prefix}\nlibdir=\${prefix}/lib\nincludedir=\${prefix}/include\nName: Vulkan\nDescription: Source-built MoltenVK\nVersion: 1.4.0\nLibs: -L\${libdir} -lMoltenVK\nCflags: -I\${includedir}\n`,
})
await run({
  args: [
    'install_name_tool',
    '-id',
    '@rpath/libMoltenVK.dylib',
    resolve(prefix, 'lib/libMoltenVK.dylib'),
  ],
})

await cmake({ name: 'zlib', options: ['-DZLIB_BUILD_EXAMPLES=OFF'] })
// zlib's build also installs a dylib; static is intentional throughout this graph.
await Promise.all(
  (await readdir(resolve(prefix, 'lib')))
    .filter((name) => name.startsWith('libz') && name.endsWith('.dylib'))
    .map((name) => rm(resolve(prefix, 'lib', name))),
)
await cmake({
  name: 'freetype',
  options: [
    '-DFT_DISABLE_ZLIB=FALSE',
    `-DZLIB_LIBRARY=${prefix}/lib/libz.a`,
    `-DZLIB_INCLUDE_DIR=${prefix}/include`,
    '-DFT_DISABLE_BZIP2=TRUE',
    '-DFT_DISABLE_PNG=TRUE',
    '-DFT_DISABLE_HARFBUZZ=TRUE',
    '-DFT_DISABLE_BROTLI=TRUE',
  ],
})
await meson({ name: 'fribidi', options: ['-Ddocs=false', '-Dbin=false', '-Dtests=false'] })
await meson({
  name: 'harfbuzz',
  options: ['-Dfreetype=enabled', '-Dtests=disabled', '-Dutilities=disabled'],
})
await meson({ name: 'libass', options: ['-Dcoretext=enabled', '-Dasm=enabled'] })
await meson({ name: 'dav1d', options: ['-Denable_tools=false', '-Denable_tests=false'] })
await cmake({
  name: 'glslang',
  options: [
    '-DBUILD_EXTERNAL=OFF',
    '-DENABLE_OPT=OFF',
    '-DGLSLANG_TESTS=OFF',
    '-DENABLE_GLSLANG_BINARIES=OFF',
  ],
})
await inSequence({
  items: ['fast_float', 'jinja', 'markupsafe', 'Vulkan-Headers'],
  each: (name) => cp(src(name), resolve(src('libplacebo'), '3rdparty', name), { recursive: true }),
})
await meson({
  name: 'libplacebo',
  options: [
    '-Dvulkan=enabled',
    '-Dvk-proc-addr=enabled',
    '-Dglslang=enabled',
    /**
     * libplacebo's meson searches this directory for libSPIRV.a, but not for libglslang.a or
     * libglslang-default-resource-limits.a, so libmpv's link names those itself
     */
    `-Dvulkan-sdk=${prefix}`,
    '-Ddovi=enabled',
    '-Ddemos=false',
  ],
})
await run({
  args: [
    'make',
    '-j',
    jobs,
    'BUILDMODE=static',
    `PREFIX=${prefix}`,
    `MACOSX_DEPLOYMENT_TARGET=12.0`,
    /**
     * LuaJIT maps its machine code with MAP_JIT only when told to. Without it the hardened
     * runtime's allow-jit does not cover those pages, and the kernel kills Raven the first
     * time one of mpv's built-in Lua scripts (stats, auto_profiles) turns hot. That branch
     * ends a void function with `return 0;`, which Xcode's clang makes an error; it is the
     * last statement, so as a warning it compiles to the same code.
     */
    'XCFLAGS=-fPIC -DLUAJIT_ENABLE_OSX_HRT -Wno-error=return-mismatch',
  ],
  cwd: src('luajit'),
  env,
})
await run({
  args: ['make', 'install', 'BUILDMODE=static', `PREFIX=${prefix}`],
  cwd: src('luajit'),
  env,
})
await run({
  args: [
    './configure',
    `--prefix=${prefix}`,
    '--arch=arm64',
    '--target-os=darwin',
    `--cc=${env.CC}`,
    '--enable-pic',
    '--enable-static',
    '--disable-shared',
    '--disable-autodetect',
    '--disable-doc',
    '--disable-debug',
    '--enable-libdav1d',
    '--enable-videotoolbox',
    '--enable-audiotoolbox',
    '--enable-securetransport',
    '--enable-zlib',
    '--enable-iconv',
    // macOS keeps iconv in libiconv, not libSystem, and ffmpeg's link line omits it
    '--extra-libs=-liconv',
    '--pkg-config-flags=--static',
    `--extra-cflags=${env.CFLAGS}`,
    `--extra-ldflags=${env.LDFLAGS}`,
  ],
  cwd: src('ffmpeg'),
  env,
})
await run({ args: ['make', '-j', jobs], cwd: src('ffmpeg'), env })
await run({ args: ['make', 'install'], cwd: src('ffmpeg'), env })

// The first patch is MPVKit's own, so the copy here must match theirs byte for byte.
const patch = resolve(project, 'native/patches', PATCHES[0])
if (
  digest(await Bun.file(patch).bytes()) !==
  digest(
    await Bun.file(resolve(src('mpvkit'), 'Sources/BuildScripts/patch/libmpv', PATCHES[0])).bytes(),
  )
)
  throw new Error('MPVKit patch provenance mismatch')
await inSequence({
  items: PATCHES,
  each: (name) =>
    run({
      args: [
        'patch',
        '-p1',
        '--batch',
        '--forward',
        '-i',
        resolve(project, 'native/patches', name),
      ],
      cwd: src('mpv'),
    }),
})
await meson({
  name: 'mpv',
  stepEnv: withLinkLibraries({ env, libraries: libmpvLinkLibraries }),
  options: [
    /**
     * mpv defaults b_lundef to false, which makes meson link libmpv with
     * `-undefined dynamic_lookup` and ship unresolved symbols; true fails the link instead
     */
    '-Db_lundef=true',
    '-Ddefault_library=shared',
    // prefer_static makes meson look only for a static libiconv, which macOS does not ship
    '-Dprefer_static=false',
    '-Dlibmpv=true',
    '-Dcplayer=false',
    '-Dbuild-date=false',
    '-Dvulkan=enabled',
    '-Dmoltenvk=enabled',
    '-Dgl=disabled',
    '-Dswift-build=enabled',
    '-Dcocoa=enabled',
    '-Dcoreaudio=enabled',
    '-Davfoundation=enabled',
    '-Dvideotoolbox-pl=enabled',
    '-Dlua=luajit',
    '-Diconv=enabled',
    '-Dzlib=enabled',
  ],
})

await mkdir(resolve(resources, 'lib'), { recursive: true })
await cp(resolve(prefix, 'lib/libmpv.2.dylib'), resolve(resources, 'lib/libmpv.2.dylib'))
await cp(resolve(prefix, 'lib/libMoltenVK.dylib'), resolve(resources, 'lib/libMoltenVK.dylib'))
await run({
  args: [
    'install_name_tool',
    '-id',
    '@rpath/libmpv.2.dylib',
    resolve(resources, 'lib/libmpv.2.dylib'),
  ],
})
const libraries = await output({ args: ['otool', '-L', resolve(resources, 'lib/libmpv.2.dylib')] })
const moltenInstall = libraries
  .split('\n')
  .map((line) => line.trim().split(' ')[0])
  .find((name) => name.endsWith('/libMoltenVK.dylib'))
if (!moltenInstall) throw new Error('libmpv must link our MoltenVK')
await run({
  args: [
    'install_name_tool',
    '-change',
    moltenInstall,
    '@rpath/libMoltenVK.dylib',
    resolve(resources, 'lib/libmpv.2.dylib'),
  ],
})
// Each library resolves its sibling without DYLD_LIBRARY_PATH or a host Vulkan loader.
await inSequence({
  items: SHIPPED_LIBRARIES,
  each: async (name) => {
    const path = resolve(resources, 'lib', name)
    const commands = await output({ args: ['otool', '-l', path] })
    const rpaths = [...commands.matchAll(/cmd LC_RPATH\s+cmdsize \d+\s+path (\S+) /g)].map(
      (match) => match[1],
    )
    await inSequence({
      items: rpaths,
      each: (rpath) => run({ args: ['install_name_tool', '-delete_rpath', rpath, path] }),
    })
  },
})
await run({
  args: [
    'install_name_tool',
    '-add_rpath',
    RPATHS.loaderPath,
    resolve(resources, 'lib/libmpv.2.dylib'),
  ],
})
await inSequence({
  items: SHIPPED_LIBRARIES,
  each: (name) =>
    run({ args: ['codesign', '--force', '--sign', '-', resolve(resources, 'lib', name)] }),
})

const sourceBundle = resolve(work, 'source-bundle')
await rm(sourceBundle, { recursive: true, force: true })
await cp(resolve(work, 'archives'), resolve(sourceBundle, 'archives'), { recursive: true })
await write({
  path: resolve(resources, 'provenance/sources.json'),
  content: JSON.stringify(locked, null, 2) + '\n',
})
await inSequence({
  items: locked,
  each: async (source) => {
    const paths = Array.from(
      new Bun.Glob('**/{LICENSE*,COPYING*,COPYRIGHT*,Copyright*,NOTICE*,FTL.TXT}').scanSync({
        cwd: src(source.name),
        onlyFiles: true,
      }),
    )
    if (paths.length === 0) throw new Error(`No license notices found for ${source.name}`)
    await inSequence({
      items: paths.filter((path) => !path.includes('_build/')),
      each: async (path) => {
        const destination = resolve(resources, 'provenance/licenses', source.name, path)
        await mkdir(dirname(destination), { recursive: true })
        await cp(resolve(src(source.name), path), destination)
      },
    })
  },
})
await write({
  path: resolve(resources, 'provenance/build.json'),
  content:
    JSON.stringify(
      {
        platform: NATIVE_TARGETS.darwinArm64,
        revision: await output({ args: ['git', 'rev-parse', 'HEAD'] }),
        sources: digest(JSON.stringify(locked)),
        xcode: await output({ args: ['xcodebuild', '-version'] }),
        sdk,
        clang: await output({ args: [env.CC, '--version'] }),
        patches: await Promise.all(
          PATCHES.map(async (name) => ({
            name,
            sha256: digest(await Bun.file(resolve(project, 'native/patches', name)).bytes()),
          })),
        ),
      },
      null,
      2,
    ) + '\n',
})
await refreshSourceBundle()
await auditNative({ requireAddon: false })
