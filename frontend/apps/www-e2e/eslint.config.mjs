import pluginCypress from 'eslint-plugin-cypress';
import baseConfig from '../../eslint.config.mjs';

export default [
  pluginCypress.configs.recommended,
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.js'],
    rules: {
      // Chai `expect(x).to.equal(y)` is an expression statement.
      '@typescript-eslint/no-unused-expressions': 'off',
      // Specs use non-null after explicit existence checks.
      '@typescript-eslint/no-non-null-assertion': 'off',
      // Short settle waits are intentional in geometry / drag specs.
      'cypress/no-unnecessary-waiting': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
];
