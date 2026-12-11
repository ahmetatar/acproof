import * as tmd from '../../vendor/typed-markdown/typed-markdown.mjs';
import { TARGETS } from './design.js';
import { STATES } from './state.js';

/**
 * The format of the workflow's Markdown files, as typed-markdown schemas (vendor/typed-markdown):
 *   plan      <featuresDir>/PLAN.md          the intent and the features, with their dependencies
 *   spec      <featuresDir>/<id>/spec.md     a feature's goal, scope, contracts and acceptance criteria
 *   tasks     <featuresDir>/<id>/tasks.md    the agent's checklist, each task covering ACs of the spec next to it
 *   progress  <featuresDir>/<id>/progress.md the agent's notes between sessions, one entry per session
 *   design    <design>/DESIGN.md             the design system's intent, outputs, contrast pairs and raw-value rules
 *
 * typed-markdown reads them: every part of a structured region either maps to a field or is an error with a line, a
 * column and a fix. A schema's checks hold the rules within one entry (acProblems: a non-manual AC has its tests);
 * the rules that need the project or more than one entry (e2e needs REFERENCES.md, a plan has no cycle) are fw's.
 */

/** The kinds of acceptance criteria. Every kind but `manual` has a test fw runs. */
export const AC_TYPES = ['e2e', 'integration', 'unit', 'manual'];

/** A feature id: lowercase letters, digits and dashes. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** The kinds of document, in the order `fw card` lists them. */
export const KINDS = ['plan', 'spec', 'tasks', 'progress', 'design'];

/** A feature id in a heading or a reference. */
const FEATURE_ID = { pattern: ID_PATTERN, example: 'orders' };
/** An acceptance criterion's id. */
const AC_ID = { pattern: /^AC-\d+$/, example: 'AC-01' };

/**
 * The rules within one acceptance criterion, run by typed-markdown on an AC that read without errors.
 * @param {{ id: string, Type: string, Tests?: string[], Run?: string, body: Array<[string, unknown]> }} ac
 * @returns {string[]}
 */
export function acProblems(ac) {
  const problems = [];
  for (const step of ['Given', 'When', 'Then']) {
    if (!ac.body.some(([keyword]) => keyword === step)) problems.push(`missing a **${step}** step`);
  }
  if (ac.Type === 'manual') return problems;
  if (!ac.Tests) problems.push('a test fw runs needs **Tests:** with its test file(s) (or Type `manual`)');
  if (!ac.Run) problems.push('a test fw runs needs **Run:** with the command that runs only this AC\'s tests');
  else for (const t of ac.Tests ?? []) if (!ac.Run.includes(t)) problems.push(`**Run:** must name its test file \`${t}\``);
  return problems;
}

let built = null;

/**
 * The schema of each kind, built once.
 * @returns {Record<string, any>} kind → a typed-markdown doc() schema
 */
