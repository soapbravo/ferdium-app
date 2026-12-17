import { pathToFileURL } from 'node:url';
import type * as AsarHelpersModule from '../../src/helpers/asar-helpers';

jest.mock('node:fs', () => ({
  ...jest.requireActual('node:fs'),
  existsSync: jest.fn(),
}));

const fs = jest.requireMock('node:fs') as typeof import('node:fs');
const { asarRecipesPath, bundledRecipeIcon } = jest.requireActual(
  '../../src/helpers/asar-helpers',
) as typeof AsarHelpersModule;

const mockedExistsSync = jest.mocked(fs.existsSync);

describe('bundledRecipeIcon', () => {
  beforeEach(() => {
    mockedExistsSync.mockReset();
  });

  it('keeps local icon paths untouched', () => {
    const localIcon = '/recipes/dev-recipe/icon.svg';

    expect(bundledRecipeIcon('dev-recipe', localIcon)).toBe(localIcon);
    expect(bundledRecipeIcon('dev-recipe', '')).toBe('');
    expect(mockedExistsSync).not.toHaveBeenCalled();
  });

  it('replaces a CDN icon with the bundled copy', () => {
    mockedExistsSync.mockReturnValue(true);

    expect(
      bundledRecipeIcon(
        'whatsapp',
        'https://cdn.jsdelivr.net/gh/ferdium/ferdium-recipes@main/recipes/whatsapp/icon.svg',
      ),
    ).toBe(pathToFileURL(asarRecipesPath('icons', 'whatsapp.svg')).href);
  });

  it('keeps the remote icon when nothing is bundled', () => {
    mockedExistsSync.mockReturnValue(false);
    const remoteIcon = 'https://it-tools.tech/favicon-32x32.png';

    expect(bundledRecipeIcon('it-tools', remoteIcon)).toBe(remoteIcon);
  });
});
