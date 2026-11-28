/** The signup-alert function's environment: its secrets in production, a test env file locally. */
export const ALERT_ENV = {
  secret: 'SIGNUP_ALERT_SECRET',
  recipient: 'SIGNUP_ALERT_TO',
  smtpHost: 'SMTP_HOST',
  smtpUser: 'SMTP_USER',
  smtpPass: 'SMTP_PASS',
  smtpPort: 'SMTP_PORT',
  webUrl: 'RAVEN_WEB_URL',
  adminEmail: 'RAVEN_ADMIN_EMAIL',
} as const
