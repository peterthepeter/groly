import { describe, expect, it } from 'vitest';
import { parseRecipeText, sectionLines } from './recipeText';
import { parseIngredientLine } from './recipeIngredientParser';
import { scaleAmount } from './recipeUtils';

describe('plain text recipes', () => {
	it('separates social captions, advertising and wrapped steps', () => {
		const recipe = parseRecipeText(`gourmet_leicht Anzeige ⬇️ Rezept Kartoffeleintopf mit roten Linsen
376 kcal | 35 Kohlenhydrate | 27 Protein | 12 Fett
bei 1 von 5
Früher hat Mutti die Eintöpfe gekocht.
~5 Portionen
🍲 400g Tatar (o. Hack light / Veggie)
🍲 1 rote Zwiebel
🍲 30g Protein Koch-Sahne mit ~ 350ml Milch gemischt
(mehr Protein) || alternativ Sahne 15%
🍲 Salz, Pfeffer, Paprikapulver
*mit Code „TJ“ sparst du immer maximal bei
@beispiel 20% Rabatt
➡️ Das Hackfleisch anschwitzen,
Zwiebel dazugeben.
➡️ Linsen waschen.
➡️ Abschmecken. #rezept
#lecker`);
		expect(recipe.title).toBe('Kartoffeleintopf mit roten Linsen');
		expect(recipe.servings).toBe(5);
		expect(recipe.nutrition).toContain('376 kcal');
		expect(recipe.ingredients).toEqual(['400g Tatar (o. Hack light / Veggie)', '1 rote Zwiebel',
			'30g Protein Koch-Sahne', '350ml Milch', 'Salz', 'Pfeffer', 'Paprikapulver']);
		expect(recipe.steps).toEqual(['Das Hackfleisch anschwitzen, Zwiebel dazugeben.', 'Linsen waschen.', 'Abschmecken.']);
	});

	it('reads English headings, times and numbered instructions', () => {
		expect(parseRecipeText('Soup\nServes 3\nPrep time: 10 min\nCook time: 1 h 15 min\nIngredients:\n• 1.5 cups water\nSalt\nInstructions:\n1. Mix.\n2) Cook.\nCalories: 10'))
			.toEqual({ title: 'Soup', servings: 3, prepTime: 10, cookTime: 75, ingredients: ['1.5 cups water', 'Salt'], steps: ['Mix.', 'Cook.'], nutrition: 'Calories: 10', notes: [] });
	});

	it('recognizes free-form German recipes and pasted sections', () => {
		expect(parseRecipeText('Suppe\nVorbereitungszeit: 5 Min.\nKochzeit: 20 Minuten\nZutaten für 2 Personen\n1l Wasser\nSalz\nGemüse schneiden.\nWasser erhitzen.'))
			.toMatchObject({ title: 'Suppe', servings: 2, prepTime: 5, cookTime: 20, ingredients: ['1l Wasser', 'Salz'], steps: ['Gemüse schneiden.', 'Wasser erhitzen.'] });
		expect(sectionLines('Zubereitung:\r\n1. Waschen\r\n2. Schneiden', true)).toEqual(['Waschen', 'Schneiden']);
		expect(sectionLines('Ingredients\n- 2 eggs\n• 50g flour', false)).toEqual(['2 eggs', '50g flour']);
		expect(parseRecipeText('#promo\n@shop').ingredients).toEqual([]);
	});

	it('keeps quick bar fractions usable when servings change', () => {
		expect(parseIngredientLine('1 ½ TL Salz')).toEqual({ amount: '1 ½', unit: 'TL', name: 'Salz' });
		expect(parseIngredientLine('¼ tsp pepper')).toEqual({ amount: '¼', unit: 'tsp', name: 'pepper' });
		expect(scaleAmount('1 ½', 4, 2)).toBe('3');
		expect(scaleAmount('½', 4, 2)).toBe('1');
		expect(scaleAmount('¼', 4, 2)).toBe('0,5');
		expect(scaleAmount('1/2', 4, 2)).toBe('1');
		expect(scaleAmount('1,5', 4, 2)).toBe('3');
		expect(scaleAmount('1/0', 4, 2)).toBe('1/0');
	});
});

