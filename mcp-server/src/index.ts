#!/usr/bin/env node
/**
 * DNR MCP Server
 * Exposes tools for AI applications to check consent, verify passes, and fetch memories
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { createPublicClient, http, Address } from 'viem'
import { sepolia } from 'viem/chains'
import 'dotenv/config'

// Import generated ABIs
import { consentTokenAbi, summoningPassAbi } from './generated/abis.js'
import { readVault, VaultError } from './vault.js'
import { verifyPqConsent } from './pq.js'

// Environment validation
const envSchema = z.object({
  RPC_URL: z.string().url().default('https://ethereum-sepolia-rpc.publicnode.com'),
  // Defaults are the live DNR deployment on Ethereum Sepolia, so `npx` works with no setup
  CONSENT_TOKEN_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/)
    .default('0x1e69794e742D031a1536c7d037bd303aA28DD510'),
  SUMMONING_PASS_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/)
    .default('0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae'),
  VAULTGATE_URL: z.string().url().optional(),
  // Spec 15: event history (must serve old logs) and the post-quantum anchor schema on EAS
  LOGS_RPC_URL: z.string().url().default('https://sepolia.gateway.tenderly.co'),
  EAS_ADDRESS: z.string().regex(/^0x[a-fA-F0-9]{40}$/).default('0xC2679fBD37d54388Ce493F1DB75320D236e1815e'),
  PQ_SCHEMA: z.string().regex(/^0x[a-fA-F0-9]{64}$/).default('0x962f2621dc905df66030d4fc46ba3bb82050dc6cdf010f594409a5db437ac8be'),
  DEPLOY_BLOCK: z.coerce.bigint().default(12220796n),
  GRANTEE_PRIVATE_KEY: z.string().regex(/^0x[a-fA-F0-9]{64}$/).optional(),
})

let env: z.infer<typeof envSchema>
try {
  env = envSchema.parse(process.env)
} catch (error) {
  console.error('❌ Environment validation failed:', error)
  process.exit(1)
}

// Viem client
const publicClient = createPublicClient({
  chain: sepolia,
  transport: http(env.RPC_URL),
})

// Enums matching Solidity
enum Audience {
  FAMILY_ONLY = 0,
  ANYONE = 1,
  DO_NOT_RESURRECT = 2,
}

enum Purpose {
  PRIVATE = 0,
  COMMERCIAL = 1,
}

enum State {
  ALIVE = 0,
  DECEASED = 1,
}

// Tool input schemas
const checkConsentInput = z.object({
  tokenId: z.string().regex(/^\d+$/).describe('Consent token ID'),
  purpose: z.enum(['private', 'commercial']).describe('Requested purpose'),
  scope: z.string().optional().describe('Optional: check if specific scope is allowed'),
  audience: z.enum(['family_only', 'anyone']).optional().describe('Optional: requested audience'),
})

const verifyPassInput = z.object({
  passId: z.string().regex(/^\d+$/).describe('Summoning pass ID'),
})

const fetchMemoriesInput = z.object({
  passId: z.string().regex(/^\d+$/).describe('Summoning pass ID'),
  scope: z.string().min(1).describe('Scope to fetch (e.g., "text", "voice", "likeness")'),
})

const exportRulesInput = z.object({
  tokenId: z.string().regex(/^\d+$/).describe('Consent token ID'),
})

/**
 * Spec 8: an ALIVE token may have an open death claim (heirs attested, waiting for a registrar's
 * proof and the challenge window). Tell the AI app that, rather than a plain "still alive".
 */
async function aliveReason(tokenId: bigint): Promise<string> {
  try {
    const proof = await publicClient.readContract({
      address: env.CONSENT_TOKEN_ADDRESS as Address,
      abi: consentTokenAbi,
      functionName: 'getDeathProof',
      args: [tokenId],
    })
    const claimOpenedAt = proof[2]
    return claimOpenedAt > 0n ? 'death_claim_pending' : 'consent_token_not_deceased'
  } catch {
    // Contracts deployed before spec 8 have no getDeathProof
    return 'consent_token_not_deceased'
  }
}

// MCP Server
const server = new McpServer({
  name: 'dnr-mcp-server',
  version: '0.1.0',
})

/** Spec 11: a token with private rules stores only a commitment; its plaintext rule fields are empty defaults */
async function rulesCommitmentOf(tokenId: bigint): Promise<string | null> {
  const c = (await publicClient.readContract({
    address: env.CONSENT_TOKEN_ADDRESS as Address,
    abi: consentTokenAbi,
    functionName: 'rulesCommitment',
    args: [tokenId],
  })) as string
  return BigInt(c) === 0n ? null : c
}

