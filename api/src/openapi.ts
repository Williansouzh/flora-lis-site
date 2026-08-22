import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import type {
  OperationObject,
  PathItemObject,
  ReferenceObject,
  ResponseObject,
  SchemaObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { API_CURRENT_VERSION } from './common/api-contract';
import { ERROR_CODES } from './common/errors/error-codes';

const HTTP_METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
] as const;

const RESPONSE_META_SCHEMA: SchemaObject = {
  type: 'object',
  required: ['timestamp', 'version'],
  properties: {
    requestId: {
      type: 'string',
      description: 'Identificador de correlação da requisição, quando disponível.',
    },
    timestamp: { type: 'string', format: 'date-time' },
    version: { type: 'string', enum: [API_CURRENT_VERSION] },
  },
};

const ERROR_SCHEMA: SchemaObject = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: {
      type: 'string',
      enum: [...ERROR_CODES],
      description:
        'CONTRATO. Código estável e legível por máquina — ramifique sobre ' +
        'este campo. Novos códigos podem ser acrescentados dentro da mesma ' +
        'versão da API; trate um código desconhecido como erro genérico do ' +
        'status HTTP correspondente.',
    },
    message: {
      type: 'string',
      description:
        'NÃO É CONTRATO. Mensagem em pt-BR para diagnóstico e log, e para ' +
        'servir de fallback quando o cliente ainda não traduz o código. ' +
        'Pode mudar a qualquer momento SEM versionamento da API — não ' +
        'compare, não ramifique e não faça parsing deste texto.',
    },
    params: {
      type: 'object',
      additionalProperties: true,
      description:
        'Valores para o cliente interpolar na tradução do código ' +
        '(ex.: { expiresAt } em COUPON_EXPIRED).',
    },
    issues: {
      type: 'array',
      description:
        'Detalhes de validação, presentes em VALIDATION_FAILED. Cada item ' +
        'traz o campo e a constraint violada — sem prosa, para o cliente ' +
        'traduzir.',
      items: {
        type: 'object',
        required: ['field', 'constraint'],
        properties: {
          field: { type: 'string' },
          constraint: { type: 'string' },
          params: { type: 'object', additionalProperties: true },
        },
      },
    },
  },
};

function isReference(
  value: ResponseObject | ReferenceObject,
): value is ReferenceObject {
  return '$ref' in value;
}

function envelopeSchema(
  dataSchema: SchemaObject | ReferenceObject = {},
): SchemaObject {
  return {
    type: 'object',
    required: ['data', 'meta'],
    properties: {
      data: dataSchema,
      meta: { $ref: '#/components/schemas/ApiResponseMeta' },
    },
  };
}

function documentsCsv(path: string, response: ResponseObject): boolean {
  return (
    path.endsWith('/orders/export/csv') ||
    Object.keys(response.content ?? {}).some((type) => type.includes('text/csv'))
  );
}

function applyResponseContract(
  path: string,
  operation: OperationObject,
): void {
  for (const [status, response] of Object.entries(operation.responses)) {
    if (
      !response ||
      !/^[23]\d\d$/.test(status) ||
      status === '204' ||
      isReference(response) ||
      documentsCsv(path, response)
    ) {
      continue;
    }

    const json = response.content?.['application/json'];
    if (json) {
      json.schema = envelopeSchema(json.schema);
      continue;
    }

    if (!response.content || Object.keys(response.content).length === 0) {
      response.content = {
        'application/json': {
          schema: envelopeSchema(),
        },
      };
    }
  }

  operation.responses.default ??= {
    $ref: '#/components/responses/ApiErrorResponse',
  };
}

function applyContracts(path: string, item: PathItemObject): void {
  for (const method of HTTP_METHODS) {
    const operation = item[method];
    if (operation) {
      // O scanner encontra a mesma action na rota v1 e na rota neutra de
      // compatibilidade e acrescenta "[0]" ao operationId. Como o contrato
      // exportado contém apenas v1, o sufixo não agrega informação.
      operation.operationId = operation.operationId?.replace(/\[\d+]$/, '');
      applyResponseContract(path, operation);
    }
  }
}

/**
 * Produz o contrato público e estável da API v1. O Nest mantém as rotas
 * legadas ativas durante a janela de migração, mas elas não entram neste
 * documento para impedir que novos consumidores sejam gerados contra `/api/*`.
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Flora & Lis — API v1')
    .setDescription(
      'Contrato público da API da plataforma Flora & Lis. Respostas JSON de sucesso usam { data, meta }; erros usam { error, meta }.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controllerKey, methodKey) =>
      `${controllerKey.replace(/Controller$/, '')}_${methodKey}`,
  });

  document.paths = Object.fromEntries(
    Object.entries(document.paths)
      .filter(([path]) => path === '/api/v1' || path.startsWith('/api/v1/'))
      .map(([path, item]) => {
        applyContracts(path, item);
        return [path, item];
      }),
  );

  document.servers = [{ url: '/', description: 'Mesma origem' }];
  document.components ??= {};
  document.components.schemas = {
    ...(document.components.schemas ?? {}),
    ApiResponseMeta: RESPONSE_META_SCHEMA,
    ApiError: ERROR_SCHEMA,
    ApiErrorEnvelope: {
      type: 'object',
      required: ['error', 'meta'],
      properties: {
        error: { $ref: '#/components/schemas/ApiError' },
        meta: { $ref: '#/components/schemas/ApiResponseMeta' },
      },
    },
  };
  document.components.responses = {
    ...(document.components.responses ?? {}),
    ApiErrorResponse: {
      description: 'Erro padronizado da API.',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ApiErrorEnvelope' },
        },
      },
    },
  };

  return document;
}
