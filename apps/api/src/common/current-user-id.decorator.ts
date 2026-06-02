import { UnauthorizedException, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { getSignedSessionUserId } from '../auth/session-cookie';

export const CurrentUserId = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<Request>();
  const sessionUserId = getSignedSessionUserId(request);
  if (sessionUserId) {
    return sessionUserId;
  }

  if (process.env.ALLOW_DEMO_AUTH === 'true' || process.env.NODE_ENV !== 'production') {
    const headerUserId = request.header('x-user-id');
    if (headerUserId) {
      return headerUserId;
    }
  }

  throw new UnauthorizedException('Authentication required');
});