const privateRulesReply = (tokenId: string, commitment: string) => ({
  content: [
    {
      type: 'text' as const,
      text: JSON.stringify({
        allowed: false,
        reason: 'private_rules',
        tokenId,
        commitment,
        message:
          'This person kept their rules private: only a commitment is on chain. Only a pass the heirs granted with a zero-knowledge proof that it fits the rules counts. Use verify_pass.',
      }),
    },
  ],
})

// Tool 1: check_consent
server.registerTool(
  'check_consent',
  {
    description:
      'Check if a consent token allows access for given purpose, scope, and audience. Returns allowed/denied with reason.',
    // The SDK and this package resolve different zod copies; the shape is valid at runtime
    inputSchema: checkConsentInput.shape as any,
  },
  async (input: z.infer<typeof checkConsentInput>) => {
    try {
      const tokenId = BigInt(input.tokenId)

      const [scopes, audienceValue, purposeValue, expiry, state] = await publicClient.readContract({
        address: env.CONSENT_TOKEN_ADDRESS as Address,
        abi: consentTokenAbi,
        functionName: 'getConsentRules',
        args: [tokenId],
      })

      // Check state
      if (state !== State.DECEASED) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                allowed: false,
                reason: state === State.ALIVE ? await aliveReason(tokenId) : 'invalid_state',
                tokenId: input.tokenId,
                state: State[state],
              }),
            },
          ],
        }
      }

      const commitment = await rulesCommitmentOf(tokenId)
      if (commitment) return privateRulesReply(input.tokenId, commitment)

      // The person refused any recreation
      if (audienceValue === Audience.DO_NOT_RESURRECT) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                allowed: false,
                reason: 'do_not_resurrect',
                tokenId: input.tokenId,
              }),
            },
          ],
        }
      }

      // Check expiry
      if (Date.now() / 1000 > Number(expiry)) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                allowed: false,
                reason: 'consent_expired',
                tokenId: input.tokenId,
                expiry: Number(expiry),
              }),
            },
          ],
        }
      }

      // Check purpose
      const requestedPurposeValue = input.purpose === 'commercial' ? Purpose.COMMERCIAL : Purpose.PRIVATE
      if (requestedPurposeValue > purposeValue) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                allowed: false,
                reason: 'purpose_exceeds_consent',
                tokenId: input.tokenId,
                consentPurpose: Purpose[purposeValue],
                requestedPurpose: input.purpose,
              }),
            },
          ],
        }
      }

      // Check audience if provided
      if (input.audience) {
        const requestedAudienceValue = input.audience === 'anyone' ? Audience.ANYONE : Audience.FAMILY_ONLY
        if (requestedAudienceValue > audienceValue) {
          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify({
                  allowed: false,
                  reason: 'audience_exceeds_consent',
                  tokenId: input.tokenId,
                  consentAudience: Audience[audienceValue],
                  requestedAudience: input.audience,
                }),
              },
            ],
          }
        }
      }

      // Check scope if provided
      if (input.scope) {
        const scopeAllowed = scopes.some(
          (s) => s.toLowerCase() === input.scope!.toLowerCase()
        )
        if (!scopeAllowed) {
          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify({
                  allowed: false,
                  reason: 'scope_not_in_consent',
                  tokenId: input.tokenId,
                  allowedScopes: scopes,
                  requestedScope: input.scope,
                }),
              },
            ],
          }
        }
      }

      // All checks passed
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              allowed: true,
              reason: 'consent_granted',
              tokenId: input.tokenId,
              scopes: scopes,
              audience: Audience[audienceValue],
              purpose: Purpose[purposeValue],
              expiry: Number(expiry),
            }),
          },
        ],
      }
    } catch (error) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              allowed: false,
              reason: 'rpc_error',
              error: error instanceof Error ? error.message : String(error),
            }),
          },
        ],
        isError: true,
      }
    }
  }
)

