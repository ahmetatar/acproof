// A test extension: needs alpha, adds `fw beta`, whose `fw beta approve` only a human runs.
export const api = 1;

export default (sdk) => ({
  name: 'beta',
  summary: 'the beta test extension',
  requires: ['alpha'],
  commands: [{
    name: 'beta',
    summary: 'The beta command',
    usage: 'fw beta [<word>]',
    description: [],
    options: {},
    run({ positionals }) {
      sdk.print(`beta ${positionals.join(' ')}`.trim());
      return sdk.EXIT.OK;
    },
  }],
  humanCommands: ['beta approve'],
});
