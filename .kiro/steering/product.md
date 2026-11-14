---
inclusion: always
---

# Product: Do Not Resurrect (DNR)

**Kiroween 2026 - Category: Frankenstein**

## Summary

An afterlife consent layer for AI. A living person sets rules for whether AI may recreate them. At death, control passes to heirs. An AI app can only get the person's data with a valid, time-limited, revocable "summoning pass".

## Demo Flow

1. **Set rules**: Living person creates a consent token with scopes (voice, text, likeness), audience (family/anyone), purpose (private/commercial), and expiry timestamp.

2. **Heartbeat stops**: Person fails to send heartbeat within the configured interval (60 seconds in demo mode).

3. **Heirs attest death**: N-of-M named heirs confirm the death on-chain. Token state becomes DECEASED and unlocks to the heir group.

4. **Heir mints pass**: An heir mints a summoning pass for a specific grantee address, within the consent rules, with time-limited validity.

5. **Bot speaks**: The AI persona is summoned. The grantee can access encrypted data through VaultGate by presenting a valid pass.

6. **Heir revokes**: An heir revokes the summoning pass at any time.

7. **Bot goes silent**: Access is immediately cut. The grantee can no longer fetch data or summon the persona.
