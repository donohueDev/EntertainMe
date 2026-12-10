module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  // Manual scripts that print live API responses, not tests. Run them with ts-node.
  testPathIgnorePatterns: ['/node_modules/', '/tests/(cron|jaki|rawg|tenrai|tmdb)_test\.ts$'],
  testMatch: ['**/*.test.ts', '**/*_test.ts'],
  transform: {
    '^.+\\.tsx?$': 'ts-jest'
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts']
};
