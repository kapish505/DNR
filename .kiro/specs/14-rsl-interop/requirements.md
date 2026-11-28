# Spec 14: RSL interop

## Introduction

As a person who already states my licensing terms in RSL, or who wants AI crawlers that read RSL to understand my DNR rules, I want to export my rules as RSL and import RSL into DNR, so that one statement of consent works in both worlds.

Behind the `rslInterop` flag. **Standard:** RSL 1.0 (rslstandard.org/rsl, RSL-SPEC-1.0, Recommendation 2025-12-10). The plan named "RSL-MEDIA", but no such draft is published (checked 2026-11-27), so this spec uses RSL 1.0 core plus a DNR-namespaced extension.

## Requirements

**AC1** (export): WHEN the owner or an heir exports a record, THE SYSTEM SHALL produce a well-formed RSL 1.0 document whose RSL-namespace elements and vocabulary values all exist in the published spec.

**AC2** (no invented fields): THE SYSTEM SHALL NOT write any element, attribute or value in the RSL namespace that RSL 1.0 does not define. DNR-only fields SHALL be written in the DNR namespace.

**AC3** (refusal is explicit): WHEN the audience is DO_NOT_RESURRECT, the export SHALL prohibit all usage.

**AC4** (no training): THE export SHALL always prohibit `ai-train`.

**AC5** (round trip): Importing an exported document SHALL give back the same scopes, audience, purpose and expiry.

**AC6** (plain RSL): WHEN importing RSL without the DNR extension, THE SYSTEM SHALL choose the more restrictive reading wherever RSL is silent, and SHALL show a warning for each choice it made.

**AC7** (safety): THE importer SHALL reject documents that are not RSL 1.0, are malformed, or contain a DTD.

**AC8**: Heirs, quorum and death-proof settings SHALL never be imported.

## Correctness properties

**P1**: For every combination of scopes, audience and purpose, `fromRsl(toRsl(r)).rules == r`.
**P2**: Every unprefixed element in an export is in RSL 1.0's element set, and every usage or user token is in its vocabulary.

Mapping table: `docs/rsl-mapping.md`.
