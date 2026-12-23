// The small note under a phone's whole page: how to look closer.
import type { Language } from '../types/form';

export function pinchNote(language: Language): string {
  return language === 'pcm' ? 'Use two fingers to zoom. Drag to move.' : 'Pinch to zoom. Drag to move.';
}
