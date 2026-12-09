import next from '@baalvion/eslint-config/next';

export default [
  ...next,
  {
    // Screens from the earlier product, which now redirect. Cosmetic rules are off until they are removed.
    files: [
      'src/app/{admin,dashboard,campaigns,onboarding,pricing}/**',
      'src/components/{ai,landing,payments,profile}/**',
      'src/components/ui/cards/**',
      'src/emails/**',
    ],
    rules: { 'react/no-unescaped-entities': 'off', 'no-promise-executor-return': 'off' },
  },
  { files: ['_verify.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
];
