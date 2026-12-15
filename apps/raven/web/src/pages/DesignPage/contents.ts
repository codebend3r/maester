export const SECTION_IDS = {
  logo: 'logo',
  colour: 'colour',
  tokens: 'tokens',
  text: 'text',
  forms: 'forms',
  content: 'content',
  components: 'components',
} as const

// The design page's sections in order: the contents bar and each section's number read this.
export const SECTIONS = [
  { id: SECTION_IDS.logo, title: 'Logo' },
  { id: SECTION_IDS.colour, title: 'Colour' },
  { id: SECTION_IDS.tokens, title: 'Tokens' },
  { id: SECTION_IDS.text, title: 'Text' },
  { id: SECTION_IDS.forms, title: 'Forms' },
  { id: SECTION_IDS.content, title: 'Content' },
  { id: SECTION_IDS.components, title: 'Components' },
] as const satisfies ReadonlyArray<{ id: string; title: string }>

export type SectionId = (typeof SECTIONS)[number]['id']

// The sections' ids in order, which each section's number counts by.
export const SECTION_ORDER: readonly SectionId[] = SECTIONS.map((section) => section.id)

// A section's title, as the contents bar and its heading both show it.
export const sectionTitle = (id: SectionId): string =>
  SECTIONS.find((section) => section.id === id)?.title ?? id
