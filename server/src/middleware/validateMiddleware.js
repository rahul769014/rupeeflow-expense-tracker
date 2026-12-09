/**
 * Validates incoming request body, params, and query against Zod schemas.
 * Attaches parsed payloads to req.validated and updates req.body when body schema is supplied.
 * @param {{ body?: import('zod').ZodTypeAny, params?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny }} schemas
 */
export function validateRequest(schemas) {
  return (req, _res, next) => {
    try {
      const validated = {};

      if (schemas.params) {
        validated.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        validated.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        validated.body = schemas.body.parse(req.body);
        req.body = validated.body;
      }

      req.validated = validated;
      next();
    } catch (err) {
      next(err);
    }
  };
}
