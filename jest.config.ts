/*
  Two Jest projects, one per app: each one has its own ts-jest configuration, because ts-jest
  shares its compiler state inside a process (api tests need decorators, web tests do not).
  Both run as ES modules (`--experimental-vm-modules`, see the `test` script): NestJS 12 ships
  ES modules only.
*/

import type { Config } from 'jest';

const shared = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  clearMocks: true,
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
};

const config: Config = {
  collectCoverage: true,
  coverageDirectory: 'coverage',
  // Generated Prisma Client is not our code.
  coveragePathIgnorePatterns: ['/node_modules/', '/generated/'],
  // Count every source file, tested or not: an untested module must lower the coverage.
  collectCoverageFrom: [
    'apps/*/src/**/*.{ts,tsx}',
    '!**/*.{spec,test}.{ts,tsx}',
    '!**/generated/**',
    '!**/*.d.ts',
  ],
  coverageProvider: 'v8',
  // Line coverage of the API must stay at 70 % or more (cahier § 11.2); the test job fails below it.
  coverageThreshold: { './apps/api/src/': { lines: 70 } },
  projects: [
    {
      ...shared,
      displayName: 'api',
      rootDir: 'apps/api',
      testMatch: ['**/*.spec.ts'],
      // The generated Prisma Client imports its TypeScript files with a `.js` extension.
      moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
      transform: {
        '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json', useESM: true }],
      },
    },
    {
      ...shared,
      displayName: 'web',
      rootDir: 'apps/web',
      testMatch: ['**/*.test.{ts,tsx}'],
      // `@/` is the alias of the web app (apps/web/tsconfig.json, vite.config.ts).
      moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
      transform: {
        '^.+\\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json', useESM: true }],
      },
    },
  ],
};

export default config;
