// A test extension: needs alpha, adds `acproof beta`, whose `acproof beta approve` only a human runs.
export const api = 1;

export default (sdk) => ({
  name: 'beta',
  summary: 'the beta test extension',
  requires: ['alpha'],
  commands: [{
    name: 'beta',
    summary: 'The beta command',
    usage: 'acproof beta [<word>]',
    description: [],
    options: {},
    run({ positionals }) {
      sdk.print(`beta ${positionals.join(' ')}`.trim());
      return sdk.EXIT.OK;
    },
  }],
  humanCommands: ['beta approve'],
});
