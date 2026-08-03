import next from 'eslint-config-next'

/**
 * Config ESLint (flat) do frontend Next.js. O `eslint-config-next` 16 já
 * exporta um flat array nativo — sem FlatCompat.
 */
const eslintConfig = [
  ...next,
  {
    rules: {
      // Regra nova e agressiva do React 19: sinaliza padrões idiomáticos como
      // guarda de hidratação (`setMounted(true)`), reset de UI ao trocar de
      // rota e leitura de localStorage no mount. Mantemos como aviso, não erro.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    ignores: [
      '.next/**',
      '.next-e2e/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
      'node_modules/**',
      'api/**',
      'next-env.d.ts',
    ],
  },
]

export default eslintConfig
