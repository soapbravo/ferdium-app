import { bundledRecipeIcon } from '../helpers/asar-helpers';

export interface IRecipePreview {
  id: string;
  name: string;
  icon: string;
  featured: boolean;
  aliases: string[];
  isDevRecipe?: boolean;
  icons?: {
    svg: string;
  };
}

export default class RecipePreview {
  id: string = '';

  name: string = '';

  icon: string = '';

  featured: boolean = false;

  aliases: string[] = [];

  isDevRecipe?: boolean;

  icons?: {
    svg: string;
  };

  constructor(data: IRecipePreview) {
    if (!data) {
      throw new Error('RecipePreview config not valid');
    }

    if (!data.id) {
      throw new Error(`RecipePreview '${data.name}' requires Id`);
    }

    Object.assign(this, data);

    if (this.icons?.svg) {
      this.icons = {
        ...this.icons,
        svg: bundledRecipeIcon(this.id, this.icons.svg),
      };
    }
  }
}
