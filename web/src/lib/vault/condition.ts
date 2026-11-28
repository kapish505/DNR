import { keccak256, toBytes, getAddress } from 'viem'

/**
 * The one decryption rule for every vault:
 *   SummoningPass.hasValidPass(<requester>, <consentTokenId>, keccak256(<scope>)) == true
 *
 * It is attached when memories are sealed (while the owner is alive, before any pass
 * exists) in Kavach's ACCESS_CONDITIONS mode, which sets the vault owner to the zero
 * address: nobody can bypass or change the rule afterwards.
 */

export const VAULT_CHAIN = 'Sepolia'
export const VAULT_AGGREGATOR = '([1])'

export interface KavachCondition {
  id: number
  chain: string
  method: string
  standardContractType: 'Custom'
  contractAddress: string
  returnValueTest: { comparator: '=='; value: string }
  parameters: string[]
  inputArrayType: string[]
  outputType: 'bool'
}

export const scopeHash = (scope: string) => keccak256(toBytes(scope))

export function buildVaultCondition(
  summoningPass: string,
  consentTokenId: string,
  scope: string
): KavachCondition {
  return {
    id: 1,
    chain: VAULT_CHAIN,
    method: 'hasValidPass',
    standardContractType: 'Custom',
    contractAddress: getAddress(summoningPass),
    returnValueTest: { comparator: '==', value: 'true' },
    parameters: [':userAddress', consentTokenId, scopeHash(scope)],
    inputArrayType: ['address', 'uint256', 'bytes32'],
    outputType: 'bool',
  }
}

interface StoredConditions {
  owner?: string
  aggregator?: string
  conditions?: Array<Record<string, unknown>>
}

/**
 * True only if a vault's stored rule is exactly ours: one condition, the expected
 * contract, method, arguments and return test, and no owner who could bypass it.
 */
export function storedConditionsMatch(
  stored: StoredConditions | undefined,
  summoningPass: string,
  consentTokenId: string,
  scope: string
): boolean {
  if (!stored) return false
  if ((stored.owner || '').toLowerCase() !== '0x0000000000000000000000000000000000000000') return false
  if ((stored.aggregator || '').replace(/[()\s]/g, '') !== '[1]') return false
  if (!Array.isArray(stored.conditions) || stored.conditions.length !== 1) return false

  const expected = buildVaultCondition(summoningPass, consentTokenId, scope)
  const c = stored.conditions[0] as Record<string, any>
  return (
    String(c.chain).toLowerCase() === expected.chain.toLowerCase() &&
    c.method === expected.method &&
    c.standardContractType === expected.standardContractType &&
    String(c.contractAddress).toLowerCase() === expected.contractAddress.toLowerCase() &&
    c.returnValueTest?.comparator === '==' &&
    String(c.returnValueTest?.value) === 'true' &&
    c.outputType === 'bool' &&
    JSON.stringify(c.inputArrayType) === JSON.stringify(expected.inputArrayType) &&
    Array.isArray(c.parameters) &&
    c.parameters.length === 3 &&
    c.parameters[0] === ':userAddress' &&
    String(c.parameters[1]) === consentTokenId &&
    String(c.parameters[2]).toLowerCase() === expected.parameters[2].toLowerCase()
  )
}

/**
 * Spec 11: the rule for a token's sealed private rules:
 *   ConsentToken.canReadRules(<consentTokenId>, <requester>) == true   (the owner or an heir)
 */
export function buildRulesCondition(consentToken: string, consentTokenId: string): KavachCondition {
  return {
    id: 1,
    chain: VAULT_CHAIN,
    method: 'canReadRules',
    standardContractType: 'Custom',
    contractAddress: getAddress(consentToken),
    returnValueTest: { comparator: '==', value: 'true' },
    parameters: [consentTokenId, ':userAddress'],
    inputArrayType: ['uint256', 'address'],
    outputType: 'bool',
  }
}

/** True only if the stored rule is exactly buildRulesCondition for this token, with no owner */
export function storedRulesConditionMatch(stored: StoredConditions | undefined, consentToken: string, consentTokenId: string): boolean {
  if (!stored) return false
  if ((stored.owner || '').toLowerCase() !== '0x0000000000000000000000000000000000000000') return false
  if ((stored.aggregator || '').replace(/[()\s]/g, '') !== '[1]') return false
  if (!Array.isArray(stored.conditions) || stored.conditions.length !== 1) return false
  const expected = buildRulesCondition(consentToken, consentTokenId)
  const c = stored.conditions[0] as Record<string, any>
  return (
    String(c.chain).toLowerCase() === expected.chain.toLowerCase() &&
    c.method === expected.method &&
    c.standardContractType === expected.standardContractType &&
    String(c.contractAddress).toLowerCase() === expected.contractAddress.toLowerCase() &&
    c.returnValueTest?.comparator === '==' &&
    String(c.returnValueTest?.value) === 'true' &&
    c.outputType === 'bool' &&
    JSON.stringify(c.inputArrayType) === JSON.stringify(expected.inputArrayType) &&
    Array.isArray(c.parameters) &&
    c.parameters.length === 2 &&
    String(c.parameters[0]) === consentTokenId &&
    c.parameters[1] === ':userAddress'
  )
}
