import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const asarPath = (dir: string = '') => {
  return dir.replace('app.asar', 'app.asar.unpacked');
};

// Replacing app.asar is not beautiful but unfortunately necessary
export const asarRecipesPath = (...segments: string[]) => {
  return join(asarPath(join(__dirname, '..', 'recipes')), ...[segments].flat());
};

const bundledIconCache = new Map<string, string | null>();

// Recipes point their icons at a CDN; swap in the copy bundled with the app so icons work offline.
export const bundledRecipeIcon = (recipeId: string, icon: string): string => {
  if (!/^https?:\/\//i.test(icon)) {
    return icon;
  }
  if (!bundledIconCache.has(recipeId)) {
    const iconPath = asarRecipesPath('icons', `${recipeId}.svg`);
    bundledIconCache.set(
      recipeId,
      existsSync(iconPath) ? pathToFileURL(iconPath).href : null,
    );
  }
  return bundledIconCache.get(recipeId) ?? icon;
};
