# Spec 10: Own voice

## Introduction

As the owner, I want a summoning to speak in my own voice, but only for a valid pass with the voice scope, and never from a copy of my voice that outlives the pass. Behind the `ownVoice` flag.

## Decision: an open-source model instead of ElevenLabs (2026-11-27)

ElevenLabs instant voice cloning needs a paid plan. The owner asked for a free, open-source option. Chosen: **Chatterbox** by Resemble AI (MIT licence), a zero-shot model that speaks any text in the voice of a short reference clip. It is called through its public Hugging Face Space (`ResembleAI/Chatterbox`, endpoint `/generate_tts_audio`) with `@gradio/client`. Measured: about 40 s for one sentence on the free queue.

Zero-shot changes the deletion requirement: there is no clone to create or delete. The sample travels with each request and the model keeps no voice profile. Considered and rejected: F5-TTS (weights CC-BY-NC), XTTS-v2 (non-commercial licence, maintainer shut down), OmniVoice (licence unclear across sources), in-browser models (no cloning at a usable size).

## Design

- The owner reads a consent sentence aloud (`CONSENT_SENTENCE`): the recording is both the voice sample and the spoken consent. The browser converts it to a 16 kHz mono WAV and seals it in the vault under the `voice` scope, like any memory (Kavach releases the key only for `hasValidPass(reader, token, "voice")`).
- In a séance with the voice scope, the grantee's browser opens the sample from the vault. "Hear it in their voice" sends the reply text and the sample to `POST /api/voice/{passId}` with the séance session.
- The route checks the pass with two RPC providers (a revoke wins), needs the voice scope, makes the audio, signs it (spec 13), checks the pass again, records the manifest hash on chain, and returns the signed WAV. Nothing is stored.
- Without the voice scope or a sealed sample, or while the model is busy, the browser's stock voice is used, as before.

## Properties

**P1 (no valid pass, no voice)**: `/api/voice` refuses a revoked, expired or missing pass, a pass without the voice scope, and a session for another pass. A revoke during generation also refuses (checked after the audio is made).
**P2 (no lasting clone)**: no voice model or profile is created anywhere; DNR stores no sample outside the sealed vault.

## Limits, stated plainly

- The Space is a third party: it receives the sample for the length of the call, and Gradio keeps the output file in its temporary storage for a while. For real use, duplicate the Space to your own account (set `VOICE_CLONE_SPACE`) or self-host Chatterbox.
- The grantee's browser holds the decrypted sample during the séance, as it holds decrypted text memories.
- Only the owner's own voice may be sealed (the consent sentence makes this checkable by a listener, not by software).
