import { auditNative } from '@/build/auditNative'
import { refreshSourceBundle } from '@/build/sourceBundle'

/**
 * Names the commit the native pieces are for in the source bundle and its receipt. libmpv and the
 * addon may come from Nx's cache, built at an earlier commit on the same inputs, so this always runs.
 */
await refreshSourceBundle()
await auditNative()
