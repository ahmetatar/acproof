// A test extension: notes for the evaluator, and a setup step.
export const api = 1;

export default () => ({
  name: 'alpha',
  summary: 'the alpha test extension',
  notes: { evaluator: 'Alpha: check the alpha thing.' },
  onAdd: () => ['alpha set up'],
});