export function schemas() {
  if (built) return built;
  const { doc, sections, section, heading, repeat, fields, inline, token, refs, oneOf, command, path, paths, text, prose, steps, checklist, table } = tmd;
  built = {
    plan: doc({
      title: text({ example: 'Plan' }),
      sections: sections({
        Intent: prose({ example: 'A small HTTP API for our shop\'s orders: look an order up by its id, and create new orders.' }),
        Features: repeat(
          section({
            heading: heading(3, { id: token(FEATURE_ID), title: text({ example: 'Look up an order' }) }),
            fields: fields({ Depends: refs('plan', { example: ['orders'] }) }).optional(),
            body: prose({ example: 'GET /orders/:id returns the order, 404 for an unknown id.' }),
            example: {
              id: 'create-order',
              title: 'Create an order',
              Depends: ['orders'],
              body: 'POST /orders validates the body, stores the order and returns it with its new id.',
            },
          }),
        ),
      }),
    }),
    spec: doc({
      title: text({ example: 'Look up an order' }),
      sections: sections({
        Goal: prose({ example: 'The shop front shows an order to its customer. The plan\'s scope: GET /orders/:id returns the order.' }),
        Scope: fields({ In: text({ example: 'GET /orders/:id' }), Out: text({ example: 'listing and searching orders' }) }),
        Contracts: prose({ example: '- `GET /orders/:id` → 200 with the order as JSON, 404 with `{ "error": "order not found" }`.' }),
        'Edge cases and errors': prose({ example: '- An id that is not a number: 404, same error.' }),
        'Stop and ask': prose({ example: '—' }),
        'Acceptance criteria': repeat(
          section({
            heading: heading(3, { id: token(AC_ID), title: text({ example: 'A known order is returned' }) }),
            fields: fields({
              Type: oneOf(AC_TYPES),
              Tests: paths({ example: ['tests/orders/find.test.js'] }).optional(),
              Run: command({ example: 'node --test tests/orders/find.test.js' }).optional(),
            }),
            body: steps(['Given', 'When', 'Then', 'And']),
            check: acProblems,
            example: {
              id: 'AC-01',
              title: 'A known order is returned',
              Type: 'integration',
              Tests: ['tests/orders/find.test.js'],
              Run: 'node --test tests/orders/find.test.js',
              body: [
                ['Given', 'the API holds order 1001'],
                ['When', 'a client sends GET /orders/1001'],
                ['Then', 'the response is 200 with order 1001 as JSON'],
              ],
            },
          }),
          { min: 1 },
        ),
      }),
    }),
    tasks: doc({
      title: text({ example: 'Tasks' }),
      intro: text({ example: 'The agent\'s plan for building the feature, in order. Done is decided by the ACs in spec.md.' }),
      body: checklist(
        { id: token({ pattern: /^T-\d+$/, example: 'T-01' }), title: text({ example: 'Return a known order' }) },
        { fields: fields({ Covers: refs('spec', { field: 'Acceptance criteria', scope: 'directory', example: ['AC-01'] }) }).optional() },
      ).optional(),
    }),
    progress: doc({
      title: text({ example: 'Progress' }),
      intro: text({ example: 'The agent\'s notes between sessions, newest last. Never change an earlier entry.' }),
      body: repeat(
        section({
          heading: heading(2, { at: text({ pattern: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, example: '2026-12-11 14:05' }) }),
          fields: fields({
            Did: text(),
            State: inline({ status: oneOf(STATES), note: text().optional() }),
            Next: text().none(),
            'Blocked on': text().none(),
            Shortcuts: text().none(),
          }),
          example: {
            at: '2026-12-11 14:05',
            Did: 'Wrote the order lookup; commit 43997f9.',
            State: { status: 'unevaluated', note: 'the tests pass; the evaluator has not judged yet' },
            Next: 'Start the evaluator with "Evaluate orders".',
            'Blocked on': null,
            Shortcuts: null,
          },
        }),
      ),
    }),
    design: doc({
      title: text({ example: 'Design system' }),
      sections: sections({
        Intent: prose({ example: 'Calm and readable for shop staff; WCAG AA; light and dark mode.' }),
        Outputs: fields(Object.fromEntries(Object.keys(TARGETS).map((t) => [t, path({ example: t === 'css' ? 'web/src/design' : 'App/Design' }).optional()]))),
        Contrast: table({
          Text: token({ example: 'color.text.primary' }),
          Surface: token({ example: 'color.surface.base' }),
          Min: token({ pattern: /^\d+(?:\.\d+)?$/, example: '4.5' }),
        }),
        Forbidden: table({
          Files: token({ example: '**/*.css' }),
          Pattern: token({ example: '#[0-9a-fA-F]{3,8}\\b' }),
          Why: text({ example: 'a raw color: use var(--color-…)' }),
        }),
        Allowed: table({ Files: token({ example: 'vendor/**' }), Why: text({ example: 'third-party code' }) }),
      }),
    }),
  };
  return built;
}

/**
 * The typed-markdown project config for a project: which files are which kind. Cross-document checks (a plan
 * dependency names a feature, a task covers an AC of its spec) need it.
 * @param {import('./project.js').Project} project
 * @returns {{ kinds: Record<string, { match: string, schema: any }> }}
 */
export function tmdConfig(project) {
  const s = schemas();
  const dir = project.featuresDir;
  const kinds = {
    plan: { match: project.planPath, schema: s.plan },
    spec: { match: `${dir}/*/spec.md`, schema: s.spec },
    tasks: { match: `${dir}/*/tasks.md`, schema: s.tasks },
    progress: { match: `${dir}/*/progress.md`, schema: s.progress },
  };
  if (project.designDir) kinds.design = { match: `${project.designDir}/DESIGN.md`, schema: s.design };
  return { kinds };
}

/**
 * The format card of a kind: its structure, rules and an example, for the agent to read before it writes one.
 * @param {string} kind one of KINDS
 * @returns {string} Markdown
 */
export function formatCard(kind) {
  return tmd.card(schemas()[kind], { name: kind });
}

export { tmd };
