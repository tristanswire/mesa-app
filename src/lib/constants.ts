// App-wide constants. Keep narrow: contact info, public URLs, brand strings —
// values that may be referenced from multiple screens and need a single source
// of truth. Behavior config (feature flags, thresholds) belongs elsewhere.

export const SUPPORT_EMAIL = 'support@cookwithmesa.com';

// Required in-app for App Store review. Hosted by the marketing site (MESA-013).
export const PRIVACY_POLICY_URL = 'https://mesa-marketing-one.vercel.app/privacy';

// Shown beside every affiliate link (Recipe Detail, Prep Mode, Post-Cook).
// Amazon Associates requires the second sentence verbatim.
export const AFFILIATE_DISCLOSURE =
  'Mesa earns a commission on qualifying purchases. As an Amazon Associate, Mesa earns from qualifying purchases.';
