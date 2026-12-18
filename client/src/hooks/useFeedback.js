import { useCallback, useState } from 'react';
import { extractErrorMessage, isConflictError } from '../services/api.js';

export function useFeedback() {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clear = useCallback(() => {
    setError('');
    setSuccess('');
  }, []);

  const showError = useCallback((err, fallback) => {
    setSuccess('');
    const msg = typeof err === 'string' ? err : extractErrorMessage(err, fallback);
    const prefix = isConflictError(err) ? 'Conflict (409) — ' : '';
    setError(`${prefix}${msg}`);
  }, []);

  const showSuccess = useCallback((msg) => {
    setError('');
    setSuccess(msg);
  }, []);

  return { error, success, clear, showError, showSuccess };
}
