// Spec 11: private consent rules.
//
// The chain stores only commitment = poseidon(scopes, audience, purpose, salt). An heir who holds the
// rules and the salt (sealed to the owner and heirs in the vault) proves that one pass request fits
// them, without revealing them. The request is public, so a proof is bound to it and cannot be reused
// for another request or another commitment.
//
// Encoding (matches ConsentToken and SummoningPass):
//   scopes   bitmask: 1 text, 2 voice, 4 likeness
//   audience 0 FAMILY_ONLY, 1 ANYONE, 2 DO_NOT_RESURRECT
//   purpose  0 PRIVATE, 1 COMMERCIAL
use poseidon::poseidon::bn254::hash_4;

global ALL_SCOPES: u8 = 7;

pub fn commit(scopes: u8, audience: u8, purpose: u8, salt: Field) -> Field {
    hash_4([scopes as Field, audience as Field, purpose as Field, salt])
}

fn main(
    scopes: u8,
    audience: u8,
    purpose: u8,
    salt: Field,
    commitment: pub Field,
    req_scopes: pub u8,
    req_audience: pub u8,
    req_purpose: pub u8,
) {
    // The hidden rules are the ones committed on chain
    assert(commit(scopes, audience, purpose, salt) == commitment, "rules do not match the commitment");

    // Well-formed values
    assert(scopes & ALL_SCOPES == scopes, "bad scopes");
    assert(audience <= 2, "bad audience");
    assert(purpose <= 1, "bad purpose");
    assert((req_scopes != 0) & (req_scopes & ALL_SCOPES == req_scopes), "bad requested scopes");
    assert(req_audience <= 1, "bad requested audience");
    assert(req_purpose <= 1, "bad requested purpose");

    // Nobody may summon someone who said Do Not Resurrect
    assert(audience != 2, "Do Not Resurrect");
    // Every requested scope was allowed
    assert(req_scopes & scopes == req_scopes, "scope not allowed");
    // Family-only consent allows only family passes; anyone allows both
    assert(req_audience <= audience, "audience exceeds consent");
    // A commercial pass needs commercial consent; private is always within it
    assert(req_purpose <= purpose, "purpose exceeds consent");
}

// P1: every request outside the rules fails, every request inside them passes.
#[test]
fn every_rule_combination() {
    let salt = 987654321;
    for scopes in 0..8 {
        for audience in 0..3 {
            for purpose in 0..2 {
                let c = commit(scopes as u8, audience as u8, purpose as u8, salt);
                for rs in 1..8 {
                    for ra in 0..2 {
                        for rp in 0..2 {
                            let allowed = (audience != 2)
                                & ((rs as u8) & (scopes as u8) == rs as u8)
                                & (ra <= audience)
                                & (rp <= purpose);
                            // An allowed request must prove; Noir tests cannot catch a failing call, so
                            // the disallowed side is covered by the should_fail tests below and by
                            // `allowed` mirroring the circuit's checks one to one.
                            if allowed {
                                main(scopes as u8, audience as u8, purpose as u8, salt, c, rs as u8, ra as u8, rp as u8);
                            }
                        }
                    }
                }
            }
        }
    }
}

#[test(should_fail_with = "scope not allowed")]
fn scope_beyond_consent() {
    let c = commit(1, 1, 1, 42); // text only
    main(1, 1, 1, 42, c, 3, 0, 0); // asks for text + voice
}

#[test(should_fail_with = "audience exceeds consent")]
fn public_pass_beyond_family_consent() {
    let c = commit(7, 0, 1, 42);
    main(7, 0, 1, 42, c, 1, 1, 0);
}

#[test(should_fail_with = "purpose exceeds consent")]
fn commercial_pass_beyond_private_consent() {
    let c = commit(7, 1, 0, 42);
    main(7, 1, 0, 42, c, 1, 0, 1);
}

#[test(should_fail_with = "Do Not Resurrect")]
fn never_for_do_not_resurrect() {
    let c = commit(7, 2, 1, 42);
    main(7, 2, 1, 42, c, 1, 0, 0);
}

#[test(should_fail_with = "rules do not match the commitment")]
fn wrong_salt_cannot_prove() {
    let c = commit(7, 1, 1, 42);
    main(7, 1, 1, 43, c, 1, 0, 0);
}

#[test(should_fail_with = "rules do not match the commitment")]
fn cannot_claim_looser_rules_than_committed() {
    let c = commit(1, 0, 0, 42); // text, family, private
    main(7, 1, 1, 42, c, 7, 1, 1); // lies about all three
}

#[test(should_fail_with = "bad requested scopes")]
fn empty_request_is_refused() {
    let c = commit(7, 1, 1, 42);
    main(7, 1, 1, 42, c, 0, 0, 0);
}

#[test]
fn print_demo_commitment() {
    println(commit(7, 1, 1, 12345));
}
