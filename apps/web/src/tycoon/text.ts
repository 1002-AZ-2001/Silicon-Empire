import { useI18n } from '../i18n';
import { de } from './text-de';
import { en } from './text-en';
import { es } from './text-es';
import { fr } from './text-fr';
import { ja } from './text-ja';
import { zh } from './text-zh';
import type { Locale } from '../i18n';
import type { TycoonText } from './text-fr';

const TEXTS: Record<Locale, TycoonText> = { fr, en, de, es, ja, zh };

/** Tycoon texts in the language chosen in the menu, with the game's money and number formats. */
export function useTycoonText() {
  const translator = useI18n();
  return { ...translator, x: TEXTS[translator.locale] };
}
