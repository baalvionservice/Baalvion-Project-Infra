// Illustrative stock photographs. See src/assets/CREDITS.md: never present these people as ours.
import type { StaticImageData } from 'next/image';
import creatorDesk from '@/assets/photos/creator-desk.webp';
import creatorMic from '@/assets/photos/creator-mic.webp';
import crew from '@/assets/photos/crew.webp';
import workshop from '@/assets/photos/workshop.webp';

export interface Picture {
  src: StaticImageData;
  alt: string;
}

export const PHOTOS = {
  creatorDesk: { src: creatorDesk, alt: 'A woman speaking into a microphone at her desk' },
  creatorMic: { src: creatorMic, alt: 'A woman wearing headphones, recording into a studio microphone' },
  crew: { src: crew, alt: 'Two people checking a shot on a cinema camera' },
  workshop: { src: workshop, alt: 'Hands arranging notes on a table during a planning session' },
} satisfies Record<string, Picture>;
