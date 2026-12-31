// Dev only: the Chrome that the tools use. CHROME=/path/to/chrome names another one.
import fs from 'node:fs';

export const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!fs.existsSync(CHROME)) {
  console.error(`This tool needs Google Chrome, and there is none at ${CHROME}. Set CHROME to where yours is.`);
  process.exit(1);
}
