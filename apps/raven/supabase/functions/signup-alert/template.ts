/** Raven's colours, from `libs/raven/ui/src/styles/globals.scss`; an email client reads no stylesheet, so they are written out. */
const MAIL_COLOURS = {
  night: '#15201e',
  canopy: '#1c2b28',
  moss: '#2c3e3a',
  bark: '#e6e1d6',
  lichen: '#9db0a8',
  leaf: '#a8262f',
  onLeaf: '#ffffff',
} as const

/** The faces, closest to Raven's Young Serif and Instrument Sans that every mail client has. */
const MAIL_FONTS = {
  display: "Georgia, 'Times New Roman', serif",
  body: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
} as const

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
} as const

const isEscaped = (character: string): character is keyof typeof HTML_ESCAPES =>
  character in HTML_ESCAPES

/** Text made safe to sit in HTML: an address someone typed must never become markup. */
export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (character) =>
    isEscaped(character) ? HTML_ESCAPES[character] : character,
  )

/** One email's words: its heading, its paragraphs and the one button it leads to. */
export type MailWords = {
  heading: string
  paragraphs: readonly string[]
  /** A guide after the paragraphs, each a name and a line; most emails have none. */
  features: readonly MailFeature[]
  /** A last line after the guide, before the button. */
  closing?: string
  action: { label: string; url: string }
}

/** One entry of an email's guide: a feature's name and how it works. */
type MailFeature = { title: string; text: string }

/** An email's words and the Raven mark's address: a PNG on the web app's origin, since mail clients block SVG and data URLs. */
export type MailPage = MailWords & { logo: string }

/** Where the Raven mark is served on the web app. */
export const MAIL_LOGO_PATH = '/brand/raven-mark-on-dark.png'

/** The footer's link to the home of every Maester app. */
const MAESTER_URL = 'https://maester.tv'

/**
 * An email as Raven's pages look: the mark and wordmark, a card on the night ground, the heading in
 * a serif, the paragraphs, and one button in Raven's red, with the link spelled out under it for a
 * client that draws no buttons. Tables, inline styles and `bgcolor` only, since mail clients read
 * nothing else; Outlook on Windows gets the button as VML and a fixed 520 pixel column. The first
 * paragraph is the inbox's preview line. Every word is escaped.
 */
export const mailHtml = ({
  heading,
  paragraphs,
  features,
  closing,
  action,
  logo,
}: MailPage): string => {
  const url = escapeHtml(action.url)
  const label = escapeHtml(action.label)
  const body = paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;color:${MAIL_COLOURS.bark};font-family:${MAIL_FONTS.body};font-size:16px;line-height:1.6;">${escapeHtml(paragraph)}</p>`,
    )
    .join('\n')
  const guide = features
    .map(
      ({ title, text }) =>
        `<tr><td style="padding:0 0 14px 14px;border-left:3px solid ${MAIL_COLOURS.leaf};"><p style="margin:0 0 2px;color:${MAIL_COLOURS.bark};font-family:${MAIL_FONTS.display};font-size:18px;line-height:1.4;">${escapeHtml(title)}</p><p style="margin:0;color:${MAIL_COLOURS.lichen};font-family:${MAIL_FONTS.body};font-size:15px;line-height:1.55;">${escapeHtml(text)}</p></td></tr>`,
    )
    .join('\n')
  const guideTable = guide
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 10px;">\n${guide}\n</table>`
    : ''
  const closingLine = closing
    ? `<p style="margin:0 0 16px;color:${MAIL_COLOURS.bark};font-family:${MAIL_FONTS.body};font-size:16px;line-height:1.6;">${escapeHtml(closing)}</p>`
    : ''
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(heading)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
  :root { color-scheme: dark; supported-color-schemes: dark; }
  body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
  @media (max-width: 600px) {
    .card { padding: 24px !important; }
    .heading { font-size: 22px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:${MAIL_COLOURS.night};" bgcolor="${MAIL_COLOURS.night}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${MAIL_COLOURS.night};opacity:0;">${escapeHtml(paragraphs[0] ?? heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${MAIL_COLOURS.night}" style="background-color:${MAIL_COLOURS.night};">
<tr><td align="center" style="padding:40px 16px;">
<!--[if mso]><table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
<tr><td style="padding:0 0 20px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:0 12px 0 0;vertical-align:middle;"><img src="${escapeHtml(logo)}" width="40" height="44" alt="" style="display:block;width:40px;height:44px;border:0;outline:none;text-decoration:none;"></td>
<td style="vertical-align:middle;color:${MAIL_COLOURS.bark};font-family:${MAIL_FONTS.display};font-size:26px;line-height:1;letter-spacing:0.5px;">Raven</td>
</tr></table>
</td></tr>
<tr><td class="card" bgcolor="${MAIL_COLOURS.canopy}" style="padding:36px;background-color:${MAIL_COLOURS.canopy};border:1px solid ${MAIL_COLOURS.moss};border-radius:12px;">
<h1 class="heading" style="margin:0 0 16px;color:${MAIL_COLOURS.bark};font-family:${MAIL_FONTS.display};font-size:26px;font-weight:normal;line-height:1.3;">${escapeHtml(heading)}</h1>
${body}
${guideTable}
${closingLine}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr><td align="center" bgcolor="${MAIL_COLOURS.leaf}" style="border-radius:8px;background-color:${MAIL_COLOURS.leaf};">
<!--[if mso]><v:roundrect href="${url}" style="height:48px;v-text-anchor:middle;width:220px;" arcsize="17%" stroke="f" fillcolor="${MAIL_COLOURS.leaf}"><w:anchorlock/><center style="color:${MAIL_COLOURS.onLeaf};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${label}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${url}" style="display:inline-block;padding:14px 28px;color:${MAIL_COLOURS.onLeaf};font-family:${MAIL_FONTS.body};font-size:16px;font-weight:600;line-height:20px;text-decoration:none;border-radius:8px;">${label}</a><!--<![endif]-->
</td></tr></table>
<p style="margin:0 0 8px;color:${MAIL_COLOURS.lichen};font-family:${MAIL_FONTS.body};font-size:13px;line-height:1.5;">If the button does not work, open this link:</p>
<p style="margin:0;color:${MAIL_COLOURS.lichen};font-family:${MAIL_FONTS.body};font-size:13px;line-height:1.5;word-break:break-all;"><a href="${url}" style="color:${MAIL_COLOURS.lichen};text-decoration:underline;">${url}</a></p>
</td></tr>
<tr><td style="padding:20px 4px 0;color:${MAIL_COLOURS.lichen};font-family:${MAIL_FONTS.body};font-size:12px;line-height:1.5;">Sent by Raven, <a href="${MAESTER_URL}" style="color:${MAIL_COLOURS.lichen};text-decoration:underline;">maester.tv</a></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`
}
