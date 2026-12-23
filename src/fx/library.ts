// All baked effects by id, bundled with the game.
const files = import.meta.glob('../../fx/baked/*.json', { import: 'default', eager: true }) as Record<string, any>;
export const BAKED: any[] = Object.values(files);
