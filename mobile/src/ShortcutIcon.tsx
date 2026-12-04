import React from 'react';
import { Image, ImageSourcePropType } from 'react-native';
import { Icon } from './ui';

// Original installed-app artwork is bundled so it works without internet access.
const artwork: Record<string, ImageSourcePropType> = {
  'org.smarttube.stable': require('../assets/shortcuts/smarttube.png'),
  'com.teamsmart.videomanager.tv': require('../assets/shortcuts/smarttube.png'),
  'com.netflix.ninja': require('../assets/shortcuts/netflix.png'),
  'com.nordvpn.android': require('../assets/shortcuts/nordvpn.png'),
  'com.tdtchannels.player': require('../assets/shortcuts/tdtchannels.png'),
  'com.rblive.tv': require('../assets/shortcuts/rbtv.png'),
  'com.sportzx.live': require('../assets/shortcuts/sportzx.webp'),
};

export function ShortcutIcon({ target }: { target: string }) {
  const source = artwork[target];
  return source
    ? <Image source={source} accessible={false} accessibilityElementsHidden importantForAccessibility="no" resizeMode="contain" fadeDuration={0} style={{ width: 36, height: 36, borderRadius: 8 }} />
    : <Icon name="grid" size={36} />;
}
