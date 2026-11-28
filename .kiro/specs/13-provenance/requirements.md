# Spec 13: Provenance

## Introduction

As anyone who hears a recording, I want to know whether it is an AI summoning, and under which pass. Every voice reply carries Content Credentials (C2PA) saying it is AI-generated and naming the pass and consent token. Its manifest hash is recorded on chain, and a public page checks recordings. Behind the `provenance` flag (voice replies need `ownVoice` too).

## Design

- Signing: `@contentauth/c2pa-node` 0.12 (Builder, `setIntent({ create: trainedAlgorithmicMedia })`, LocalSigner ES256), server side. The manifest has the `c2pa.actions` created action with IPTC digital source type `trainedAlgorithmicMedia`, and the assertion `org.donotresurrect.summoning` = { passId, consentTokenId, consentToken, summoningPass, chainId, registry }.
- Certificates: a DNR testnet root (`web/public/provenance/dnr-root.pem`, public) issued the voice-service signing certificate (EKU emailProtection). The leaf key and chain are server secrets (`C2PA_SIGNER_KEY`, `C2PA_SIGNER_CERT_CHAIN`). The root's private key is not in the repo.
- Manifest hash = keccak256 of the WAV's `C2PA` RIFF chunk, which is exactly the signed manifest store (checked: byte-identical to what the builder returns). So anyone can recompute it from the file.
- On chain: `DnrRegistry.recordRecording(passId, manifestHash)`, callable only by the voice service's recorder key, and only while `SummoningPass.isValid(passId)`. It emits `RecordingSigned(passId, consentTokenId, manifestHash)`. Recorder: `0x38EbD1429D49882c99B73082F27B8881B5Fed9b6`.
- Public check: `/verify-recording` (upload a WAV) and `POST /api/provenance/verify`. It reads the credentials with the DNR root as the only trust anchor, then checks the hash on chain, that it was recorded under the pass the manifest names, and whether that pass is valid today.

## Properties

**P1**: a signed reply reads as Trusted, AI-generated, and names its pass and token. One changed audio byte makes it Invalid (unit tests).
**P2**: a manifest hash can be recorded only by the recorder and only while the pass is valid (Foundry). A recording made before a revoke still verifies afterwards and reports that the pass has ended (live e2e).

## Limits

- The root is a self-made testnet certificate. Other C2PA tools show the signer as untrusted unless the root is added. Production would use a certificate from a C2PA trust-list CA.
- Only WAV replies are signed (the model's output format).
- The native C2PA addon ships a Linux x64 binary in its npm package (Vercel). On a Mac, run `bun pm trust @contentauth/c2pa-node` once to fetch the macOS binary.
