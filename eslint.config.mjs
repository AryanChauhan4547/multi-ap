import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'

export default defineConfig([
  ...nextVitals,
  globalIgnores([
    '.local/**',
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'src/generated/prisma/**',
    'next-env.d.ts',
  ]),
])
