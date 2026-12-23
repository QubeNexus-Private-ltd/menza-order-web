import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const possibleSrcDirs = [
  path.resolve(__dirname, '../../MenzaOrderAPP/src/shared'),
  path.resolve('F:/MenzaOrderAPP/src/shared'),
];
const sourceSharedDir = possibleSrcDirs.find((d) => fs.existsSync(d)) || possibleSrcDirs[0];
const localSharedDir = path.resolve(__dirname, '../shared');

function copyFolderSync(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyFolderSync(srcPath, destPath);
    } else {
      let shouldCopy = true;
      if (fs.existsSync(destPath)) {
        const srcStat = fs.statSync(srcPath);
        const destStat = fs.statSync(destPath);
        if (srcStat.mtimeMs <= destStat.mtimeMs) {
          shouldCopy = false;
        }
      }
      if (shouldCopy) {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

if (fs.existsSync(sourceSharedDir)) {
  console.log('[sync-shared] Syncing shared marketplace logic from MenzaOrderAPP/src/shared -> ./shared...');
  copyFolderSync(sourceSharedDir, localSharedDir);
  console.log('[sync-shared] Sync completed successfully.');
} else {
  console.log('[sync-shared] Standalone environment detected, using bundled ./shared directory.');
}
