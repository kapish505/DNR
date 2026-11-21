/**
 * Map contract custom errors to human-readable messages
 */

export const ERROR_MESSAGES: Record<string, string> = {
  // ConsentToken errors
  TokenLocked: 'This consent is still active and cannot be transferred',
  UnauthorizedHeir: 'Only designated heirs can perform this action',
  HeartbeatNotMissed: 'Heartbeat is still current. Death cannot be attested yet.',
  AlreadyAttestedByThisHeir: 'You have already submitted your attestation for this death',
  TokenNotAlive: 'This consent token is no longer in ALIVE state',
  TokenNotDeceased: 'This consent token has not been marked as DECEASED',
  OnlyOwnerCanHeartbeat: 'Only the token owner can send a heartbeat',
  InvalidHeirThreshold: 'Heir threshold must be between 1 and the number of heirs',
  InvalidExpiry: 'Expiry must be in the future',
  EmptyScopes: 'At least one scope must be specified',

  // SummoningPass errors
  ConsentRulesViolated: 'The requested parameters violate the consent rules',
  PassNonTransferable: 'Summoning passes cannot be transferred',
  PassDoesNotExist: 'This summoning pass does not exist',

  // Generic
  UserRejectedRequest: 'Transaction was cancelled',
  InsufficientFunds: 'Insufficient ETH balance for this transaction',
}

export function formatError(error: any): string {
  // Extract error name from error object
  if (error?.name && ERROR_MESSAGES[error.name]) {
    return ERROR_MESSAGES[error.name]
  }

  // Check error message
  if (error?.message) {
    for (const [key, message] of Object.entries(ERROR_MESSAGES)) {
      if (error.message.includes(key)) {
        return message
      }
    }
  }

  // Fallback
  return error?.message || 'Transaction failed. Please try again.'
}