// Tool 2: verify_pass
server.registerTool(
  'verify_pass',
  {
    description:
      'Verify if a summoning pass is valid. Returns valid status, reason, scopes, audience, purpose, expiry.',
    // The SDK and this package resolve different zod copies; the shape is valid at runtime
    inputSchema: verifyPassInput.shape as any,
  },
  async (input: z.infer<typeof verifyPassInput>) => {
    try {
      const passId = BigInt(input.passId)

      // Check isValid
      const isValid = await publicClient.readContract({
        address: env.SUMMONING_PASS_ADDRESS as Address,
        abi: summoningPassAbi,
        functionName: 'isValid',
        args: [passId],
      })

      // Get pass details
      const [consentTokenId, grantee, expiry, scopes, revoked] = await publicClient.readContract({
        address: env.SUMMONING_PASS_ADDRESS as Address,
        abi: summoningPassAbi,
        functionName: 'getPassDetails',
        args: [passId],
      })

      // Get consent rules for additional info
      const [, audienceValue, purposeValue] = await publicClient.readContract({
        address: env.CONSENT_TOKEN_ADDRESS as Address,
        abi: consentTokenAbi,
        functionName: 'getConsentRules',
        args: [consentTokenId],
      })

      if (!isValid) {
        // Determine specific reason
        let reason = 'unknown'
        if (grantee === '0x0000000000000000000000000000000000000000') {
          reason = 'nonexistent'
        } else if (revoked) {
          reason = 'revoked'
        } else if (Date.now() / 1000 > Number(expiry)) {
          reason = 'expired'
        } else {
          // Check if consent token is still DECEASED
          const [, , , , state] = await publicClient.readContract({
            address: env.CONSENT_TOKEN_ADDRESS as Address,
            abi: consentTokenAbi,
            functionName: 'getConsentRules',
            args: [consentTokenId],
          })
          if (state !== State.DECEASED) {
            reason = 'consent_not_deceased'
          }
        }

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                valid: false,
                reason,
                passId: input.passId,
                grantee: grantee !== '0x0000000000000000000000000000000000000000' ? grantee : null,
                expiry: grantee !== '0x0000000000000000000000000000000000000000' ? Number(expiry) : null,
              }),
            },
          ],
        }
      }

      // Valid pass
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              valid: true,
              reason: 'pass_valid',
              passId: input.passId,
              consentTokenId: consentTokenId.toString(),
              grantee,
              expiry: Number(expiry),
              scopes: scopes,
              audience: Audience[audienceValue],
              purpose: Purpose[purposeValue],
            }),
          },
        ],
      }
    } catch (error) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              valid: false,
              reason: 'rpc_error',
              error: error instanceof Error ? error.message : String(error),
            }),
          },
        ],
        isError: true,
      }
    }
  }
)

// Tool 3: fetch_memories (vault gate + Lighthouse Kavach, decrypted locally)
server.registerTool(
  'fetch_memories',
  {
    description:
      'Fetch decrypted memories for a valid summoning pass. Signs vault nonce as grantee and returns memories filtered by scope.',
    // The SDK and this package resolve different zod copies; the shape is valid at runtime
    inputSchema: fetchMemoriesInput.shape as any,
  },
  async (input: z.infer<typeof fetchMemoriesInput>) => {
    // This requires VaultGate API integration and grantee private key
    if (!env.VAULTGATE_URL || !env.GRANTEE_PRIVATE_KEY) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              success: false,
              error: 'VaultGate not configured (VAULTGATE_URL or GRANTEE_PRIVATE_KEY missing)',
            }),
          },
        ],
        isError: true,
      }
    }

    try {
      const passId = BigInt(input.passId)

      // 1. Verify pass is valid on-chain
      const isValid = await publicClient.readContract({
        address: env.SUMMONING_PASS_ADDRESS as Address,
        abi: summoningPassAbi,
        functionName: 'isValid',
        args: [passId],
      })

      if (!isValid) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                error: 'summoning_pass_invalid',
                passId: input.passId,
              }),
            },
          ],
          isError: true,
        }
      }

      // 2. Get pass details to verify scope
      const [consentTokenId, grantee, , scopes] = await publicClient.readContract({
        address: env.SUMMONING_PASS_ADDRESS as Address,
        abi: summoningPassAbi,
        functionName: 'getPassDetails',
        args: [passId],
      })

      // Check if requested scope is in the pass
      const scopeAllowed = scopes.some(
        (s) => s.toLowerCase() === input.scope.toLowerCase()
      )
      if (!scopeAllowed) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                error: 'scope_not_allowed',
                passId: input.passId,
                requestedScope: input.scope,
                allowedScopes: scopes,
              }),
            },
          ],
          isError: true,
        }
      }

      // 3. Read the vault as the grantee: gate checks, then Kavach checks hasValidPass on-chain
      const { privateKeyToAccount } = await import('viem/accounts')
      const granteeAccount = privateKeyToAccount(env.GRANTEE_PRIVATE_KEY as `0x${string}`)
      if (granteeAccount.address.toLowerCase() !== grantee.toLowerCase()) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                error: 'grantee_mismatch',
                expectedGrantee: grantee,
                actualGrantee: granteeAccount.address,
              }),
            },
          ],
          isError: true,
        }
      }

      try {
        const vault = await readVault({
          vaultGateUrl: env.VAULTGATE_URL,
          passId: input.passId,
          scope: input.scope,
          grantee: granteeAccount,
        })
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                success: true,
                passId: input.passId,
                scope: input.scope,
                consentTokenId: consentTokenId.toString(),
                vaultId: vault.vaultId,
                data: vault.text,
              }),
            },
          ],
        }
      } catch (vaultError) {
        const code = vaultError instanceof VaultError ? vaultError.code : 'vault_error'
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                error: code,
                message: vaultError instanceof Error ? vaultError.message : String(vaultError),
              }),
            },
          ],
          isError: true,
        }
      }
    } catch (error) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              success: false,
              error: 'fetch_memories_error',
              message: error instanceof Error ? error.message : String(error),
            }),
          },
        ],
        isError: true,
      }
    }
  }
)

