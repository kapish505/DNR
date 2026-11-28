// Spec 11 spike: prove ONE rule against hidden consent rules.
//
// The chain stores only commitment = poseidon(audience, purpose, salt). The prover (an heir who
// holds the salt) shows that a pass request with `requested_purpose` is allowed by the committed
// rules, without revealing them. Encoding matches ConsentToken: audience 0 FAMILY_ONLY, 1 ANYONE,
// 2 DO_NOT_RESURRECT; purpose 0 PRIVATE, 1 COMMERCIAL.
use poseidon::poseidon::bn254::hash_3;

fn main(audience: Field, purpose: Field, salt: Field, commitment: pub Field, requested_purpose: pub Field) {
    // The private rules are the ones committed on chain
    assert(hash_3([audience, purpose, salt]) == commitment, "rules do not match the commitment");

    // Well-formed values
    assert(audience * (audience - 1) * (audience - 2) == 0, "bad audience");
    assert(purpose * (purpose - 1) == 0, "bad purpose");
    assert(requested_purpose * (requested_purpose - 1) == 0, "bad requested purpose");

    // The rule: nobody may summon someone who said Do Not Resurrect
    assert(audience != 2, "Do Not Resurrect");
    // ...and a commercial pass needs commercial consent (private is always within it)
    assert((requested_purpose == 0) | (purpose == 1), "purpose exceeds consent");
}

#[test]
fn private_pass_within_private_consent() {
    let c = hash_3([1, 0, 12345]);
    main(1, 0, 12345, c, 0);
}

#[test]
fn commercial_pass_within_commercial_consent() {
    let c = hash_3([0, 1, 777]);
    main(0, 1, 777, c, 1);
}

#[test(should_fail_with = "purpose exceeds consent")]
fn commercial_pass_beyond_private_consent() {
    let c = hash_3([1, 0, 12345]);
    main(1, 0, 12345, c, 1);
}

#[test(should_fail_with = "Do Not Resurrect")]
fn never_for_do_not_resurrect() {
    let c = hash_3([2, 1, 9]);
    main(2, 1, 9, c, 0);
}

#[test(should_fail_with = "rules do not match the commitment")]
fn wrong_salt_cannot_prove() {
    let c = hash_3([1, 1, 12345]);
    main(1, 1, 12346, c, 1);
}

#[test(should_fail_with = "rules do not match the commitment")]
fn cannot_claim_looser_rules_than_committed() {
    // Committed private-only; a prover lying that purpose is commercial is caught by the hash
    let c = hash_3([1, 0, 12345]);
    main(1, 1, 12345, c, 1);
}

#[test]
fn print_demo_commitment() {
    println(hash_3([1, 0, 12345]));
}
