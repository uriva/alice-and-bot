export type ErrorReporter = (eventName: string) => void;

const state: { report: ErrorReporter } = { report: () => {} };

export const setErrorReporter = (report: ErrorReporter): void => {
  state.report = report;
};

export const reportError = (eventName: string): void => state.report(eventName);
