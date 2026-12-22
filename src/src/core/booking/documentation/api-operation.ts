export const API_OPERATION = {
  LIST: { summary: 'List', description: 'Returns the records the caller may see.' },
  CREATE: { summary: 'Create', description: 'Creates a record.' },
  UPDATE: { summary: 'Update', description: 'Replaces the data of a record.' },
  CANCEL: { summary: 'Cancel', description: 'Cancels a pending or approved reservation.' },
  APPROVE: { summary: 'Approve', description: 'Approves a pending reservation.' },
  REJECT: { summary: 'Reject', description: 'Rejects a pending reservation.' },
  REMOVE: { summary: 'Delete', description: 'Soft-deletes a record.' },
};
