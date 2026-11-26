# Startup Track: Do Not Resurrect

**Tagline:** _Consent infrastructure for the AI afterlife economy_

---

## Problem

AI companies want to recreate deceased people—for movies, chatbots, digital assistants, virtual museums. Families want control. **No standard exists for post-mortem digital consent.**

Current state:
- AI companies scrape data without permission (legal gray area)
- Families have no enforcement mechanism
- No interoperability between AI apps (each builds own consent layer)
- Estates don't know how to price digital likeness rights

**The pain is real:**
- Disney paid $30M+ for Carrie Fisher's digital likeness in Star Wars
- Character.ai has 20M+ users talking to AI replicas (zero consent framework)
- EU AI Act requires "informed consent" but doesn't define it for deceased persons

---

## Solution

DNR is **consent infrastructure** for the AI afterlife economy.

**What we do:**
1. **Consent Layer:** Smart contracts store rules (scopes, audience, purpose) in soulbound NFTs
2. **Verification API:** AI apps call `verify_pass(passId)` on-chain before using likeness
3. **Gated Decryption:** Memories encrypted in the browser; the key is released only while a valid pass exists, checked on-chain on every request
4. **MCP Standard:** Model Context Protocol makes it plug-and-play for any AI app
5. **ODRL Export:** Open Digital Rights Language for legal interoperability

**Why it matters:**
- **First-mover advantage:** No one else has blockchain + Lit + MCP + ODRL in one package
- **Network effects:** More users → more AI apps integrate → more users
- **No server-side keys:** Our server stores ciphertext only; Lighthouse Kavach releases keys only after an on-chain `hasValidPass` check, and the rule cannot be changed after sealing

---

## Who Pays

### Revenue Stream 1: AI Apps (B2B)

**Model:** Usage-based pricing per API call

| Tier | Price | Includes |
|------|-------|----------|
| Free | $0 | 1,000 verifications/month, rate-limited |
| Startup | $99/mo | 50,000 verifications/month, priority support |
| Scale | $499/mo | 500,000 verifications/month, 99.9% SLA |
| Enterprise | Custom | Unlimited, dedicated RPC, on-prem option |

**Why they pay:**
- Regulatory compliance (EU AI Act, upcoming US laws)
- Avoid lawsuits from estates
- Brand safety (ethical AI positioning)
- Access to verified, consented memories

**Target customers:**
- Character.ai, Replika (chatbots)
- Soul Machines, UneeQ (digital humans)
- HeyGen, Synthesia (video AI)
- Gaming companies (NPC AIs with real backstories)

---

### Revenue Stream 2: Estates (B2C)

**Model:** Freemium subscription for premium features

| Tier | Price | Includes |
|------|-------|----------|
| Free | $0 | Basic consent token, 1 GB storage, 60s heartbeat |
| Premium | $9/mo | 10 GB storage, biometric heartbeat (future), legal templates |
| Family | $29/mo | Unlimited storage, multi-person vaults, estate planning integrations |
| Celebrity | Custom | White-label, custom branding, estate lawyer support |

**Why they pay:**
- Peace of mind (control after death)
- Extended storage for memories
- Integration with estate planning software (e.g., Trust & Will)
- Legal templates for consent (drafted by real lawyers)

**Target customers:**
- Early adopters: tech-savvy individuals 25-45
- Celebrities / influencers (brand protection after death)
- Families of deceased who want to preserve memories
- Estate planning lawyers (add-on service for clients)

---

### Revenue Stream 3: Data Brokers (B2B)

**Model:** Marketplace fee on licensed memories

- Heirs can license deceased's memories to AI training datasets (with consent)
- DNR takes 10% marketplace fee
- Example: "100 hours of Grandpa's stories" sold for AI training at $5,000 → DNR gets $500

**Why it works:**
- AI companies need diverse, consented training data
- Estates monetize memories (better than nothing)
- DNR facilitates + verifies consent

---

## Market

### TAM (Total Addressable Market)

- **61M people die annually worldwide**
- **$20B digital asset management market** (growing 15% YoY)
  - Source: MarketsandMarkets, Digital Estate Planning Market Report 2023
- **$50B AI training data market** by 2030
  - Source: Grand View Research

### SAM (Serviceable Addressable Market)

- **3M tech-savvy deaths per year** (early adopters: US + EU + Japan)
- Assume **10% adoption** in first 5 years = 300K users
- At $9/mo average → **$32M ARR** from estates alone

### SOM (Serviceable Obtainable Market)

- **Year 1:** 10K users (estates) + 50 AI apps (B2B) = $1M ARR
- **Year 3:** 100K users + 500 AI apps = $10M ARR
- **Year 5:** 300K users + 2,000 AI apps = $32M+ ARR

---

## Moat

### 1. MCP Standard Integration

**What it is:** Model Context Protocol is the API standard for AI agents (backed by Anthropic).

**Why it matters:** Every AI app using MCP can plug into DNR with zero custom code.

**Moat:** First-mover with MCP for consent verification. Once integrated, switching cost is high.

---

### 2. ODRL Export

**What it is:** Open Digital Rights Language—W3C standard for expressing permissions.

**Why it matters:** Legal teams understand ODRL. Courts may accept it as evidence of consent.

**Moat:** Only platform exporting blockchain consent as ODRL, making us the bridge between code and law.

---

### 3. Trust-Minimized Architecture

**What it is:** Keys are held by Lighthouse Kavach under the rule `hasValidPass(reader, token, scope)`, sealed with no owner; encryption and decryption happen client-side.

**Why it matters:** AI apps cannot bypass the gate even if they try. This is provable security.

