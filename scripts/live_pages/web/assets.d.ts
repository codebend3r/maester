// What Bun's bundler hands the page for a picture: its address, which is the picture itself.
declare module '*.svg' {
  const address: string
  export default address
}
