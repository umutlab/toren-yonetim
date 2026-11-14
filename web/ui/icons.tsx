import {
  FilmStrip, MusicNotes, Image, TextT, Timer, Clock, Flag, Square, VideoCamera,
  HandPalm, Hourglass, Star, type Icon,
} from '@phosphor-icons/react';
import type { ItemType } from '../../shared/types';

export const ITEM_ICON: Record<ItemType, Icon> = {
  video: FilmStrip, audio: MusicNotes, image: Image, text: TextT, countdown: Timer, clock: Clock,
  logo: Star, black: Square, camera: VideoCamera, silence: HandPalm, anthem: Flag, wait: Hourglass,
};

export function ItemIcon({ type, size = 20, className }: { type: ItemType; size?: number; className?: string }) {
  const I = ITEM_ICON[type];
  return <I size={size} weight="duotone" className={className} aria-hidden="true" />;
}
