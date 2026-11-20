// This file will be auto-generated from contract ABIs
// For now, we include the minimal ABI needed for the MCP server

export const SummoningPassABI = [
  {
    type: "function",
    name: "isValid",
    stateMutability: "view",
    inputs: [{ name: "passId", type: "uint256" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "getPassDetails",
    stateMutability: "view",
    inputs: [{ name: "passId", type: "uint256" }],
    outputs: [
      { name: "consentTokenId", type: "uint256" },
      { name: "grantee", type: "address" },
      { name: "expiry", type: "uint256" },
      { name: "scopes", type: "string[]" },
      { name: "revoked", type: "bool" },
    ],
  },
] as const;
