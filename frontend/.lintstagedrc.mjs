/** Lint-staged: ESLint product sources only (specs/tests/e2e are ESLint-ignored). */
export default {
  'apps/www/src/**/*.{ts,tsx}': eslintProductTs,
  'apps/api/src/**/*.{ts,tsx}': eslintProductTs,
};

/**
 * @param {string[]} files
 * @returns {string[]}
 */
function eslintProductTs(files) {
  const targets = files.filter((f) => !/\.(spec|test)\.[cm]?[jt]sx?$/.test(f));
  if (targets.length === 0) {
    return [];
  }
  return [
    `eslint --max-warnings=0 --no-warn-ignored ${targets.map(shellQuote).join(' ')}`,
  ];
}

/**
 * @param {string} value
 * @returns {string}
 */
function shellQuote(value) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
