#!/usr/bin/env node
/**
 * 一条命令跑 dsh-web-fallback-chain 插件设置页可视化验证：
 * 起隔离宿主 → ui-shot.mjs 跑 语言×主题 矩阵 → 停宿主。
 *
 *   npm run test:ui
 *   npm run test:ui -- --cells=zh-CN:dark,zh-CN:light
 */
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hostScript = resolve(root, '../dsh-llm-resilience/scripts/ui-host.sh');
const hostEnv = {
	...process.env,
	UI_WORK: process.env.UI_WORK || '/tmp/dsh-web-fallback-chain-ui',
	UI_PORT: process.env.UI_PORT || '8789',
	UI_PLUGIN_SPEC: process.env.UI_PLUGIN_SPEC || root,
};
const sh = (file, args, env = process.env) =>
	spawnSync(file, args, { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const started = sh('bash', [hostScript, 'start'], hostEnv);
if (started.status !== 0) {
	process.stderr.write(started.stderr || started.stdout);
	process.exit(started.status ?? 1);
}
const url = started.stdout.trim().split('\n').pop();
if (!url || !url.includes('127.0.0.1:')) {
	process.stderr.write(`ui-host.sh 没有给出 URL：\n${started.stdout}\n`);
	process.exit(1);
}
console.log(`宿主就绪：${url.replace(/token=.*/, 'token=…')}`);
try {
	const shot = sh('node', [join(root, 'scripts/ui-shot.mjs'), url, join(root, 'ui-shots'), ...process.argv.slice(2)]);
	process.stdout.write(shot.stdout);
	process.stderr.write(shot.stderr);
	process.exitCode = shot.status ?? 1;
} finally {
	sh('bash', [hostScript, 'stop'], hostEnv);
}
