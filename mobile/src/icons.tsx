import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
const fallbacks: Record<string, keyof typeof Ionicons.glyphMap> = {
  home: 'home-outline', remote: 'game-controller-outline', tv: 'tv-outline', settings: 'settings-outline', plus: 'add',
  up: 'chevron-up', down: 'chevron-down', left: 'chevron-back', right: 'chevron-forward', back: 'arrow-undo-outline',
  power: 'power', keyboard: 'keypad-outline', mic: 'mic-outline', play: 'play', pause: 'pause', play_pause: 'play-skip-forward',
  stop: 'stop', rewind: 'play-back', fast_forward: 'play-forward', previous: 'play-skip-back', next: 'play-skip-forward',
  volume_up: 'volume-high-outline', volume_down: 'volume-low-outline', mute: 'volume-mute-outline',
  input: 'copy-outline', menu: 'menu', search: 'search', check: 'checkmark', wifi: 'wifi-outline', info: 'information-circle-outline',
  close: 'close', more: 'ellipsis-horizontal', grid: 'grid-outline', edit: 'pencil', trash: 'trash-outline',
  guide: 'list-outline', captions: 'chatbox-ellipses-outline', channel_up: 'chevron-up', channel_down: 'chevron-down',
  enter: 'return-down-back', delete: 'backspace-outline', lock: 'shield-checkmark-outline', link: 'link-outline',
};
export function Icon({name, size, color}: {name: string; size: number; color: string}) { return <Ionicons aria-hidden={true} accessible={false} name={fallbacks[name] || 'ellipse-outline'} size={size} color={color} />; }
