<script lang="ts">
	import { flushSync } from 'svelte';
	import { Clipboard } from '@lucide/svelte';
	import { t } from '#lib/i18n.svelte';

	let { label, hint, full = false, apply }: {
		label: string;
		hint: string;
		full?: boolean;
		apply: (text: string) => boolean | null;
	} = $props();

	let open = $state(false);
	let text = $state('');
	let failed = $state(false);
	let field = $state<HTMLTextAreaElement>();

	function toggle() {
		flushSync(() => { open = !open; failed = false; });
		if (open) field?.focus();
		else text = '';
	}
</script>

<button class:full aria-expanded={open} onclick={toggle}>
	<Clipboard size={17} /> {label}
</button>
{#if open}
	<div class="paste">
		<textarea rows="5" bind:this={field} bind:value={text} placeholder={hint} aria-label={hint}></textarea>
		{#if failed}<p role="alert">{t.recipe_text_error}</p>{/if}
		<div class="actions">
			<button onclick={toggle}>{t.recipe_bulk_cancel}</button>
			<button disabled={!text.trim()} onclick={() => {
				const result = apply(text);
				if (result) toggle();
				else failed = result === false;
			}}>{t.recipe_bulk_apply}</button>
		</div>
	</div>
{/if}

<style>
	button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; font-size: 14px; font-weight: 650; color: var(--color-primary); }
	button:disabled { opacity: .5; }
	.full { width: 100%; background: var(--bubble-container-bg); border: 1px solid var(--bubble-container-border); border-radius: 24px; }
	.paste { width: 100%; padding: 8px 0; }
	textarea { width: 100%; padding: 10px; font-size: 16px; font-weight: 400; background: var(--color-surface-container); border-radius: 14px; outline: none; }
	.actions { display: flex; justify-content: space-between; }
	p { color: var(--color-error); font-size: 14px; }
</style>
