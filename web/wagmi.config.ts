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
          11155111: '0xD16844671A58F1c9324E30C2B2d3a9C4000f1E57',
        },
        SummoningPass: {
          11155111: '0xEcCcECbAa16938e2576B0593fb74abBeeB58082C',
        },
      },
      include: [
        'ConsentToken.sol/**',
        'SummoningPass.sol/**',
      ],
    }),
  ],
})
