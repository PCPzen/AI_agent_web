export type VideoStyle = 'motion' | 'anime';
export type AspectRatio = '16:9' | '9:16';

export type SceneLayout =
  | 'title'
  | 'bullets'
  | 'stats'
  | 'anime-cinematic'
  | 'outro';

export type AnimeAtmosphere =
  | 'neon-rain'
  | 'sakura-sunset'
  | 'shonen-energy'
  | 'cosmic-nebula';

export interface VideoStatItem {
  label: string;
  value: number; // 0..100
  displayValue: string;
}

export interface VideoScene {
  id: string;
  layout: SceneLayout;
  durationSec: number;
  badge?: string;
  headline: string;
  subtext: string;
  bullets?: string[];
  stats?: VideoStatItem[];
  subtitle?: string;
  cameraMove?: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
  atmosphere?: AnimeAtmosphere;
  accentColor: string;
  klingPrompt?: string;
  customImageUrl?: string;
}

export interface VideoStoryboard {
  title: string;
  style: VideoStyle;
  scenes: VideoScene[];
}
