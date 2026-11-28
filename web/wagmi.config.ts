import { defineConfig } from '@wagmi/cli'
import { foundry } from '@wagmi/cli/plugins'

export default defineConfig({
  out: 'src/generated.ts',
  contracts: [],
  plugins: [
    foundry({
      project: '../contracts',
      deployments: {
        ConsentToken: {
          11155111: '0x1e69794e742D031a1536c7d037bd303aA28DD510',
        },
        SummoningPass: {
          11155111: '0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae',
        },
      },
      include: [
        'ConsentToken.sol/**',
        'SummoningPass.sol/**',
      ],
    }),
  ],
})
