---
inclusion: fileMatch
fileMatchPattern: "contracts/**"
---

# Contracts Security Guidelines

## Security Patterns

- **Checks-Effects-Interactions**: Always follow the CEI pattern. Update state before external calls.
- **Custom Errors**: Use custom errors instead of revert strings for gas efficiency and better error handling.
- **No Upgradeable Proxies**: Contracts are immutable. No proxy patterns.
- **Comprehensive Testing**: Every external function must have at least one test.
- **NatSpec Documentation**: All public functions require complete NatSpec comments (@notice, @param, @return, @dev where relevant).

## Additional Requirements

- Reentrancy guards where appropriate
- Input validation on all external/public functions
- Events for all state changes
- No delegatecall to untrusted contracts
- Careful handling of timestamp-dependent logic
- Access control where needed (Ownable, AccessControl)
