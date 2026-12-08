import React from 'react';
import { AFFILIATE_DISCLOSURE } from '../../lib/constants';
import { Text } from '../Text';

export interface AffiliateDisclosureProps {
  /**
   * `light` is Cream/Oat surfaces: mute. `dark` is Ink (Post-Cook after a
   * dark cook), where mute would be 2.3:1 and the required disclosure
   * would effectively vanish, so it uses muteOnDark (10.05:1) instead.
   */
  theme?: 'light' | 'dark';
}

/** The affiliate disclosure line: caption, centered, one wording everywhere. */
export function AffiliateDisclosure({ theme = 'light' }: AffiliateDisclosureProps) {
  return (
    <Text role="caption" color={theme === 'dark' ? 'muteOnDark' : 'mute'} align="center">
      {AFFILIATE_DISCLOSURE}
    </Text>
  );
}