// Tool 4: export_rules_odrl
server.registerTool(
  'export_rules_odrl',
  {
    description:
      'Export consent rules in ODRL (Open Digital Rights Language) format for interoperability.',
    // The SDK and this package resolve different zod copies; the shape is valid at runtime
    inputSchema: exportRulesInput.shape as any,
  },
  async (input: z.infer<typeof exportRulesInput>) => {
    try {
      const tokenId = BigInt(input.tokenId)

      const [scopes, audienceValue, purposeValue, expiry, state] = await publicClient.readContract({
        address: env.CONSENT_TOKEN_ADDRESS as Address,
        abi: consentTokenAbi,
        functionName: 'getConsentRules',
        args: [tokenId],
      })

      const commitment = await rulesCommitmentOf(tokenId)
      if (commitment) return privateRulesReply(input.tokenId, commitment)

      const base = {
        '@context': 'http://www.w3.org/ns/odrl.jsonld',
        '@type': 'Set',
        uid: `urn:dnr:consent:${input.tokenId}`,
        profile: 'http://example.com/odrl:profile:dnr',
      }

      // Do Not Resurrect: every scope is prohibited, with no conditions
      if (audienceValue === Audience.DO_NOT_RESURRECT) {
        const prohibitionPolicy = {
          ...base,
          prohibition: [
            {
              target: `urn:dnr:person:${input.tokenId}`,
              action: scopes.map((scope) => ({ 'rdf:value': `http://example.com/actions/${scope}` })),
            },
          ],
        }
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(prohibitionPolicy, null, 2) }],
        }
      }

      // ODRL Policy structure
      const odrlPolicy = {
        '@context': 'http://www.w3.org/ns/odrl.jsonld',
        '@type': 'Set',
        uid: `urn:dnr:consent:${input.tokenId}`,
        profile: 'http://example.com/odrl:profile:dnr',
        permission: [
          {
            target: `urn:dnr:person:${input.tokenId}`,
            action: scopes.map((scope) => ({
              'rdf:value': `http://example.com/actions/${scope}`,
              refinement: [
                {
                  leftOperand: 'purpose',
                  operator: 'eq',
                  rightOperand: Purpose[purposeValue].toLowerCase(),
                },
                {
                  leftOperand: 'audience',
                  operator: 'eq',
                  rightOperand: Audience[audienceValue].toLowerCase().replace(/_/g, '-'),
                },
              ],
            })),
            constraint: [
              {
                leftOperand: 'dateTime',
                operator: 'lteq',
                rightOperand: new Date(Number(expiry) * 1000).toISOString(),
              },
              {
                leftOperand: 'consentState',
                operator: 'eq',
                rightOperand: State[state].toLowerCase(),
              },
            ],
          },
        ],
      }

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(odrlPolicy, null, 2),
          },
        ],
      }
    } catch (error) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              error: 'Failed to export ODRL',
              message: error instanceof Error ? error.message : String(error),
            }),
          },
        ],
        isError: true,
      }
    }
  }
)

// Start server

// Tool 5: verify_pq_consent (spec 15)
const verifyPqInput = z.object({ tokenId: z.string().regex(/^\d+$/).describe('Consent token ID') })

server.registerTool(
  'verify_pq_consent',
  {
    description:
      "Check a consent record's post-quantum (ML-DSA-65) signature: signed by the record's owner, anchored on EAS, and still matching the rules on chain.",
    inputSchema: verifyPqInput.shape as any,
  },
  async (input: z.infer<typeof verifyPqInput>) => {
    try {
      const result = await verifyPqConsent(
        {
          rpc: publicClient as any,
          logsRpcUrl: env.LOGS_RPC_URL,
          consentToken: env.CONSENT_TOKEN_ADDRESS as Address,
          eas: env.EAS_ADDRESS as Address,
          pqSchema: env.PQ_SCHEMA as `0x${string}`,
          fromBlock: env.DEPLOY_BLOCK,
          vaultGateUrl: env.VAULTGATE_URL,
        },
        BigInt(input.tokenId)
      )
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] }
    } catch (error) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ status: 'error', reason: 'rpc_error', message: error instanceof Error ? error.message : String(error) }) }],
        isError: true,
      }
    }
  }
)

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('DNR MCP Server running on stdio')
}

main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})
