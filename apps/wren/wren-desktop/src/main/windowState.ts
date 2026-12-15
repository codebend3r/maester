// The file in Wren's data folder that holds where the window was last.
export const WINDOW_FILE = 'window.json'

// The window's size the first time Wren opens: room for the sidebar, a page and the player bar.
export const FIRST_SIZE = { width: 1280, height: 820 } as const

// The smallest window, as wide as the narrowest page the web app lays out (320px).
export const MIN_SIZE = { width: 320, height: 480 } as const
