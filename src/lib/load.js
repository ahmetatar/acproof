import { FwError, UsageError } from './errors.js';
import { parsePlan, validatePlan } from './plan.js';
import { lintSpec, parseSpec } from './spec.js';

/** The project's plan, or null when there is no PLAN.md or it lists no features. Throws on an invalid plan. */
export function loadPlan(project) {
  const text = project.read(project.planPath);
  if (text == null) return null;
  const plan = parsePlan(text);
  if (plan.features.length === 0) return null;
  const errors = validatePlan(plan);
  if (errors.length) throw new FwError(`${project.planPath} is invalid (fw plan shows why):\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  return plan;
}

export function loadSpec(project, id) {
  const rel = project.feature(id).spec;
  const text = project.read(rel);
  if (text == null) throw new FwError(`no spec for ${id} (${rel}). Create it with: fw new ${id}`);
  return { text, spec: parseSpec(text) };
}

/** Lint problems of a feature's spec. */
export function specErrors(project, id, spec) {
  return lintSpec(spec, { id, hasReferences: project.exists(project.referencesPath) });
}

/** Throws unless the feature's spec lints clean. */
export function requireCleanSpec(project, id, spec) {
  const errors = specErrors(project, id, spec);
  if (errors.length) {
    throw new FwError(`${project.feature(id).spec} has problems:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  }
}

export function requireFeatureId(positionals, usage) {
  const id = positionals[0];
  if (!id) throw new UsageError(`a feature id is needed. Usage: ${usage}`);
  return id;
}