it('skips phone chrome before a wrapped recipe title and joins pasted continuations', () => {
	const recipe = parseRecipeText(`12:06
三の
30
Gespeichert
Gefällt kim_wmth und weiteren Personen
gourmet_leicht Anzeige
Rezept Kartoffeleintopf mit
roten Linsen
376 kcal | 35 Kohlenhydrate | 27 Protein | 12 Fett
bei 1 von 5
Früher hat Mutti die Eintöpfe gekocht, jetzt ich!
~5 Portionen
400g Tatar (o. Hack light / Veggie)
1 rote Zwiebel
➡️ Hackfleisch anschwitzen,
Zwiebel dazugeben.`);
	expect(recipe.title).toBe('Kartoffeleintopf mit roten Linsen');
	expect(recipe.ingredients).toEqual(['400g Tatar (o. Hack light / Veggie)', '1 rote Zwiebel']);
	expect(recipe.steps).toEqual(['Hackfleisch anschwitzen, Zwiebel dazugeben.']);
	expect(sectionLines('1. Hackfleisch anschwitzen,\nZwiebel dazugeben.\n2. Abschmecken.', true))
		.toEqual(['Hackfleisch anschwitzen, Zwiebel dazugeben.', 'Abschmecken.']);
	expect(sectionLines('30g Kochsahne mit\n350ml Milch\n(alternativ Sahne)', false))
		.toEqual(['30g Kochsahne', '350ml Milch (alternativ Sahne)']);
});

it('keeps calorie comparisons in instructions and produces separate shopping items', () => {
	const recipe = parseRecipeText(`Eintopf
376 kcal | 35 Kohlenhydrate | 27 Protein | 12 Fett
🍲 30g Protein Koch-Sahne mit ~ 350ml Milch gemischt
(mehr Protein) || alternativ Sahne 15%
🍲 Salz, Pfeffer, Paprikapulver, 1 El Italian Allrounder* o.ä.
➡️ Abschmecken.
Protein Sahne anmischen mit der Milch & dazu, alternativ
normale Sahne (weniger Protein, mehr Kalorien)
hinzufügen.`);
	expect(recipe.nutrition).toBe('376 kcal | 35 Kohlenhydrate | 27 Protein | 12 Fett');
	expect(recipe.steps).toEqual(['Abschmecken. Protein Sahne anmischen mit der Milch & dazu, alternativ normale Sahne (weniger Protein, mehr Kalorien) hinzufügen.']);
	expect(recipe.notes[0]).toContain('alternativ Sahne 15%');
	expect(recipe.ingredients.map(parseIngredientLine)).toEqual([
		{ amount: '30', unit: 'g', name: 'Protein Koch-Sahne' },
		{ amount: '350', unit: 'ml', name: 'Milch' },
		{ amount: '', unit: '', name: 'Salz' },
		{ amount: '', unit: '', name: 'Pfeffer' },
		{ amount: '', unit: '', name: 'Paprikapulver' },
		{ amount: '1', unit: 'EL', name: 'Italian Allrounder o.ä.' }
	]);
});

it('preserves ingredient qualifiers, decimal quantities and recipe prose', () => {
	const input = ['1,5 EL Öl', '2 Tomaten, gewürfelt', 'Pfeffer (schwarz, gemahlen)', '1 kg Brot mit Sesam', '1 TL Salz oder Pfeffer'];
	expect(sectionLines(input.join('\n'), false)).toEqual(input);
	expect(sectionLines('Salt, pepper, 1 tsp cumin', false)).toEqual(['Salt', 'pepper', '1 tsp cumin']);
	expect(parseRecipeText('Soup\nIngredients\n1 cup water with 2 tbsp cream\nInstructions\nUse milk for fewer calories.\nCalories: 100'))
		.toMatchObject({ ingredients: ['1 cup water', '2 tbsp cream'], steps: ['Use milk for fewer calories.'], nutrition: 'Calories: 100' });
});
