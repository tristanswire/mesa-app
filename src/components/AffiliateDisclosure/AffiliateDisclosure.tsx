import React from 'react';
import { AFFILIATE_DISCLOSURE } from '../../lib/constants';
import { Text } from '../Text';

export interface AffiliateDisclosureProps {
  /**
   * `light` is Cream/Oat surfaces: Olive Dark. `dark` is Pine (Post-Cook after a
   * dark cook), where Olive Dark would be 1.45:1 and the required disclosure
   * would effectively vanish, so it uses Sage (5.58:1) instead.
   */
  theme?: 'light' | 'dark';
}

/** The affiliate disclosure line: caption, centered, one wording everywhere. */
export function AffiliateDisclosure({ theme = 'light' }: AffiliateDisclosureProps) {
  return (
    <Text role="caption" color={theme === 'dark' ? 'sage' : 'oliveDark'} align="center">
      {AFFILIATE_DISCLOSURE}
    </Text>
  );
}
