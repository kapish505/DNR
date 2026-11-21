# Seance UI Requirements

## Overview

Next.js web application providing the complete user interface for Do Not Resurrect: setting consent rules, managing heartbeat, heir attestation, pass minting/revocation, persona chat, and public audit log.

## Functional Requirements (EARS Notation)

### Page 1: Set Consent Rules

**WHEN** a user visits `/consent/create`  
**AND** is authenticated via Privy (email-based embedded wallet)  
**THEN** the system **SHALL** display a form to configure:
- **Scopes**: Multi-select checkboxes (voice, text, likeness)
- **Audience**: Radio buttons (Family Only / Anyone)
- **Purpose**: Radio buttons (Private / Commercial)
- **Expiry Date**: Date picker (Unix timestamp)
- **Heirs**: Address input fields with M-of-N threshold selector
- **Heartbeat Interval**: Number input (default 60 seconds for demo)

**WHEN** the user submits the form  
**THEN** the system **SHALL**:
1. Validate all inputs (non-empty scopes, valid addresses, future expiry, M ≤ N)
2. Call `ConsentToken.mint(...)` on Ethereum Sepolia
3. Display a loading state during transaction confirmation
4. On success, show the minted token ID and redirect to `/consent/{tokenId}`
5. On failure, display the error message

**WHERE** the user's embedded wallet has insufficient testnet ETH  
**THEN** the backend **SHALL** automatically drip ETH from the faucet key before the transaction

### Page 2: Heartbeat Management

**WHEN** a user visits `/consent/{tokenId}`  
**AND** is the token owner  
**AND** the token state is ALIVE  
**THEN** the system **SHALL** display:
- Current heartbeat status (time since last heartbeat, next deadline)
- A "Send Heartbeat" button
- Visual indicator of heartbeat health (green = healthy, yellow = approaching deadline, red = missed)

**WHEN** the user clicks "Send Heartbeat"  
**THEN** the system **SHALL**:
1. Call `ConsentToken.heartbeat(tokenId)`
2. Update the UI immediately with optimistic update
3. Confirm on-chain and show final status

**WHERE** the heartbeat is missed  
**THEN** the UI **SHALL** display a warning and inform the owner that heirs can now attest death

**INVARIANT**: The heartbeat status **SHALL** accurately reflect on-chain `lastHeartbeat` and `heartbeatInterval`

### Page 3: Heir Attestation

**WHEN** a designated heir visits `/consent/{tokenId}/attest`  
**AND** the heartbeat is missed  
**AND** the token state is ALIVE  
**THEN** the system **SHALL** display:
- Confirmation prompt: "Attest that {owner} is deceased?"
- Current attestation count (X of M threshold)
- List of heirs who have already attested

**WHEN** the heir confirms  
**THEN** the system **SHALL**:
1. Call `ConsentToken.attestDeath(tokenId)`
2. Display loading state
3. On success, update attestation count
4. If threshold is reached, show "Token is now DECEASED" and redirect to `/estate/{tokenId}`

**WHERE** the caller is not a designated heir  
**THEN** the transaction **SHALL** revert and the UI **SHALL** display "Unauthorized: not a designated heir"

### Page 4: Estate Management (Mint/Revoke Passes)

**WHEN** a heir visits `/estate/{tokenId}`  
**AND** the token state is DECEASED  
**THEN** the system **SHALL** display:
- Consent rules summary (scopes, audience, purpose, expiry)
- "Mint Summoning Pass" button
- List of active passes (grantee, expiry, scopes, status)
- "Revoke" button next to each active pass

**WHEN** the heir clicks "Mint Summoning Pass"  
**THEN** the system **SHALL** show a modal form:
- Grantee address input
- Expiry date picker (bounded by consent token expiry)
- Scope multi-select (subset of consent token scopes)
- Audience and purpose selectors (constrained by consent rules)

**WHEN** the heir submits the form  
**THEN** the system **SHALL**:
1. Validate inputs against consent rules
2. Call `SummoningPass.mintPass(...)`
3. On success, display the new pass ID and add it to the active passes list
4. On failure, display the error (e.g., "Consent rules violated")

**WHEN** the heir clicks "Revoke" on an active pass  
**THEN** the system **SHALL**:
1. Confirm with a dialog: "Revoke pass {passId}? Access will be immediately terminated."
2. Call `SummoningPass.revokePass(passId)`
3. On success, update the pass status to "Revoked" in the list
4. Emit a visual indication (e.g., strikethrough, red badge)

**INVARIANT**: Only heirs of the consent token **SHALL** see the "Mint Summoning Pass" and "Revoke" buttons

### Page 5: Seance Chat (Persona Summoning)

**WHEN** a grantee visits `/seance/{passId}`  
**AND** is authenticated as the grantee address  
**THEN** the system **SHALL**:
1. Verify the pass is valid by calling the MCP server's `verify_pass(passId)` tool
2. If valid, display a chat interface with the persona
3. If invalid, display "Pass is not valid" with reason (expired, revoked, etc.)

**WHEN** the grantee types a message  
**THEN** the system **SHALL**:
1. Send the message to an AI backend (e.g., Amazon Bedrock via MCP)
2. The AI backend **SHALL** call the MCP server's `fetch_memories(passId)` tool to retrieve context
3. Stream the AI response in real-time to the chat interface
4. Display the persona's message with appropriate styling (e.g., ghostly theme)

**WHERE** the pass is revoked during an active chat session  
**THEN** the next message **SHALL** fail and display "Access has been revoked by an heir"

