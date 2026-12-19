import { parseIngredientLine } from './recipeIngredientParser';

const ingredientsHeader = /^(?:zutaten(?:liste)?|ingredients?)\b/i;
const instructionsHeader = /^(?:zubereitung|anleitung|zubereitungsschritte|instructions?|directions?|method|steps?|preparation)\s*[:：]?$/i;
const stepNumber = /^(?:(?:schritt|step)\s+\d+\s*[:.)-]?|\d+[.)](?!\d))\s*/i;
const arrow = /^(?:➡|👉|→|➜|▶)/u;
const bullet = /^(?:[\p{Extended_Pictographic}\uFE0F\u200D]|[-–—•*·▪◦‣])+\s*/u;
const promo = /^(?:#|@|https?:|werbung\b|anzeige$|ad$|follow me|folge mir|save this|speicher dir)|\b(?:rabattcode|discount code|mit (?:dem )?code|use (?:my )?code)\b/i;
const portion = /(?:^(?:für|for|serves|servings?|portionen?)\s*:?\s*|^|\bfür\s+|\bfor\s+)[~≈]?\s*(\d{1,3})\s*(?:portion(?:en|s)?|personen|servings?|people)\b|^(?:serves|servings?|portionen?)\s*:?\s*(\d{1,3})\b/i;
const duration = /^(vorbereitung(?:szeit)?|arbeitszeit|prep(?:aration)?(?: time)?|kochzeit|garzeit|backzeit|cook(?:ing)?(?: time)?)\s*:?\s*(?:ca\.\s*)?(?:(\d+)\s*(?:std\.?|hours?|hrs?|h)\s*)?(?:(\d+)\s*(?:min\w*\.?|m))?$/i;
// A nutrition heading or measured value, not prose like "more calories".
const nutrients = /^(?:nährwerte|nutrition|nutrition facts)\b|^(?:kcal|calories|kalorien|carbs|kohlenhydrate|protein|fat|fett|eiweiß)\s*[:\d]|^\d+(?:[.,]\d+)?\s*(?:kcal\b|calories\b|kalorien\b|g?\s*(?:carbs|kohlenhydrate|protein|fat|fett|eiweiß)(?=\s*(?:$|[|,;/])))/i;
const action = /\b(?:anbraten|anschwitzen|anrösten|schälen|schneiden|würfeln|kochen|mischen|vermengen|erhitzen|vorheizen|backen|hinzufügen|dazugeben|verrühren|abschmecken|braten|köcheln|zugeben|waschen|andünsten|garen|servieren)\b|^(?:add|stir|mix|heat|chop|cook|preheat|bake|combine|pour|fry)\b/i;

function lines(text: string) {
	return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}

const clock = /^\d{1,2}:\d{2}(?:\s|$)/;
const socialHeader = /^(?:gespeichert|saved|gefällt .+|liked by .+|[\w.]+\s+(?:anzeige|sponsored))$/i;
const titleLabel = /^(?:rezept|recipe)\b/i;

function recipeLines(text: string) {
	const input = lines(text);
	// A phone selection can start above the caption, including status icons,
	// battery percentages and like counts. Keep the actual caption intact.
	const start = input.findIndex(line => titleLabel.test(line.replace(bullet, '')));
	if (start > 0 && input.slice(0, start).some(line => clock.test(line) || socialHeader.test(line))) {
		return input.slice(start);
	}
	return input.filter(line => !clock.test(line) && !socialHeader.test(line));
}

function addIngredient(ingredients: string[], line: string) {
	if (ingredients.length && (/^\(/.test(line) || /\b(?:mit|und|oder|with|and|or)$/i.test(ingredients.at(-1)!))) {
		ingredients[ingredients.length - 1] += ' ' + line;
	} else {
		ingredients.push(line);
	}
}

const seasoning = /^(?:salz|pfeffer|paprikapulver|paprika|muskat(?:nuss)?|zimt|knoblauchpulver|kreuzkümmel|oregano|chili|curry|salt|pepper|black pepper|garlic powder|cumin|cinnamon|nutmeg)$/i;

function splitIngredient(line: string, notes?: string[]): string[] {
	// Only split a list when each item is a seasoning or independently
	// measured. Keep decimal commas, preparation notes and alternatives.
	if (!/[()]/.test(line)) {
		const parts = line.split(/,\s+|\s+(?:und|and)\s+/i);
		if (parts.length > 1 && parts.every(part => {
			const item = parseIngredientLine(part);
			return seasoning.test(part) || (item?.amount && item.unit && item.name);
		})) {
			return parts.map(part => part.replace(/\*(?=\s|$)/g, '').replace(/^(\d+)\s+(el|tl)\b/i, m => m.toUpperCase()));
		}
	}

	const pair = line.split(/\s+(?:mit|with)\s+(?=(?:[~≈]|ca\.|about|approx\.)?\s*[\d½¼¾])/i);
	if (pair.length !== 2 || /[()]/.test(pair[0])) return [line];
	const first = parseIngredientLine(pair[0]);
	const second = pair[1].replace(/^(?:[~≈]|ca\.|about|approx\.)\s*/i, '');
	const item = parseIngredientLine(second);
	if (!first?.amount || !first.unit || !first.name || !item?.amount || !item.unit || !item.name) return [line];

	// Keep the mixing instructions and alternatives without creating extra purchases.
	const ingredient = second.replace(/\s+(?:gemischt|vermischt|mixed)\b.*$/i, '').replace(/\s+\((?:alternativ|or)\b.*$/i, '');
	if (notes && (ingredient !== second || second !== pair[1])) {
		notes.push(line.replace(/\s*\|\|\s*/g, ', '));
		return [pair[0], ingredient];
	}
	return [pair[0], second];
}

export function sectionLines(text: string, steps: boolean): string[] {
	const result: string[] = [];
	const input = lines(text);
	const marked = steps && input.some(raw => arrow.test(raw) || stepNumber.test(raw));
	for (const raw of input) {
		const line = raw.replace(bullet, '').trim();
		if (!line || promo.test(line) || clock.test(line) || socialHeader.test(line)) continue;
		if (steps) {
			if (instructionsHeader.test(line)) continue;
			const value = line.replace(stepNumber, '').trim();
			if (!value) continue;
			if (marked && result.length && !arrow.test(raw) && !stepNumber.test(line)) result[result.length - 1] += ' ' + value;
			else result.push(value);
		} else if (!ingredientsHeader.test(line)) {
			addIngredient(result, line);
		}
	}
	return steps ? result : result.flatMap(line => splitIngredient(line));
}

export function parseRecipeText(text: string) {
	let title = '';
	let servings: number | undefined;
	let prepTime: number | undefined;
	let cookTime: number | undefined;
	const ingredients: string[] = [];
	const steps: string[] = [];
	const nutrition: string[] = [];
	let section: 'intro' | 'ingredients' | 'steps' = 'intro';
	let markedSteps = false;

	for (const raw of recipeLines(text)) {
		const line = raw.replace(bullet, '').replace(/\s+#.*$/, '').trim();
		if (!line || promo.test(line)) continue;
		if (instructionsHeader.test(line)) {
			section = 'steps';
			continue;
		}
		if (nutrients.test(line) || (nutrition.length && /^bei \d+ von \d+/i.test(line))) {
			nutrition.push(line);
			continue;
		}
		if (section !== 'steps') {
			const time = line.match(duration);
			if (time && (time[2] || time[3])) {
				const minutes = Number(time[2] || 0) * 60 + Number(time[3] || 0);
				if (/^(?:vor|arbeit|prep)/i.test(time[1])) prepTime = minutes;
				else cookTime = minutes;
				continue;
			}
			const count = line.match(portion);
			if (count) servings = Number(count[1] || count[2]) || undefined;
			if (ingredientsHeader.test(line)) {
				section = 'ingredients';
				continue;
			}
			if (count || (section === 'intro' && /^\d+\s*%?$/.test(line))) continue;
		}
		const marked = (arrow.test(raw) && !parseIngredientLine(line)?.amount) || stepNumber.test(line);
		const value = line.replace(stepNumber, '').trim();
		if (marked || section === 'steps' || (ingredients.length && action.test(line) && !/^\d/.test(line))) {
			section = 'steps';
			if (marked) markedSteps = true;
			if (!value) continue;
			if (!marked && markedSteps && steps.length) steps[steps.length - 1] += ' ' + value;
			else steps.push(value);
		} else if (section === 'ingredients' || parseIngredientLine(line)?.amount) {
			section = 'ingredients';
			addIngredient(ingredients, line);
		} else if (/\b(?:mit|und|oder|with|and|or)$/i.test(title)) {
			title += ' ' + line;
		} else if (!title || /\b(?:rezept|recipe)\b/i.test(line)) {
			title = line.replace(/^(?:.*?anzeige\s*.*?\b)?(?:rezept|recipe)\b\s*:?\s*/i, '').trim();
		}
	}
	const notes: string[] = [];
	return {
		title, servings, prepTime, cookTime, steps,
		ingredients: ingredients.flatMap(line => splitIngredient(line, notes)),
		nutrition: nutrition.join('\n'),
		notes
	};
}
