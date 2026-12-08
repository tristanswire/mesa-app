// App-wide constants. Keep narrow: contact info, public URLs, brand strings —
// values that may be referenced from multiple screens and need a single source
// of truth. Thresholds and per-screen behavior config belong elsewhere; the one
// exception is a launch switch that spans several screens (AFFILIATES_ENABLED).

export const SUPPORT_EMAIL = 'support@cookwithmesa.com';

// Required in-app for App Store review. Hosted by the marketing site (MESA-013).
export const PRIVACY_POLICY_URL = 'https://mesa-marketing-one.vercel.app/privacy';

/**
 * Master switch for affiliate UI. Off for launch, until Amazon approves the
 * mobile app. When false, no affiliate card, "via Amazon" link or disclosure
 * renders anywhere (Recipe Detail, Prep Mode, Post-Cook, and the shared
 * AffiliateCard / AffiliateDisclosure components themselves). Tool extraction,
 * the stored tools, prices and click table are untouched, so flipping this to
 * true restores today's behavior.
 */
export const AFFILIATES_ENABLED: boolean = false;

// Shown beside every affiliate link (Recipe Detail, Prep Mode, Post-Cook).
// Amazon Associates requires the second sentence verbatim.
export const AFFILIATE_DISCLOSURE =
  'Mesa earns a commission on qualifying purchases. As an Amazon Associate, Mesa earns from qualifying purchases.';
