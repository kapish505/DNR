#!/usr/bin/env node
/**
 * Generate TypeScript ABI exports from Foundry artifacts
 */

const { readFileSync, writeFileSync, mkdirSync } = require('fs')
const { join } = require('path')

const contractsDir = join(__dirname, '../../contracts/out')
const outputDir = join(__dirname, '../src/generated')
const outputFile = join(outputDir, 'abis.ts')

// Ensure output directory exists
mkdirSync(outputDir, { recursive: true })

const contracts = [
  { name: 'ConsentToken', file: 'ConsentToken.sol/ConsentToken.json' },
  { name: 'SummoningPass', file: 'SummoningPass.sol/SummoningPass.json' },
]

let output = '// Generated ABIs from Foundry artifacts\n'
output += '// DO NOT EDIT MANUALLY - run npm run generate-abis\n\n'

for (const contract of contracts) {
  const artifactPath = join(contractsDir, contract.file)
  const artifact = JSON.parse(readFileSync(artifactPath, 'utf-8'))
  
  const exportName = contract.name.charAt(0).toLowerCase() + contract.name.slice(1) + 'Abi'
  
  output += `export const ${exportName} = ${JSON.stringify(artifact.abi, null, 2)} as const\n\n`
}

writeFileSync(outputFile, output)
console.log(`✅ Generated ${outputFile}`)
