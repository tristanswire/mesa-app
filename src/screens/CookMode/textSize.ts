import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_COOK_TEXT_SIZE,
  parseStoredCookTextSize,
  type CookTextSize,
} from '../../lib/cookTextSize';

// Cook Mode's step-text size (the Aa button). The rules (sizes, the M/L/XL
// migration, Dynamic Type, chip fitting) live in lib/cookTextSize and are
// tested there; this file only persists the choice. Separate from iOS Dynamic
// Type, which stays enabled app-wide and scales up from the chosen size.
export {
  COOK_TEXT_SIZE_NAMES,
  cookStepType,
  nextCookTextSize,
  type CookStepType,
  type CookTextSize,
} from '../../lib/cookTextSize';

// Same key as the old M/L/XL setting, so an existing choice carries over.
const STORAGE_KEY = 'mesa.cookmode.textSize';

// Persisted locally so a user who needs a larger size gets it every session.
// An old "M" / "L" / "XL" is read as 24 / 28 / 32 and rewritten in the new
// form. Defaults to 24 on any read failure or first run.
export async function loadCookTextSize(): Promise<CookTextSize> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    const { size, migrated } = parseStoredCookTextSize(stored);
    if (migrated) void saveCookTextSize(size);
    return size;
  } catch (e) {
    console.error('[cookmode] failed to load text size', e);
    return DEFAULT_COOK_TEXT_SIZE;
  }
}

export async function saveCookTextSize(size: CookTextSize): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, String(size));
  } catch (e) {
    console.error('[cookmode] failed to save text size', e);
  }
}
