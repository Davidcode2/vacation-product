import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const textExtensions = new Set(['.html', '.css', '.js', '.json', '.xml', '.txt', '.svg', '.map', '.md']);
const secretPatterns = [
  /MOLLIE_API_KEY\s*[:=]/i,
  /RESEND_API_KEY\s*[:=]/i,
  /OPENAI_API_KEY\s*[:=]/i,
  /client_secret\s*[:=]/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:test|live)_\w{20,}\b/
];

export interface ArtifactValidation {files: number; bytes: number;}

export async function validateArtifact(directory: string, limits: {maxFiles?: number; maxBytes?: number} = {}): Promise<ArtifactValidation> {
  const root = path.resolve(directory);
  const rootInfo = await lstat(root);
  if (!rootInfo.isDirectory()) throw new Error('artifact path must be a directory');
  const entry = await lstat(path.join(root, 'index.html')).catch(() => undefined);
  if (!entry?.isFile()) throw new Error('artifact must contain index.html');
  const summary = {files: 0, bytes: 0};
  await walk(root, root, summary, {maxFiles: limits.maxFiles ?? 10_000, maxBytes: limits.maxBytes ?? 100 * 1024 * 1024});
  return summary;
}

async function walk(root: string, directory: string, summary: ArtifactValidation, limits: {maxFiles: number; maxBytes: number}) {
  for (const item of await readdir(directory, {withFileTypes: true})) {
    const fullPath = path.join(directory, item.name);
    const info = await lstat(fullPath);
    if (info.isSymbolicLink()) throw new Error(`symlink is not allowed: ${path.relative(root, fullPath)}`);
    if (info.isDirectory()) { await walk(root, fullPath, summary, limits); continue; }
    if (!info.isFile()) throw new Error(`unsupported artifact entry: ${path.relative(root, fullPath)}`);
    summary.files += 1;
    summary.bytes += info.size;
    if (summary.files > limits.maxFiles || summary.bytes > limits.maxBytes) throw new Error('artifact exceeds configured limits');
    if (textExtensions.has(path.extname(item.name).toLowerCase()) && info.size <= 5 * 1024 * 1024) {
      const contents = await readFile(fullPath, 'utf8');
      for (const pattern of secretPatterns) if (pattern.test(contents)) throw new Error(`possible secret in ${path.relative(root, fullPath)}`);
    }
  }
}