**Moat:** The app operator cannot read or release memories; access is decided by the chain. (The key custodian, Lighthouse, is the remaining trust assumption; a decentralized custodian can replace it behind the same interface.)

---

### 4. Network Effects

**Flywheel:**
1. More deceased people with DNR consent tokens
2. → More AI apps integrate (larger market)
3. → More valuable for heirs (more apps to grant/revoke access to)
4. → More deceased people join

**Moat:** Winner-take-most dynamic. If we get 100K users first, competitors start behind.

---

## Traction

- ✅ **Built in 48 hours** for Kiroween 2026 hackathon
- ✅ **Working demo** on Ethereum Sepolia (contracts deployed, web UI live)
- ✅ **MCP server ready** for Kiro / AI agent integration
- 🎯 **Launch plan:** Public beta Q1 2025, 1,000 early users
- 🎯 **Partnerships:** In talks with Character.ai, Trust & Will (estate planning)

---

## Go-To-Market

### Phase 1: Crypto-Native Early Adopters (Q1-Q2 2025)

- Launch on Product Hunt, Hacker News, crypto Twitter
- Target: Web3 enthusiasts who understand NFTs + consent
- Partner with NFT projects for "digital afterlife" drops
- Pricing: Free tier only, prove product-market fit

**Goal:** 10K users, 50 AI apps integrated

---

### Phase 2: Estate Planning Integration (Q3-Q4 2025)

- Partner with Trust & Will, Willing, Cake (estate planning platforms)
- Add "Digital Consent Token" as checkbox in will creation flow
- Offer white-label version for estate lawyers
- Pricing: $9/mo premium tier, $29/mo family tier

**Goal:** 100K users, revenue breakeven

---

### Phase 3: Celebrity / Influencer Tier (2026)

- Outreach to celebrity estates (e.g., Elvis Presley estate, Kobe Bryant estate)
- Offer custom branding, legal support, marketplace for licensing
- PR: "First celebrity protected by DNR" press release
- Pricing: Custom contracts, $10K-$100K setup fees

**Goal:** 10 celebrity estates, $1M+ ARR from this tier alone

---

### Phase 4: Enterprise AI Apps (2026+)

- Target Disney, Meta, Microsoft (building AI personas)
- Offer on-prem deployment, dedicated RPCs, custom SLAs
- Compliance focus: EU AI Act, emerging US regulations
- Pricing: $50K-$500K annual contracts

**Goal:** 5-10 enterprise clients, $5M+ ARR

---

## Financials (5-Year Projection)

| Year | Users | AI Apps | Revenue | Burn | Runway |
|------|-------|---------|---------|------|--------|
| 2025 | 10K   | 50      | $500K   | $1M  | Need $2M seed |
| 2026 | 50K   | 200     | $3M     | $2M  | Raise $5M Series A |
| 2027 | 150K  | 800     | $12M    | $4M  | Breakeven |
| 2028 | 300K  | 2K      | $32M    | $6M  | Profitable |
| 2029 | 500K  | 5K      | $80M    | $10M | Raise growth round or IPO |

**Assumptions:**
- 20% conversion from free to paid (estates)
- $150 average annual revenue per AI app (weighted avg of tiers)
- 50% gross margin on infrastructure costs
- Team grows from 5 → 50 people over 5 years

---

## Team (To Be Built)

**Need:**
- CEO: Ex-founder with blockchain + B2B SaaS experience
- CTO: Solidity expert + AI infra background
- Head of BD: Rolodex in AI industry (Character.ai, Meta, etc.)
- Legal Counsel: Digital estate law specialist
- Head of Product: UX for death (sensitive domain)

**Current:** Solo founder + Kiro AI assistant 😄

---

## Ask

**Seed Round:** $2M at $10M post-money valuation

**Use of funds:**
- $800K: Engineering team (2 Solidity, 2 full-stack, 1 DevOps)
- $500K: BD + partnerships (hire Head of BD, attend AI conferences)
- $300K: Legal (draft ODRL templates, compliance)
- $200K: Marketing (Product Hunt, crypto Twitter, influencer outreach)
- $200K: Infrastructure (Lit API costs, AWS, Vercel)

**Milestones (12 months):**
- 100K users
- 500 AI apps integrated
- $3M ARR
- Partnership with 1 major estate planning platform
- EU AI Act compliance certification

---

## Why Now?

1. **EU AI Act effective 2024:** First regulation requiring "informed consent" for AI-generated content
2. **Character.ai 20M users:** Massive market for AI personas, zero consent framework
3. **Condition-gated key custody:** Services like Lighthouse Kavach release keys based on on-chain state
4. **MCP standard:** Anthropic launched MCP in 2023, giving us standard API for integration
5. **Blockchain maturity:** Ethereum Sepolia stable and easy to fund, wallet UX good (Privy)

**The stars aligned in 2024-2025. This is the moment.**

---

## Exit Strategy

1. **Acquisition by AI company** (Meta, OpenAI, Anthropic) → $100M-$500M
   - Rationale: Add consent layer to avoid regulation, own the infrastructure
2. **Acquisition by estate planning platform** (Trust & Will) → $50M-$150M
   - Rationale: Upsell digital consent to existing customers
3. **IPO as consent infrastructure** → $1B+ valuation
   - Rationale: Become "Stripe for digital consent" across industries

---

## Contact

- **Demo:** https://dnr.vercel.app
- **Deck:** [Coming soon]
- **Email:** founder@dnr.example.com
- **LinkedIn:** [Founder LinkedIn]

**Let's build the future of consented AI together.** 🚀
