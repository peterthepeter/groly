export type Ingredient = { id: string; amount: string | null; unit: string | null; name: string; sortOrder: number };
export type Step = { id: string; stepNumber: number; text: string };
export type Recipe = {
	id: string;
	title: string;
	description: string | null;
	imageUrl: string | null;
	sourceUrl: string | null;
	servings: number;
	prepTime: number | null;
	cookTime: number | null;
	ingredients: Ingredient[];
	steps: Step[];
	isFavorite?: boolean;
	categoryId?: string | null;
	categoryName?: string | null;
	rating?: number | null;
	cookCount?: number;
	lastCookedAt?: number | null;
	tags?: string[];
};

export function scaleAmount(raw: string | null, currentServings: number, originalServings: number): string | null {
	if (!raw) return null;
	if (currentServings === originalServings || originalServings <= 0) return raw;
	// NFKC decomposes e.g. ½ into 1⁄2. Separate a whole number first.
	const value = raw.trim().replace(/(\d)([½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘])/g, '$1 $2').normalize('NFKC');
	const fraction = /^(?:(\d+)\s+)?(\d+)[/⁄](\d+)$/.exec(value);
	const num = fraction
		? Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3])
		: Number(value.replace(',', '.'));
	if (!Number.isFinite(num)) return raw;
	const scaled = (num * currentServings) / originalServings;
	return parseFloat(scaled.toFixed(2)).toString().replace('.', ',');
}
