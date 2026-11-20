// This file will be auto-generated from contract ABIs
// For now, we include the minimal ABI needed for the MCP server

export const ConsentTokenABI = [
  {
    type: "function",
    name: "getConsentRules",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "scopes", type: "string[]" },
      { name: "audience", type: "uint8" },
      { name: "purpose", type: "uint8" },
      { name: "expiry", type: "uint256" },
      { name: "state", type: "uint8" },
    ],
  },
  {
    type: "function",
    name: "getHeartbeatConfig",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "lastHeartbeat", type: "uint256" },
      { name: "interval", type: "uint256" },
      { name: "heirs", type: "address[]" },
      { name: "heirThreshold", type: "uint256" },
      { name: "attestationCount", type: "uint256" },
    ],
  },
] as const;
