<script lang="ts">
	import RecipeCategoryPicker from '#lib/components/recipe/RecipeCategoryPicker.svelte';
	import RecipeFormViewport from '#lib/components/recipe/RecipeFormViewport.svelte';
	import RecipeFormSave from '#lib/components/recipe/RecipeFormSave.svelte';
	import { recipeCategoryChoiceValid, type RecipeCategoryChoice } from '#lib/recipeCategories';
	import { recipeCategoryErrorMessage } from '#lib/recipeCategoryUi';
	import { goto } from '$app/navigation';
	import { flushSync } from 'svelte';
	import { Image, X } from '@lucide/svelte';
	import RecipePaste from '#lib/components/recipe/RecipePaste.svelte';
	import { parseRecipeText, sectionLines } from '#lib/recipeText';
	import { currentLang, t, recipeLimitReached } from '#lib/i18n.svelte';
	import { parseIngredientText } from '#lib/recipeIngredientParser';

	let title = $state('');
	let category = $state<RecipeCategoryChoice>({ categoryId: null });
	const categoryValid = $derived(recipeCategoryChoiceValid(category));
	let description = $state('');
	let servings = $state(4);
	let prepTime = $state<number>();
	let cookTime = $state<number>();
	type Row = { text: string };
	const rows = (values: string[] = []) => [...values, ''].map(text => ({ text }));
	let ingredients = $state(rows());
	let steps = $state(rows());
	let saving = $state(false);
	let error = $state('');
	let active = $state<HTMLTextAreaElement | null>(null);
	let imported = $state(false);
	const units = $derived(['g', 'kg', 'ml', 'l', ...(currentLang() === 'de' ? ['TL', 'EL'] : ['tsp', 'tbsp']), '½', '¼']);

	function append(list: Row[], values: string[]) {
		if (!values.length) return false;
		if (!list.at(-1)?.text.trim()) list.pop();
		list.push(...rows(values));
		return true;
	}

	function importText(text: string) {
		const recipe = parseRecipeText(text);
		if (!recipe.ingredients.length && !recipe.steps.length) return false;
		if ((title.trim() || description.trim() || ingredients.some(r => r.text.trim()) ||
			steps.some(r => r.text.trim()) || prepTime || cookTime || servings !== 4) &&
			!confirm(t.recipe_text_replace)) return null;
		title = recipe.title;
		servings = recipe.servings ?? 4;
		prepTime = recipe.prepTime;
		cookTime = recipe.cookTime;
		description = [recipe.nutrition, ...recipe.notes].filter(Boolean).join('\n');
		ingredients = rows(recipe.ingredients);
		steps = rows(recipe.steps);
		imported = true;
		error = '';
		return true;
	}

	function insertUnit(unit: string) {
		const field = active;
		if (!field) return;
		const start = field.selectionStart;
		const end = field.selectionEnd;
		const before = field.value.slice(0, start).trimEnd();
		const after = field.value.slice(end).trimStart();
		const value = (before ? before + ' ' : '') + unit + ' ';
		field.value = value + after;
		field.setSelectionRange(value.length, value.length);
		field.dispatchEvent(new Event('input', { bubbles: true }));
		field.focus({ preventScroll: true });
	}

	function editRow(field: HTMLTextAreaElement, list: Row[], index: number, values: string[], caret = 0) {
		const group = field.closest('section')!;
		flushSync(() => {
			list[index].text = values[0];
			// Reuse the blank row already offered at the end of the list.
			if (values.length !== 2 || values[1] || list[index + 1]?.text !== '') {
				list.splice(index + 1, 0, ...values.slice(1).map(text => ({ text })));
			}
			if (list.at(-1)?.text.trim()) list.push({ text: '' });
		});
		const next = group.querySelectorAll<HTMLTextAreaElement>('.entry')[index + values.length - 1];
		next.focus();
		next.setSelectionRange(caret, caret);
		next.scrollIntoView({ block: 'nearest' });
	}

	// Mobile keyboards may send beforeinput without a usable Enter keydown.
	function beforeInput(event: InputEvent, field: HTMLTextAreaElement, list: Row[], index: number) {
		if (event.isComposing || !event.cancelable) return;
		if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') {
			event.preventDefault();
			const before = field.value.slice(0, field.selectionStart);
			const after = field.value.slice(field.selectionEnd);
			if (before.trim() || after.trim()) editRow(field, list, index, [before, after]);
		} else if (event.inputType === 'deleteContentBackward' && !field.value && index > 0) {
			event.preventDefault();
			const previous = field.closest('section')!.querySelectorAll<HTMLTextAreaElement>('.entry')[index - 1];
			previous.focus();
			previous.setSelectionRange(previous.value.length, previous.value.length);
			if (index < list.length - 1) list.splice(index, 1);
		}
	}

	function paste(event: ClipboardEvent, field: HTMLTextAreaElement, list: Row[], index: number, instructions: boolean) {
		const text = event.clipboardData?.getData('text') || '';
		if (!text.includes('\n')) return;
		const values = sectionLines(text, instructions);
		if (!values.length) return;
		event.preventDefault();
		values[0] = field.value.slice(0, field.selectionStart) + values[0];
		const last = values.length - 1;
		const pos = values[last].length;
		values[last] += field.value.slice(field.selectionEnd);
		editRow(field, list, index, values, pos);
	}

	function resize(field: HTMLTextAreaElement, _text: string) {
		function fit() {
			field.style.height = 'auto';
			field.style.height = field.scrollHeight + 'px';
		}
		// New rows receive their bound value after the action mounts. Measure
		// after binding and outside the ResizeObserver delivery cycle.
		let frame = 0;
		function schedule() {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(fit);
		}
		schedule();
		let width = field.clientWidth;
		const observer = new ResizeObserver(([entry]) => {
			if (entry.contentRect.width !== width) {
				width = entry.contentRect.width;
				schedule();
			}
		});
		observer.observe(field);
		return {
			update: schedule,
			destroy() {
				cancelAnimationFrame(frame);
				observer.disconnect();
			}
		};
	}

	// Image state
	let imageFileInput = $state<HTMLInputElement | null>(null);
	let imageUrl = $state<string | null>(null);
	let imagePreview = $state<string | null>(null);
	let imageUploading = $state(false);
	let imageUploadError = $state('');

	async function handleImageSelect(e: Event) {
		const file = (e.target as HTMLInputElement).files?.[0];
		if (!file) return;

		imageUploading = true;
		imageUploadError = '';

		// Preview via FileReader — works reliably on all iOS versions
		imagePreview = await readAsDataUrl(file);

		// Compress via createImageBitmap — resizes during decode, never holds full image in RAM
		let uploadBlob: Blob = file;
		try {
			uploadBlob = await compressImage(file, 800, 0.78);
		} catch {
			// Compression not supported — fall back to original file
		}

		try {
			const fd = new FormData();
			fd.append('image', uploadBlob, 'photo.jpg');
			const res = await fetch('/api/uploads/image', { method: 'POST', body: fd });
			if (res.ok) {
				imageUrl = (await res.json()).url;
			} else {
				const body = await res.json().catch(() => ({}));
				imageUploadError = body.code === 'no_image' ? t.recipe_image_upload_missing
					: body.code === 'image_too_large' ? t.recipe_image_upload_too_large
					: t.recipe_image_upload_failed;
			}
		} catch {
			imageUploadError = t.recipe_image_upload_network_error;
		}
		imageUploading = false;
	}

	async function compressImage(file: File, maxPx: number, quality: number): Promise<Blob> {
		// createImageBitmap resizes during decode — never loads full image into RAM
		const bitmap = await createImageBitmap(file, { resizeWidth: maxPx, resizeQuality: 'medium' });
		const canvas = document.createElement('canvas');
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
		bitmap.close();
		return new Promise<Blob>((resolve, reject) => {
			canvas.toBlob(
				blob => (blob ? resolve(blob) : reject(new Error('toBlob failed'))),
				'image/jpeg',
				quality
			);
		});
	}

	function readAsDataUrl(file: File): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(reader.result as string);
			reader.onerror = reject;
			reader.readAsDataURL(file);
		});
	}

	async function save() {
		if (!title.trim() || saving || imageUploading || !categoryValid) return;
		const parsed = parseIngredientText(ingredients.map(row => row.text).join('\n'));
		if (parsed.some(item => !item.name)) {
			error = t.recipe_missing_name;
			return;
		}
		saving = true;
		error = '';
		try {
			const res = await fetch('/api/recipes', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					category,
					title: title.trim(),
					description: description.trim() || null,
					imageUrl,
					servings,
					prepTime: prepTime ?? null,
					cookTime: cookTime ?? null,
					ingredients: parsed
						.map(i => ({ amount: i.amount.trim() || null, unit: i.unit.trim() || null, name: i.name.trim() })),
					steps: steps
						.filter(s => s.text.trim())
						.map(s => ({ text: s.text.trim() }))
				})
			});
			if (res.ok) {
				const data = await res.json();
				goto(`/rezepte/${data.id}`);
			} else {
				const data = await res.json();
				error = data.code === 'limit_reached' && typeof data.limit === 'number'
					? recipeLimitReached(data.limit)
					: recipeCategoryErrorMessage(data.code) ?? t.recipe_save_error;
				saving = false;
			}
		} catch {
			error = t.recipe_save_network_error;
			saving = false;
		}
	}
