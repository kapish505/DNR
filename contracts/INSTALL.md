# Smart Contracts Installation

## Prerequisites

- [Foundry](https://book.getfoundry.sh/getting-started/installation)

## Install Dependencies

The contracts require OpenZeppelin Contracts v5 and Foundry's forge-std.

```bash
cd contracts

# Install forge-std
forge install foundry-rs/forge-std --no-commit

# Install OpenZeppelin Contracts v5
forge install OpenZeppelin/openzeppelin-contracts@v5.0.0 --no-commit
```

## Build

```bash
forge build
```

## Test

```bash
# Run all tests
forge test

# Run with gas report
forge test --gas-report

# Run with verbosity
forge test -vvv

# Run specific test
forge test --match-test testMint
```

## Deploy to Ethereum Sepolia

1. Create `.env` file:

```bash
PRIVATE_KEY=your_private_key_here
RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
```

2. Deploy:

```bash
forge script script/Deploy.s.sol --rpc-url $RPC_URL --broadcast --verify
```

3. Copy the deployed addresses to the root `.env` file:

```bash
CONSENT_TOKEN_ADDRESS=<address>
SUMMONING_PASS_ADDRESS=<address>
```

## Verify Contracts

If verification didn't work during deployment:

```bash
forge verify-contract <CONTRACT_ADDRESS> src/ConsentToken.sol:ConsentToken --chain base-sepolia

forge verify-contract <CONTRACT_ADDRESS> src/SummoningPass.sol:SummoningPass --chain base-sepolia --constructor-args $(cast abi-encode "constructor(address)" <CONSENT_TOKEN_ADDRESS>)
```

## Contract Addresses

After deployment, the addresses will be displayed and should be added to the root `.env` file for use by the web UI and MCP server.