**INVARIANT**: The chat interface **SHALL** only be accessible if the pass is valid at request time

**WHERE** the persona references memories  
**THEN** the UI **MAY** display citations or metadata (scope, upload date) inline or as hover tooltips

### Page 6: Public Audit Log

**WHEN** a user visits `/audit`  
**THEN** the system **SHALL** display a public, chronological log of:
- Consent token minting events (owner, scopes, expiry)
- State transitions (ALIVE → DECEASED)
- Summoning pass minting events (passId, grantee, scopes, expiry)
- Summoning pass revocation events (passId, revoker, timestamp)

**INVARIANT**: All data **SHALL** be read from on-chain events (no off-chain database required for demo)

**WHERE** the log is long  
**THEN** the UI **SHALL** implement pagination or infinite scroll

**WHEN** a user clicks on a consent token ID or pass ID  
**THEN** the system **SHALL** navigate to the relevant detail page

### Authentication

**WHEN** a user first visits the site  
**THEN** the system **SHALL** prompt for email login via Privy

**WHEN** the user enters their email  
**THEN** Privy **SHALL** create or retrieve an embedded wallet (no external wallet popup)

**WHEN** the embedded wallet is created  
**AND** has zero testnet ETH  
**THEN** the backend **SHALL** drip ETH from the faucet key automatically

**INVARIANT**: The user **SHALL** never see a wallet extension popup or seed phrase during normal flow

### Wallet Integration (wagmi + viem)

**WHEN** the user initiates a transaction (mint, heartbeat, attest, revoke)  
**THEN** the system **SHALL**:
1. Use wagmi hooks to prepare the transaction
2. Call the appropriate contract function via viem
3. Display a loading state with transaction hash
4. Wait for confirmation
5. Update the UI with success or error state

**INVARIANT**: All contract interactions **SHALL** use typed ABIs generated from Foundry build artifacts

### Responsive Design

**WHEN** the UI is accessed on mobile devices  
**THEN** all pages **SHALL** be responsive and usable on screens ≥ 375px wide

## Non-Functional Requirements

### UI Theme (Dark Graveyard)

**WHEN** rendering any page  
**THEN** the system **SHALL** apply:
- Dark background (deep charcoal, near-black)
- One accent color (e.g., ethereal teal, ghostly purple) for CTAs and highlights
- Accessible contrast (WCAG AA minimum)
- Gothic or graveyard-inspired typography (e.g., serif headers)

**WHERE** spooky visual elements are used (e.g., tombstone icons, fog effects, flickering candles)  
**THEN** they **SHALL** signal state:
- **ALIVE**: Steady heartbeat animation, warm glow
- **DECEASED**: Extinguished flame, cold palette, static icons
- **SUMMONED**: Ethereal glow, pulsing animation, active connection
- **REVOKED**: Fading/dissolving effect, crossed-out icons, red accents

**INVARIANT**: Visual elements **SHALL NOT** be purely decorative; they **SHALL** communicate system state

### Accessibility

**WHEN** rendering interactive elements  
**THEN** the system **SHALL**:
- Provide text labels for all buttons and inputs
- Use ARIA attributes for screen readers
- Ensure keyboard navigation for all actions
- Provide focus indicators

**WHERE** state is communicated via color  
**THEN** the system **SHALL** also use icons, text, or patterns

### Performance

**WHEN** loading a page  
**THEN** the system **SHOULD** achieve Time to Interactive (TTI) < 3 seconds on 3G networks

**WHEN** streaming AI responses  
**THEN** the system **SHOULD** display the first token within 2 seconds

### Error Handling

**WHEN** a transaction fails  
**THEN** the system **SHALL** display:
- User-friendly error message (not raw revert data)
- Suggested action (e.g., "Check your wallet balance" or "Contact an heir")
- Option to retry

**WHEN** the RPC connection fails  
**THEN** the system **SHALL** display "Network error: unable to connect to Ethereum Sepolia"

## Correctness Properties (Property-Based Testing)

### Property 1: No Action Without Valid State
**FORALL** transaction buttons (heartbeat, attest, mint, revoke)  
**IF** the on-chain state does not permit the action  
**THEN** the button **SHALL** be disabled or hidden

### Property 2: Pass Validity Gates Access
**FORALL** seance chat sessions  
**IF** `verify_pass(passId).valid` is false  
**THEN** the chat interface **SHALL NOT** be rendered

### Property 3: Heir-Only Estate Access
**FORALL** visits to `/estate/{tokenId}`  
**IF** the connected wallet is not a designated heir  
**THEN** the "Mint Summoning Pass" button **SHALL NOT** be displayed

### Property 4: Optimistic UI Matches Reality
**WHEN** an optimistic update is shown (e.g., heartbeat sent)  
**THEN** after on-chain confirmation, the final UI state **SHALL** match the optimistic state (or revert on failure)

### Property 5: Audit Log Completeness
**FORALL** on-chain events (Locked, Unlocked, PassMinted, PassRevoked)  
**THEN** the audit log **SHALL** display a corresponding entry

## Test Coverage Requirements

- Unit tests for all React components (Vitest + React Testing Library)
- Integration tests for contract interactions (mock wagmi/viem)
- End-to-end tests with Playwright:
  - Complete flow: create consent → heartbeat → attest → mint pass → chat → revoke
  - Error cases: invalid signatures, unauthorized access, expired passes
- Accessibility tests: axe-core checks on all pages
- Visual regression tests: Percy or Chromatic for theme consistency