</script>

<RecipeFormViewport>

	<!-- Header -->
	<div class="flex-none px-4 pb-2"
	     style="padding-top: calc(env(safe-area-inset-top) + 1rem)">
		<div class="flex items-center justify-between rounded-2xl px-4 py-3"
		     style="background-color: var(--modal-bg)">
			<button
				onclick={() => goto('/rezepte')}
				class="w-9 h-9 rounded-xl flex items-center justify-center active:opacity-60"
				style="background-color: var(--color-surface-high)"
				aria-label={t.a11y_back}
			>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-on-surface)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
					<polyline points="15 18 9 12 15 6"/>
				</svg>
			</button>
			<span class="text-sm font-semibold" style="color: var(--color-on-surface)">{t.recipe_new_title}</span>
		</div>
	</div>

	<div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-3">

		<RecipePaste full label={t.recipe_from_text} hint={t.recipe_text_hint} apply={importText} />
		{#if imported}<p class="px-2 text-sm" role="status">{t.recipe_text_review}</p>{/if}

		<!-- Bild -->
		<input bind:this={imageFileInput} type="file" accept="image/*"
		       style="display:none" onchange={handleImageSelect} />
		{#if imagePreview}
		<div class="rounded-2xl overflow-hidden relative" style="background-color: var(--bubble-container-bg); border: 1px solid var(--bubble-container-border)">
			<button type="button" onclick={() => imageFileInput?.click()}
			        class="w-full text-left active:opacity-75">
					<img src={imagePreview} alt={t.a11y_recipe_image} class="w-full object-cover" style="max-height: 200px" />
					{#if imageUploading}
						<div class="absolute inset-0 flex items-center justify-center" style="background: rgba(0,0,0,0.35)">
							<div class="w-6 h-6 rounded-full border-2 border-white border-t-transparent animate-spin"></div>
						</div>
					{/if}
					{#if imageUploadError}
						<div class="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg text-xs font-medium" style="background: rgba(180,0,0,0.75); color: white">
							{imageUploadError}
						</div>
					{/if}
					<div class="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg text-xs font-medium" style="background: rgba(0,0,0,0.55); color: white">
						{t.recipe_change_image}
					</div>
			</button>
		</div>
		{/if}

		<!-- Block 1: Name + Beschreibung + Portionen/Zeiten -->
		<div class="rounded-2xl" style="background-color: var(--bubble-container-bg); border: 1px solid var(--bubble-container-border)">
			<div class="flex items-center px-4 pt-1">
				<input
					type="text"
					placeholder={t.recipe_name_placeholder}
					bind:value={title}
					class="min-w-0 flex-1 bg-transparent outline-none font-semibold"
					style="color: var(--color-on-surface); font-size: 16px; border: none"
				/>
				<button class="grid h-11 w-11 -mr-2 place-items-center" style="color: var(--color-primary)"
					aria-label={imagePreview ? t.recipe_change_image : t.recipe_add_image}
					onclick={() => imageFileInput?.click()}><Image size={20} /></button>
			</div>
			<div class="px-4 pb-2">
				<textarea
					placeholder={t.recipe_description_placeholder}
					bind:value={description} use:resize={description}
					rows="1"
					class="block w-full bg-transparent outline-none resize-none"
					style="color: var(--color-on-surface-variant); font-size: 16px; border: none"
				></textarea>
			</div>
			<div class="inset-row-divider"><RecipeCategoryPicker bind:value={category} /></div>
			<!-- Portionen + Zeiten -->
			<div class="times px-4 pb-2">
				<div style="display: flex; align-items: center; gap: 5px">
					<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--color-on-surface-variant)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">
						<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
					</svg>
					<button onclick={() => { if (servings > 1) servings--; }} aria-label={t.a11y_decrease_servings}
					        style="width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;background-color:var(--color-surface-high)"
					        class="active:opacity-60">
						<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--color-on-surface)" stroke-width="3" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
					</button>
					<span style="font-size:13px;font-weight:700;min-width:14px;text-align:center;color:var(--color-on-surface)">{servings}</span>
					<button onclick={() => servings++} aria-label={t.a11y_increase_servings}
					        style="width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;background-color:var(--color-surface-high)"
					        class="active:opacity-60">
						<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--color-on-surface)" stroke-width="3" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
					</button>
				</div>
				<div style="display:flex;align-items:center;gap:4px;justify-content:center">
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--color-on-surface-variant)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">
						<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
					</svg>
					<input type="number" placeholder={t.recipe_prep_min_placeholder} bind:value={prepTime} min="0"
					       class="bg-transparent outline-none"
					       style="color:var(--color-on-surface);font-size:16px;width:0;flex:1;min-width:0;border:none" />
				</div>
				<div style="display:flex;align-items:center;gap:4px;justify-content:flex-end">
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--color-on-surface-variant)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">
						<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/>
					</svg>
					<input type="number" placeholder={t.recipe_cook_min_placeholder} bind:value={cookTime} min="0"
					       class="bg-transparent outline-none"
					       style="color:var(--color-on-surface);font-size:16px;width:0;flex:1;min-width:0;border:none" />
				</div>
			</div>
		</div>

		{#snippet entries(list: Row[], instructions: boolean)}
			{@const heading = instructions ? t.recipe_instructions : t.recipe_ingredients}
			<section class="rounded-2xl px-4 pb-1" aria-label={heading}>
				<div class="flex flex-wrap items-center justify-between">
					<h2 class="font-bold">{heading}</h2>
					<RecipePaste label={t.recipe_bulk_paste}
						hint={instructions ? t.recipe_steps_hint : t.recipe_bulk_placeholder}
						apply={text => append(list, sectionLines(text, instructions))} />
				</div>
				{#each list as row, i (row)}
					<div class="line" class:instructions>
						{#if instructions}<span>{i + 1}</span>{/if}
						<textarea rows="1" class="entry" use:resize={row.text}
							aria-label={heading + ' ' + (i + 1)}
							placeholder={instructions ? t.recipe_step_placeholder : i ? t.recipe_line_hint : t.recipe_first_line}
							enterkeyhint="enter" bind:value={row.text}
							onfocus={e => { if (!instructions) active = e.currentTarget; }}
							onblur={() => active = null}
							oninput={e => {
								if (i === list.length - 1 && e.currentTarget.value.trim()) list.push({ text: '' });
							}}
							onbeforeinput={e => beforeInput(e, e.currentTarget, list, i)}
							onpaste={e => paste(e, e.currentTarget, list, i, instructions)}
						></textarea>
						{#if i !== list.length - 1}
							<button class="remove" aria-label={instructions ? t.a11y_remove_step : t.a11y_remove_ingredient}
								onclick={() => list.splice(i, 1)}><X size={15} /></button>
						{/if}
					</div>
				{/each}
			</section>
		{/snippet}
		{@render entries(ingredients, false)}
		{@render entries(steps, true)}
	</div>
	{#if error}
		<p role="alert" class="px-4 text-sm" style="color: var(--color-error)">{error}</p>
	{/if}

	{#if active}
		<div class="units">
			<div>
				{#each units as unit}
					<button onpointerdown={e => e.preventDefault()} onclick={() => insertUnit(unit)}>{unit}</button>
				{/each}
			</div>
			<button onpointerdown={e => e.preventDefault()} onclick={() => active?.blur()}>{t.sort_mode_done}</button>
		</div>
	{:else}
		<RecipeFormSave onsave={save} disabled={!title.trim() || saving || imageUploading || !categoryValid}
			label={imageUploading || saving ? t.recipe_saving : t.recipe_save} />
	{/if}
</RecipeFormViewport>

<style>
	.times { display: grid; grid-template-columns: auto 1fr 1fr; gap: 8px; align-items: center; }
	.times input { appearance: textfield; min-height: 40px; }
	.times input::-webkit-inner-spin-button { appearance: none; }
	@media (max-width: 385px) {
		.times { grid-template-columns: 1fr 1fr; }
		.times > div:first-child { grid-column: 1 / -1; }
	}
	section { background: var(--bubble-container-bg); border: 1px solid var(--bubble-container-border); }
	.line { display: flex; align-items: center; gap: 10px; min-height: 42px; }
	.line:not(.instructions) { border-top: 1px solid var(--bubble-container-border); }
	.line span { align-self: flex-start; margin-top: 9px; border-radius: 50%; min-width: 24px; text-align: center; line-height: 24px; font-size: 13px; font-weight: 650; color: var(--color-on-primary); background: var(--color-primary); }
	.entry { flex: 1; min-width: 0; resize: none; overflow: hidden; background: transparent; outline: none; font-size: 16px; line-height: 22px; padding: 10px 0; caret-color: var(--color-primary); }
	.remove { display: grid; place-items: center; width: 40px; height: 40px; margin-right: -10px; color: var(--color-on-surface-variant); }
	.units { display: flex; flex: none; padding: 2px 6px var(--recipe-form-bottom-inset); color: var(--color-primary); background: var(--color-surface-high); border-top: 1px solid var(--bubble-container-border); font-weight: 650; }
	.units div { display: flex; flex: 1; overflow-x: auto; scrollbar-width: none; }
	.units button { flex: 1 0 auto; min-width: 40px; min-height: 46px; padding-inline: 5px; }
	.units button:active { background: var(--color-surface-container); }
	.units > button { flex: none; padding-inline: 10px; border-left: 1px solid var(--bubble-container-border); }
</style>
