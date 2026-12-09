import { FunctionsFetchError } from '@supabase/supabase-js';

import { mapInvokeError } from '@/services/onlineApi';

describe('mapInvokeError', () => {
  it('maps a network failure to room.offline', () => {
    expect(mapInvokeError(new FunctionsFetchError(new TypeError('Failed to fetch')))).toBe('room.offline');
    expect(mapInvokeError(new TypeError('Network request failed'))).toBe('room.offline');
  });

  it('maps other failures to room.badRequest', () => {
    expect(mapInvokeError(new Error('boom'))).toBe('room.badRequest');
  });
});
