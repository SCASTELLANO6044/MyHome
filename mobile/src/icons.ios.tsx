import React from 'react';
import { SymbolView } from 'expo-symbols';
const symbols: Record<string, string> = {
  home: 'house', remote: 'appletvremote.gen1', tv: 'tv', settings: 'gearshape', plus: 'plus',
  up: 'chevron.up', down: 'chevron.down', left: 'chevron.left', right: 'chevron.right',
  back: 'arrow.uturn.backward', power: 'power', keyboard: 'keyboard', mic: 'mic',
  play: 'play.fill', pause: 'pause.fill', play_pause: 'playpause.fill', stop: 'stop.fill',
  rewind: 'backward.fill', fast_forward: 'forward.fill', previous: 'backward.end.fill', next: 'forward.end.fill',
  volume_up: 'speaker.plus', volume_down: 'speaker.minus', mute: 'speaker.slash',
  input: 'rectangle.on.rectangle', menu: 'line.3.horizontal', search: 'magnifyingglass',
  check: 'checkmark', wifi: 'wifi', info: 'info.circle', close: 'xmark',
  more: 'ellipsis', grid: 'square.grid.2x2', edit: 'pencil', trash: 'trash',
  guide: 'list.bullet.rectangle', captions: 'captions.bubble', channel_up: 'chevron.up', channel_down: 'chevron.down',
  enter: 'return', delete: 'delete.left', lock: 'lock.shield', link: 'link',
};
export function Icon({name, size, color}: {name: string; size: number; color: string}) { return <SymbolView accessible={false} accessibilityElementsHidden name={(symbols[name] || 'circle') as any} tintColor={color} style={{width: size, height: size}} resizeMode="scaleAspectFit" />; }
