
export interface Character {
  id: string;
  name: string;
  gender: 'MALE' | 'FEMALE';
  voice: string; // 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'
  position: { x: number; y: number }; // Percentage 0-100
  color: string;
}

export interface DialogueLine {
  id: string;
  characterId: string;
  originalText: string;
  translatedText?: string; // Optional second language
  audioUrl?: string;
  duration?: number; // In seconds
}

export interface SceneData {
  description: string;
  imageUrl?: string;
  characters: Character[];
  lines: DialogueLine[];
  translationLanguage?: string;
}

export enum AppState {
  INPUT = 'INPUT',
  REVIEW = 'REVIEW',
  GENERATING = 'GENERATING',
  READY = 'READY',
}

export const AVAILABLE_VOICES = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
export const MALE_VOICES = ['Puck', 'Charon', 'Fenrir'];
export const FEMALE_VOICES = ['Kore', 'Zephyr'];

export const CHARACTER_COLORS = ['#fecaca', '#bbf7d0', '#bfdbfe', '#fde68a', '#e9d5ff'];
