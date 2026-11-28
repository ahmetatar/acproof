/** Exit codes shared by every command. */
export const EXIT = Object.freeze({
  OK: 0,
  /** The work is not finished, or a check failed. The agent can fix it. */
  NOT_DONE: 1,
  /** Only a human can move this on (approve a spec, sign off a manual check). */
  NEEDS_HUMAN: 2,
  USAGE: 64,
});

/** An error with a message meant for the user, and the exit code to end with. */
export class FwError extends Error {
  constructor(message, code = EXIT.NOT_DONE) {
    super(message);
    this.name = 'FwError';
    this.code = code;
  }
}

export class UsageError extends FwError {
  constructor(message) {
    super(message, EXIT.USAGE);
    this.name = 'UsageError';
  }
}
