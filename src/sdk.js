import { commitHuman, hashFile, lockProblems, protectedPaths, requireSigningSetup } from './lib/approval.js';
import { EXIT, AcproofError, UsageError, bullets, print, printJson, renderTemplate, table, warn } from './lib/core.js';
import { git, updateBase, userName } from './lib/git.js';
import { recordWrites } from './lib/guard.js';
import { returnToBase } from './lib/phase.js';
import { CONFIG_FILE, loadProject } from './lib/project.js';
import { formatCard, tmd } from './lib/schemas.js';

/**
 * What acproof gives an extension: an extension is installed apart from acproof (its plugin, or its npm package), so it
 * cannot import acproof's modules. Its extension.js exports `api` and a function that takes this object and returns the
 * extension (extensions.js). Only what is here is the extension API. Adding to it keeps the API version; removing a
 * member or changing what one takes or returns is a new API version (API in extensions.js).
 */
export const sdk = Object.freeze({
  // the project
  CONFIG_FILE, loadProject,
  // output and errors
  EXIT, AcproofError, UsageError, bullets, print, printJson, table, warn,
  // files acproof writes: the hook accepts them; templates from the extension's own folder (renderTemplate(name, vars,
  // url))
  recordWrites, renderTemplate,
  // locks and the human's commits
  commitHuman, hashFile, lockProblems, protectedPaths, requireSigningSetup,
  // git; the base fast-forwarded from origin, and checked out again once a feature is done
  git, returnToBase, updateBase, userName,
  // typed Markdown: an extension's document schema (tmd), and its card
  formatCard, tmd,
});
