export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly code: string = 'error',
  ) {
    super(message);
  }
}

export const badRequest = (message: string, code = 'bad_request') => new HttpError(400, message, code);
export const unauthorized = (message = 'Требуется авторизация', code = 'unauthorized') =>
  new HttpError(401, message, code);
export const forbidden = (message = 'Недостаточно прав', code = 'forbidden') => new HttpError(403, message, code);
export const notFound = (message = 'Не найдено', code = 'not_found') => new HttpError(404, message, code);
export const conflict = (message: string, code = 'conflict') => new HttpError(409, message, code);
export const unavailable = (message: string, code = 'unavailable') => new HttpError(503, message, code);
