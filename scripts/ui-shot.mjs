#!/usr/bin/env node
/**
 * 截取 dsh-web-fallback-chain 插件设置页（plugins.bundle.config 槽位）的暗/浅双主题截图，
 * 并断言零控制台错误、零水平溢出、零缺失主题 CSS token。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [url, outDir, ...rest] = process.argv.slice(2);
if (!url || !outDir) {
	console.error('用法: node scripts/ui-shot.mjs <url> <outDir> [--cells=zh-CN:dark,zh-CN:light] [--width=1440]');
	process.exit(1);
}

const cellsArg = rest.find((a) => a.startsWith('--cells='));
const widthArg = rest.find((a) => a.startsWith('--width='));
const width = widthArg ? Number(widthArg.split('=')[1]) : 1440;
const cells = (cellsArg ? cellsArg.split('=')[1] : 'zh-CN:dark,zh-CN:light')
	.split(',')
	.filter(Boolean)
	.map((pair) => {
		const [locale, theme] = pair.split(':');
		return { locale, theme };
	});

mkdirSync(outDir, { recursive: true });

async function loadPlaywright() {
	const candidates = [
		process.env.PLAYWRIGHT_MODULE,
		resolve(ROOT, '../dsh-web-ui/node_modules/playwright'),
	].filter(Boolean);
	for (const dir of candidates) {
		const entry = join(resolve(dir), 'index.mjs');
		if (existsSync(entry)) return import(pathToFileURL(entry).href);
	}
	return import('playwright');
}

function findFallbackChromium() {
	const cache = join(homedir(), 'Library/Caches/ms-playwright');
	if (!existsSync(cache)) return undefined;
	for (const name of readdirSync(cache).sort().reverse()) {
		if (!name.startsWith('chromium-')) continue;
		for (const rel of [
			'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
			'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
		]) {
			const bin = join(cache, name, rel);
			if (existsSync(bin)) return bin;
		}
	}
	return undefined;
}

const USED_TOKENS = [
	...new Set(
		[...readFileSync(join(ROOT, 'src/client.js'), 'utf8').matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]),
	),
].sort();

const { chromium } = await loadPlaywright();
let browser;
try {
	browser = await chromium.launch();
} catch (err) {
	const fallback = findFallbackChromium();
	if (!fallback) throw err;
	browser = await chromium.launch({ executablePath: fallback });
}

const problems = [];
const report = { width, cells: [], problems };

const t = {
	'zh-CN': {
		settings: /^设置/,
		plugins: /^插件$/,
		account: /账号菜单/,
		light: /^浅色$/,
		dark: /^深色$/,
		configBtn: /配置|设置/,
	},
	'en-US': {
		settings: /^Settings/,
		plugins: /^Plugins$/,
		account: /account/i,
		light: /^Light$/,
		dark: /^Dark$/,
		configBtn: /Configure|Settings/i,
	},
};

async function dismissNotice(page) {
	const cont = page.getByRole('button', { name: /^(Continue|继续)$/ });
	if (await cont.isVisible({ timeout: 2500 }).catch(() => false)) {
		await cont.click();
		await page.waitForTimeout(300);
	}
}

async function openSettingsAndSetTheme(page, locale, theme) {
	const dict = t[locale] ?? t['zh-CN'];
	await page.getByRole('button', { name: dict.account }).first().click();
	await page.waitForTimeout(300);
	await page.getByText(dict.settings).first().click();
	await page.waitForTimeout(600);
	await page.getByRole('button', { name: theme === 'light' ? dict.light : dict.dark }).first().click();
	await page.waitForTimeout(400);
	await page.keyboard.press('Escape');
	await page.waitForTimeout(400);
}

async function openPluginConfig(page, locale, theme) {
	const dict = t[locale] ?? t['zh-CN'];
	await openSettingsAndSetTheme(page, locale, theme);
	await page.getByRole('button', { name: dict.plugins }).first().click();
	await page.waitForTimeout(800);

	const pkgText = page.getByText(/网页回退链|Web Fallback|dsh-web-fallback-chain/i).first();
	await pkgText.waitFor({ state: 'visible', timeout: 15000 });
	await pkgText.click();
	await page.waitForTimeout(600);

	const rootCard = page.locator('.wfb-root').first();
	if (!(await rootCard.isVisible({ timeout: 2000 }).catch(() => false))) {
		const row = pkgText.locator('xpath=ancestor::*[.//button][1]');
		const btn = row.getByRole('button', { name: dict.configBtn }).first();
		if (await btn.isVisible({ timeout: 2000 }).catch(() => false)) {
			await btn.click();
			await page.waitForTimeout(600);
		}
	}
	await rootCard.waitFor({ state: 'visible', timeout: 15000 });
	return rootCard;
}

try {
	for (const { locale, theme } of cells) {
		const tag = `${locale}-${theme}`;
		const context = await browser.newContext({ viewport: { width, height: 960 }, locale });
		const page = await context.newPage();
		const consoleErrors = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (err) => consoleErrors.push(err.message));

		await page.goto(url, { waitUntil: 'networkidle' });
		await dismissNotice(page);

		const card = await openPluginConfig(page, locale, theme);
		await page.waitForTimeout(300);

		// 截完整 .wfb-root 插件设置卡片（展开前）
		const shotCard = join(outDir, `${tag}-card.png`);
		await card.screenshot({ path: shotCard });

		// 滚到 .wfb-root 中段（回退梯队与高级选项区域）截 1:1 视口图，方便肉眼核验
		await page.evaluate(() => {
			const root = document.querySelector('.wfb-root');
			if (!root) return;
			const rect = root.getBoundingClientRect();
			let el = root.parentElement;
			while (el && el !== document.body) {
				if (el.scrollHeight > el.clientHeight + 20) {
					el.scrollTop += rect.top - 40;
					break;
				}
				el = el.parentElement;
			}
		});
		await page.waitForTimeout(250);
		const shotMid = join(outDir, `${tag}-mid.png`);
		await page.screenshot({ path: shotMid });

		const audit = await page.evaluate((tokens) => {
			const root = document.querySelector('.wfb-root');
			const cs = getComputedStyle(root ?? document.documentElement);
			const missingTokens = tokens.filter((tk) => !cs.getPropertyValue(tk).trim());
			const overflow = root ? root.scrollWidth > root.clientWidth + 2 : false;
			return {
				missingTokens,
				overflow,
				cardWidth: root?.clientWidth ?? 0,
				cardHeight: root?.scrollHeight ?? 0,
			};
		}, USED_TOKENS);

		if (audit.missingTokens.length > 0) {
			problems.push(`${tag}: missing CSS tokens: ${audit.missingTokens.join(', ')}`);
		}
		if (audit.overflow) {
			problems.push(`${tag}: horizontal overflow detected`);
		}
		if (consoleErrors.length > 0) {
			problems.push(`${tag}: console errors: ${consoleErrors.join(' | ')}`);
		}

		report.cells.push({
			locale,
			theme,
			shots: [shotCard, shotMid],
			audit,
			consoleErrors,
		});
		await context.close();
	}
} finally {
	await browser.close();
}

writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (problems.length > 0) {
	process.exit(1);
}
