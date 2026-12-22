import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { grolyIntegration } from '../../src/lib/homeAssistantLinks';
import de from '../../messages/de.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };

// Local production build with disposable sessions. Never record the key.
test.use({ serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off' });
for (const lang of ['de', 'en'] as const) test('Home Assistant access and guide ' + lang, async ({ page, context, request }) => {
	const t = lang === 'de' ? de : en;
	const dir = mkdtempSync(join(tmpdir(), 'groly-ha-'));
	const file = join(dir, 'test.db');
	const server = spawn(process.execPath, ['build/index.js'], { env: {
		DATABASE_URL: file, HOST: '127.0.0.1', PORT: '0', ADMIN_PASSWORD: randomUUID(), ADMIN_USERNAME: 'fixture'
	} });
	try {
		const origin = await new Promise<string>((resolve, reject) => {
			server.once('exit', () => reject(new Error('Local server exited')));
			server.stdout.on('data', chunk => {
				const address = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
				if (address) resolve(address[0]);
			});
		});
		await expect.poll(async () => (await request.get(origin + '/api/health')).status()).toBe(200);
		const session = randomUUID();
		const db = new Database(file);
		try {
			db.prepare('UPDATE users SET settings=?').run(JSON.stringify({ lang, theme: lang === 'de' ? 'dark' : 'light' }));
			db.prepare('INSERT INTO sessions (id,user_id,created_at,expires_at) SELECT ?,id,1,4000000000 FROM users').run(session);
			db.exec(`INSERT INTO lists (id,name,owner_id,created_at,updated_at) SELECT 'a','Testmarkt',id,1,1 FROM users;
				INSERT INTO lists (id,name,owner_id,created_at,updated_at,kind) SELECT 'tasks','Activities',id,1,1,'checklist' FROM users;
				INSERT INTO users (id,username,password_hash,created_at,updated_at) VALUES ('other','other','fixture',1,1);
				INSERT INTO lists (id,name,owner_id,created_at,updated_at) VALUES ('b','Foreign','other',1,1);
				INSERT INTO list_members (list_id,user_id,permission,status) SELECT 'b',id,'write','accepted' FROM users WHERE username='fixture';
				INSERT INTO list_members (list_id,user_id,permission,status) VALUES ('a','other','read','accepted');`);
		} finally { db.close(); }
		await context.addCookies([{ name: 'session', value: session, url: origin }]);
		await page.setViewportSize({ width: 320, height: 640 });
		await page.addInitScript(() => {
			Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (value: string) => {
				if (!value.startsWith('groly_ha_') && value !== location.origin) throw new Error();
			} } });
		});
		await page.goto(origin + '/einstellungen');
		await page.locator('#integrations-title button').click();
		const entry = page.locator('#integrations-options button');
		await expect(entry).toHaveAccessibleName('Home Assistant');
		expect((await entry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		const open = () => page.locator('#integrations-options button').click();
		await open();
		const shell = page.locator('.manage-sheet-shell');
		const button = (name: string) => shell.getByRole('button', { name, exact: true });
		await expect(shell.getByLabel('Testmarkt')).toBeVisible();
		await expect(shell.getByText(t.ha_intro)).toBeVisible();
		await expect(shell.getByRole('switch', { name: 'Foreign' })).toHaveCount(0);
		await expect(shell.getByRole('switch')).toHaveCount(1);
		await expect(shell.getByText('Activities')).toHaveCount(0);
		if (process.env.GROLY_GUIDE_PREVIEW) await shell.screenshot({ path: join(process.env.GROLY_GUIDE_PREVIEW, lang + '.png') });
		await expect(button(t.ha_next)).toBeDisabled();
		await expect(shell.getByRole('progressbar')).toHaveCount(0);
		await expect(shell.getByText(t.ha_select)).toBeVisible();
		await expect(shell.getByText(t.ha_hacs_repository)).toHaveCount(0);
		await expect(shell.locator('code')).toHaveCount(0);
		await shell.getByRole('switch', { name: 'Testmarkt' }).click();
		await button(t.ha_next).click();
		await expect(shell.locator('code:visible')).toHaveCount(2);
		for (const label of [t.ha_address, t.ha_key]) {
			await button(label + ' · ' + t.ha_copy).click();
			await expect(shell.getByRole('status')).toHaveText(t.ha_copied);
		}
		const readKey = () => shell.locator('code:visible').last().innerText();
		const first = await readKey();
		await expect(shell.getByText(t.ha_connect)).toBeVisible();
		await expect(shell.getByText(t.ha_waiting)).toBeVisible();
		await expect(shell).not.toContainText(/Alexa|Amazon|Marketplace/i);
		await expect(button(t.ha_done)).toHaveCount(0);
		await button(t.ha_back).click();
		await expect(shell.getByLabel('Testmarkt')).toBeChecked();
		await button(t.ha_next).click();
		expect(await readKey() === first).toBe(true);
		const install = shell.getByRole('link', { name: t.ha_open_hacs });
		await expect(install).toBeVisible();
		await expect(install).toHaveAttribute('href', grolyIntegration.hacs);
		await expect(install).toHaveAttribute('target', '_blank');
		await expect(install).toHaveAttribute('rel', 'noopener noreferrer');
		await expect(shell.getByText(t.ha_requirements)).toBeVisible();
		await expect(shell.getByText(t.ha_install_finish)).toBeVisible();
		await expect(shell.getByText(t.ha_setup)).toBeVisible();
		const fallback = shell.getByText(t.ha_hacs_repository, { exact: true });
		await fallback.click();
		await expect(shell.locator('details[open] code')).toHaveText(grolyIntegration.github);
		await expect(shell.getByText(t.ha_steps)).toBeVisible();
		await fallback.click();
		const check = async (value: string) => (await request.get(origin + '/api/ha/v1', {
			headers: { Authorization: 'Bearer ' + value }
		})).status();
		expect(await check(first)).toBe(200);
		const endpoint = origin + '/api/ha/v1';
		const headers = { Authorization: 'Bearer ' + first };
		const read = async () => (await request.get(endpoint, { headers })).json();
		const initial = await read();
		expect(initial.lists).toEqual([{ id: 'a', name: 'Testmarkt', grantRevision: 1 }]);
		const payload = { action: 'add', listId: 'a', requestId: randomUUID(), revision: initial.revision, name: 'Testapfel' };
		for (const replay of [false, true]) {
			const result = await request.post(endpoint, { headers, data: payload });
			expect(result.status()).toBe(200);
			expect((await result.json()).replay).toBe(replay);
		}
		expect((await read()).items).toHaveLength(1);
		for (const section of [t.ha_hacs_repository, t.ha_troubleshoot]) {
			const heading = shell.getByText(section, { exact: true });
			await heading.click();
			expect(await shell.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
			await heading.click();
			expect(await readKey() === first).toBe(true);
			await expect(button(t.ha_next)).toHaveCount(0);
		}
		const other = await context.newPage();
		await other.bringToFront();
		await other.close();
		await page.bringToFront();
		page.once('dialog', dialog => dialog.dismiss());
		await button(t.ha_close).click();
		expect(await readKey() === first).toBe(true);
		page.once('dialog', dialog => dialog.accept());
		await button(t.ha_later).click();
		await open();
		await expect(shell.getByText(t.ha_continue)).toBeVisible();
		await expect(shell.getByText(t.ha_waiting)).toBeVisible();
		await expect(shell.locator('code:visible')).toHaveCount(1);
		await expect(button(t.ha_next)).toHaveCount(0);
		await button(t.ha_back).click();
		await expect(shell.getByLabel('Testmarkt')).toBeChecked();
		await button(t.ha_next).click();
		expect(await shell.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
		const confirm = async (value: string, snapshot: typeof initial) => {
			const result = await request.post(endpoint + '/status', {
				headers: { Authorization: 'Bearer ' + value },
				data: { connectionId: snapshot.connectionId, revision: snapshot.revision }
			});
			expect(result.status()).toBe(200);
			await expect(shell.getByText(t.ha_active)).toBeVisible();
			await expect(shell.getByText(t.ha_success)).toBeVisible();
			await expect(shell.getByText(t.ha_last, { exact: false })).toBeVisible();
		};
		await confirm(first, initial);
		await button(t.ha_done).click();
		const created = await page.request.post(origin + '/api/lists', { data: { name: 'Baumarkt' } });
		expect(created.status()).toBe(201);
		const extra = { id: (await created.json()).id, name: 'Baumarkt' };
		expect((await read()).lists).toEqual(initial.lists);
		await open();
		await expect(shell.getByText(t.ha_edit_access)).toBeVisible();
		await expect(shell.getByRole('progressbar')).toHaveCount(0);
		await expect(button(t.ha_rotate)).toHaveCount(0);
		await expect(shell.locator('code:visible')).toHaveCount(0);
		await expect(button(t.ha_next)).toHaveCount(0);
		await expect(shell.getByLabel('Testmarkt')).toBeChecked();
		const additional = shell.getByRole('switch', { name: 'Baumarkt' });
		await additional.click();
		await button(t.list_cancel).click();
		await expect(additional).not.toBeChecked();
		await additional.click();
		await button(t.ha_save).click();
		await expect(shell.getByRole('status')).toHaveText(t.ha_saved);
		await expect(shell.getByRole('progressbar')).toHaveCount(0);
		await expect(button(t.ha_save)).toHaveCount(0);
		const expanded = await read();
		expect(expanded.connectionId).toBe(initial.connectionId);
		expect(expanded.lists).toHaveLength(2);
		expect(expanded.lists).toEqual(expect.arrayContaining([...initial.lists, expect.objectContaining(extra)]));
		expect(expanded.items).toHaveLength(1);
		await additional.click();
		await expect(shell.getByText(t.ha_removal)).toBeVisible();
		await button(t.ha_save).click();
		await expect(button(t.ha_save)).toHaveCount(0);
		expect((await read()).lists).toEqual(initial.lists);
		expect((await read()).items).toHaveLength(1);
		await expect(additional).not.toBeChecked();
		await shell.getByRole('switch', { name: 'Testmarkt' }).click();
		await button(t.ha_save).click();
		await expect(button(t.ha_save)).toHaveCount(0);
		expect((await read()).lists).toEqual([]);
		expect((await request.post(endpoint, { headers, data: payload })).status()).toBe(403);
		page.on('dialog', dialog => dialog.accept());
		await button(t.ha_connection).click();
		await expect(shell.locator('code:visible')).toHaveCount(1);
		await expect(button(t.ha_next)).toHaveCount(0);
		await expect(shell.locator('.settings-select-row')).toHaveCount(0);
		await expect(shell.getByText(t.ha_active)).toBeVisible();
		await button(t.ha_guide).click();
		await expect(shell.getByText(t.ha_hacs_repository)).toBeVisible();
		await button(t.ha_back).click();
		await button(t.ha_rotate).click();
		await expect(shell.locator('code:visible')).toHaveCount(2);
		const second = await readKey();
		expect(await check(first)).toBe(401);
		await expect(shell.getByText(t.ha_waiting)).toBeVisible();
		const rotated = await (await request.get(endpoint, { headers: { Authorization: 'Bearer ' + second } })).json();
		await confirm(second, rotated);
		expect(await readKey() === second).toBe(true);
		await expect(shell.getByRole('progressbar')).toHaveCount(0);
		await button(t.ha_done).click();
		await open();
		await button(t.ha_connection).click();
		await button(t.ha_revoke).click();
		await expect(button(t.ha_next)).toBeVisible();
		expect(await check(second)).toBe(401);
		await additional.click();
		await button(t.ha_next).click();
		await expect(shell.locator('code:visible')).toHaveCount(2);
		const third = await readKey();
		await button(t.ha_back).click();
		await shell.getByRole('switch', { name: 'Testmarkt' }).click();
		await button(t.ha_next).click();
		expect(await readKey() === third).toBe(true);
		const changed = await (await request.get(endpoint, { headers: { Authorization: 'Bearer ' + third } })).json();
		expect(changed.lists).toHaveLength(2);
		expect(changed.revision).toBe(2);
		expect(await check(second)).toBe(401);
	} finally {
		if (server.exitCode === null && server.signalCode === null) {
			const exited = new Promise(resolve => server.once('exit', resolve));
			server.kill('SIGKILL');
			await exited;
		}
		rmSync(dir, { recursive: true, force: true });
	}
});
