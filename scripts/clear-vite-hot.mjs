import { unlink } from 'node:fs/promises';

// A completed build should use its manifest, including after an interrupted dev server.
try {
  await unlink(new URL('../public/hot', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
