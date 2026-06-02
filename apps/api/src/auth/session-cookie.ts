import type { Request } from 'express';
import type { Response } from 'express';

export const sessionCookieName = 'sb_session';
export const spotifyStateCookieName = 'sb_spotify_state';
export const googleStateCookieName = 'sb_google_state';

export function secureCookieOptions(maxAgeMs: number) {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isProduction,
    signed: true,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function setSessionCookie(response: Response, userId: string) {
  response.cookie(sessionCookieName, userId, secureCookieOptions(1000 * 60 * 60 * 24 * 30));
}

export function getSignedSessionUserId(request: Request) {
  const signedCookies = request.signedCookies as Record<string, string | undefined> | undefined;
  return signedCookies?.[sessionCookieName];
}

export function clearSessionCookie(response: Response) {
  response.clearCookie(sessionCookieName, {
    ...secureCookieOptions(0),
    maxAge: undefined,
  });
}
