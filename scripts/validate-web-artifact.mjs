#!/usr/bin/env node
import { validateArtifact } from '@vacation/artifact';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: validate-web-artifact.mjs <directory>');
const summary = await validateArtifact(directory);
console.log(`Validated ${summary.files} files (${summary.bytes} bytes).`);
