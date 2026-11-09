export type OAuthAccountTokens = {
  access_token?: string | null
  refresh_token?: string | null
  id_token?: string | null
}

/** Google is used for authentication only; these bearer credentials are not needed after profile mapping. */
export function omitPersistedOAuthTokens<T extends OAuthAccountTokens>(account: T): T {
  return {
    ...account,
    access_token: null,
    refresh_token: null,
    id_token: null,
  } as T
}
