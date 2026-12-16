/* global jest */
// AsyncStorage has no native module under Jest.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Tests never touch the network: a fake Supabase client with a signed-out session.
// Tests that need data mock the hooks in `@/data` instead.
jest.mock('./src/data/supabase', () => {
  const offline = () => Promise.reject(new Error('Supabase is not available in tests'));
  const client = {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signUp: offline,
      signInWithPassword: offline,
      signInWithOtp: offline,
      verifyOtp: offline,
      signOut: () => Promise.resolve({ error: null }),
    },
    from: () => {
      throw new Error('Supabase is not available in tests');
    },
    rpc: offline,
  };
  return { getSupabase: () => client };
});
