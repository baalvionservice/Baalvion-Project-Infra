// Illustrative stock photographs. See src/assets/CREDITS.md: never present these people as ours.
import type { StaticImageData } from 'next/image';
import archive from '@/assets/photos/archive.webp';
import cityPhotographer from '@/assets/photos/city-photographer.webp';
import creatorCamera from '@/assets/photos/creator-camera.webp';
import planning from '@/assets/photos/planning.webp';
import videographer from '@/assets/photos/videographer.webp';
import cameraRig from '@/assets/photos/camera-rig.webp';
import filming from '@/assets/photos/filming.webp';
import microphone from '@/assets/photos/microphone.webp';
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
  archive: { src: archive, alt: 'Film slides and handwritten notes laid out on a table' },
  cityPhotographer: { src: cityPhotographer, alt: 'A photographer shooting a city from a rooftop' },
  creatorCamera: { src: creatorCamera, alt: 'A woman raising a camera to take a picture' },
  planning: { src: planning, alt: 'Two people going through written plans beside their laptops' },
  videographer: { src: videographer, alt: 'A videographer lining up a professional camera' },
  cameraRig: { src: cameraRig, alt: 'A camera on a tripod in a bright studio' },
  filming: { src: filming, alt: 'A man filming with a handheld camera' },
  microphone: { src: microphone, alt: 'A studio microphone beside recording equipment' },
} satisfies Record<string, Picture>;
