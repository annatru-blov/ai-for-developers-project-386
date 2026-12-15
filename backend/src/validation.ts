import type { FastifyError, FastifyInstance, FastifyServerOptions } from "fastify";
import openapi from "./api/openapi.gen.json" with { type: "json" };
import type { components } from "./api/schema.gen.ts";

type ValidationError = components["schemas"]["ValidationError"];
type FieldError = components["schemas"]["FieldError"];
type SchemaName = keyof typeof openapi.components.schemas;

const openapiId = "openapi";

/** Ajv options for request validation: the body is JSON, so types are never coerced. */
export const ajvOptions: FastifyServerOptions["ajv"] = {
  customOptions: {
    removeAdditional: "all",
    coerceTypes: false,
    allErrors: true,
  },
  plugins: [
    (ajv) => {
      // The contract's schemas sit under `components` of the OpenAPI document.
      ajv.addKeyword({ keyword: "components" });
      return ajv;
    },
  ],
};

/** JSON Schema of a contract model, for a route's `schema.body`. */
export function contractSchema(name: SchemaName) {
  return { $ref: `${openapiId}#/components/schemas/${name}` };
}

/**
 * Registers the contract's schemas and makes every request error answer with `ValidationError`:
 * schema violations list their fields, broken JSON and a wrong Content-Type give empty `fields`.
 */
export function registerValidation(app: FastifyInstance) {
  app.addSchema({ $id: openapiId, components: openapi.components });

  app.setErrorHandler((error: FastifyError, _request, reply) => {
    if (error.validation) {
      return reply.code(400).send(validationError(fieldErrors(error.validation)));
    }
    if (error.code?.startsWith("FST_ERR_CTP_")) {
      return reply.code(400).send(validationError([]));
    }
    return reply.send(error);
  });
}

/** Trims string fields of a JSON object body before validation. */
export function trimStrings(body: unknown) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return body;
  return Object.fromEntries(
    Object.entries(body).map(([key, value]) => [
      key,
      typeof value === "string" ? value.trim() : value,
    ]),
  );
}

function validationError(fields: FieldError[]): ValidationError {
  return { code: "validation_error", message: "Проверьте данные запроса", fields };
}

type AjvError = NonNullable<FastifyError["validation"]>[number];

/** One error per field, the first Ajv reports: a fractional number also fails `int32`. */
function fieldErrors(errors: AjvError[]): FieldError[] {
  const byField = new Map<string, FieldError>();
  for (const error of errors.flatMap(fieldError)) {
    if (!byField.has(error.field)) byField.set(error.field, error);
  }
  return [...byField.values()];
}

function fieldError(error: AjvError): FieldError[] {
  const field =
    error.keyword === "required"
      ? String(error.params.missingProperty)
      : error.instancePath.split("/")[1];
  if (!field) return [];
  return [{ field, message: fieldMessage(error) }];
}

function fieldMessage({ keyword, params, message }: AjvError): string {
  const limit = Number(params.limit);
  switch (keyword) {
    case "required":
      return "Обязательное поле";
    case "minLength":
      return limit === 1 ? "Обязательное поле" : `Не короче ${limit} символов`;
    case "maxLength":
      return `Не длиннее ${limit} символов`;
    case "minimum":
      return `Не меньше ${limit}`;
    case "maximum":
      return `Не больше ${limit}`;
    case "type":
      return params.type === "integer"
        ? "Должно быть целым числом"
        : `Неверный тип: ${params.type}`;
    case "format":
      return params.format === "email" ? "Неверный формат email" : "Неверный формат";
    default:
      return message ?? "Неверное значение";
  }
}
