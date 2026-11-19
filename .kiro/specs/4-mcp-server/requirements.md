# MCP Server Requirements

## Overview

Model Context Protocol server exposing tools for AI applications to verify consent, validate summoning passes, and fetch memories within approved ethical boundaries. Provides ODRL-style JSON export of consent rules.

## Functional Requirements (EARS Notation)

### Tool: check_consent

**WHEN** an AI application calls `check_consent(personId: string, purpose: string)`  
**THEN** the system **SHALL**:
1. Resolve `personId` to a consent token ID (via registry or mapping)
2. Read the consent token state and rules on-chain
3. Return a structured response indicating:
   - Whether the person is ALIVE or DECEASED
   - If DECEASED, the allowed scopes, audience, purpose, and expiry
   - If ALIVE, a denial message stating consent cannot be checked for living individuals

**WHEN** the consent token state is ALIVE  
**THEN** the response **SHALL** include `consentAvailable: false` and a user-facing message

**WHEN** the consent token state is DECEASED  
**THEN** the response **SHALL** include:
```json
{
  "consentAvailable": true,
  "state": "DECEASED",
  "rules": {
    "scopes": ["text", "likeness"],
    "audience": "FAMILY_ONLY",
    "purpose": "PRIVATE",
    "expiry": 1735689600
  }
}
```

**INVARIANT**: The tool **SHALL NOT** return consent rules for tokens in ALIVE state

### Tool: verify_pass

**WHEN** an AI application calls `verify_pass(passId: string)`  
**THEN** the system **SHALL**:
1. Call `SummoningPass.isValid(passId)` on-chain
2. If valid, retrieve pass details (grantee, expiry, scopes, associated consent token)
3. Return a structured response:
```json
{
  "valid": true,
  "passId": "42",
  "grantee": "0x1234...",
  "expiry": 1735689600,
  "scopes": ["text"],
  "consentTokenId": "7"
}
```

**WHEN** the pass is invalid (revoked, expired, or non-existent)  
**THEN** the response **SHALL** include `valid: false` and a reason

**INVARIANT**: The tool **SHALL** call the on-chain contract for each verification (no caching)

### Tool: fetch_memories

**WHEN** an AI application calls `fetch_memories(passId: string, scope?: string)`  
**THEN** the system **SHALL**:
1. Verify the pass is valid by calling `verify_pass(passId)`
2. If valid, retrieve the grantee signature from the calling context or request a signature challenge
3. Call VaultGate's `getDataKey(passId, signature)` to obtain the decryption key
4. Call VaultGate's `listFiles(passId, signature)` to enumerate available files
5. Filter files by the optional `scope` parameter (if provided)
6. Download and decrypt files matching the scope
7. Return the plaintext content as structured data:
```json
{
  "memories": [
    {
      "id": "mem_001",
      "scope": "text",
      "content": "Plaintext memory content here...",
      "uploadDate": "2024-03-15T10:30:00Z"
    }
  ]
}
```

**WHEN** the pass is invalid  
**THEN** the tool **SHALL** return an error: `PassInvalid`

**WHEN** the requested scope is not allowed by the pass  
**THEN** the tool **SHALL** return an error: `ScopeNotAllowed`

**INVARIANT**: The tool **SHALL NEVER** return data if the pass is invalid or expired

**INVARIANT**: The tool **SHALL** only return files matching the pass's allowed scopes

### Tool: export_rules_odrl

**WHEN** an AI application calls `export_rules_odrl(consentTokenId: string)`  
**THEN** the system **SHALL**:
1. Read the consent token rules on-chain
2. Transform them into ODRL (Open Digital Rights Language) JSON format
3. Return an ODRL policy document:
```json
{
  "@context": "http://www.w3.org/ns/odrl.jsonld",
  "@type": "Offer",
  "uid": "urn:dnr:consent:7",
  "permission": [
    {
      "target": "urn:dnr:person:7",
      "action": ["reproduce", "present"],
      "constraint": [
        {
          "leftOperand": "purpose",
          "operator": "eq",
          "rightOperand": "private"
        },
        {
          "leftOperand": "dateTime",
          "operator": "lt",
          "rightOperand": "2025-01-01T00:00:00Z"
        }
      ],
      "duty": [
        {
          "action": "attribute",
          "attributedParty": "urn:dnr:heirs:7"
        }
      ]
    }
  ]
}
```

**INVARIANT**: The ODRL export **SHALL** accurately represent all on-chain rules (scopes, audience, purpose, expiry)

### Error Handling

**WHEN** any tool encounters an on-chain read failure  
**THEN** it **SHALL** return a structured error:
```json
{
  "error": "OnChainReadFailed",
  "message": "Could not read consent token from Ethereum Sepolia",
  "details": "RPC timeout after 5s"
}
```

