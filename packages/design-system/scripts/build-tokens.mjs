#!/usr/bin/env node
/* Compiles tokens/tokens.json (Tokens Studio format) into src/styles/tokens.css using the shared theme engine. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokensToCss } from '../src/theme.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = tokensToCss(JSON.parse(readFileSync(join(root, 'tokens/tokens.json'), 'utf8')));
mkdirSync(join(root, 'src/styles'), { recursive: true });
writeFileSync(join(root, 'src/styles/tokens.css'), css);
console.log(`tokens.css written (${css.split('\n').length} lines)`);
