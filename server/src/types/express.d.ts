export {};

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth. The id is enough for optionalAuth routes. */
      auth?: {
        id: string;
        name?: string;
        email?: string;
      };
    }
  }
}
