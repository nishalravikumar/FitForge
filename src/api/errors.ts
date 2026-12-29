export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export const badRequest = (msg: string) => new ApiError(msg, 400);
export const notFound = (what: string) => new ApiError(`${what} not found`, 404);