**WHEN** VaultGate returns an error  
**THEN** the tool **SHALL** propagate it with context:
```json
{
  "error": "VaultGateError",
  "message": "Data key retrieval failed",
  "details": "Pass revoked on-chain"
}
```

## Non-Functional Requirements

### Security

**INVARIANT**: The MCP server **SHALL** never bypass on-chain pass validation

**INVARIANT**: Grantee signatures **SHALL** be verified before calling VaultGate

**WHEN** handling decrypted plaintext  
**THEN** it **SHALL** be held in memory only for the duration of the request and immediately cleared

### Performance

**WHEN** calling on-chain contracts  
**THEN** the server **SHOULD** complete reads within 2 seconds (Ethereum Sepolia RPC)

**WHEN** fetching memories  
**THEN** the server **SHOULD** stream large files rather than loading them entirely into memory

### Observability

**WHEN** any tool is invoked  
**THEN** the server **SHALL** log:
- Tool name
- Input parameters (redacted sensitive data)
- Result summary (success/failure)
- Execution time

**WHEN** an error occurs  
**THEN** the log **SHALL** include stack traces and on-chain transaction details (if applicable)

### Documentation

**WHEN** registering the MCP server  
**THEN** each tool **SHALL** have:
- A clear description of its purpose
- Input schema (JSON Schema)
- Output schema (JSON Schema)
- Example usage

## MCP Server Configuration

### Server Metadata

```json
{
  "name": "dnr-mcp-server",
  "version": "0.1.0",
  "description": "Model Context Protocol server for Do Not Resurrect consent verification"
}
```

### Tools Manifest

```typescript
const tools = [
  {
    name: "check_consent",
    description: "Check if a person's consent rules allow AI recreation",
    inputSchema: {
      type: "object",
      properties: {
        personId: { type: "string", description: "Person identifier or consent token ID" },
        purpose: { type: "string", enum: ["private", "commercial"] }
      },
      required: ["personId", "purpose"]
    }
  },
  {
    name: "verify_pass",
    description: "Verify a summoning pass is valid and retrieve its details",
    inputSchema: {
      type: "object",
      properties: {
        passId: { type: "string", description: "Summoning pass token ID" }
      },
      required: ["passId"]
    }
  },
  {
    name: "fetch_memories",
    description: "Fetch decrypted memories for a valid summoning pass",
    inputSchema: {
      type: "object",
      properties: {
        passId: { type: "string", description: "Summoning pass token ID" },
        scope: { type: "string", enum: ["voice", "text", "likeness"], description: "Optional filter by scope" }
      },
      required: ["passId"]
    }
  },
  {
    name: "export_rules_odrl",
    description: "Export consent rules as ODRL JSON-LD policy document",
    inputSchema: {
      type: "object",
      properties: {
        consentTokenId: { type: "string", description: "Consent token ID" }
      },
      required: ["consentTokenId"]
    }
  }
];
```

## Correctness Properties (Property-Based Testing)

### Property 1: No Data Without Valid Pass
**FORALL** calls to `fetch_memories(passId, ...)`  
**IF** `verify_pass(passId).valid` is false  
**THEN** the tool **SHALL** return an error and no memory content

### Property 2: Scope Enforcement
**FORALL** memories returned by `fetch_memories(passId, scope)`  
**THEN** each memory's scope **SHALL** match the requested scope (if specified)  
**AND** each memory's scope **SHALL** be within the pass's allowed scopes

### Property 3: ODRL Completeness
**FORALL** calls to `export_rules_odrl(consentTokenId)`  
**THEN** the ODRL document **SHALL** include all on-chain rules:
- Scopes → ODRL actions
- Audience → ODRL assignee constraints
- Purpose → ODRL purpose constraints
- Expiry → ODRL temporal constraints

### Property 4: Living Person Privacy
**FORALL** calls to `check_consent(personId, ...)`  
**IF** the consent token state is ALIVE  
**THEN** the response **SHALL** include `consentAvailable: false`  
**AND** **SHALL NOT** expose any consent rules

### Property 5: Idempotency
**FORALL** read-only tool calls (check_consent, verify_pass, export_rules_odrl)  
**THEN** repeated calls with the same parameters **SHALL** return consistent results (unless on-chain state changes)

## Test Coverage Requirements

- Unit tests for each tool with mocked on-chain and VaultGate dependencies
- Integration tests with deployed test contracts on Ethereum Sepolia
- End-to-end tests invoking tools via MCP protocol
- Property tests for scope filtering and ODRL completeness
- Error handling tests: network failures, invalid signatures, revoked passes
- Security tests: attempt to fetch memories with invalid pass, wrong grantee signature
