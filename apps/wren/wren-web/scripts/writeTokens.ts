import { TOKENS_FILE, tokensScss } from '@/styles/tokensScss'

// Writes Wren on the web's generated tokens, `src/styles/_tokens.scss`, from `@raven/wren`.
await Bun.write(TOKENS_FILE, tokensScss())
