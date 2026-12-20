// libraries
import { Controller, Get, INestApplication, Injectable } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

// config
import { applyApiVersioning } from './api-versioning.config';

@Injectable()
class GreetingService {
  greet(): string {
    return 'hello';
  }
}

// Written like any existing controller: no version, so it is v1.
@Controller('greeting')
class GreetingController {
  constructor(private readonly greetingService: GreetingService) {}

  @Get()
  get(): { text: string } {
    return { text: this.greetingService.greet() };
  }
}

// The breaking change: same route, other answer, declared as version 2 and sharing the same service.
@Controller({ path: 'greeting', version: '2' })
class GreetingV2Controller {
  constructor(private readonly greetingService: GreetingService) {}

  @Get()
  get(): { message: string; language: string } {
    return { message: this.greetingService.greet(), language: 'en' };
  }
}

describe('API versioning', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GreetingController, GreetingV2Controller],
      providers: [GreetingService],
    }).compile();
    app = moduleRef.createNestApplication();
    applyApiVersioning(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps a controller without a version at /api/v1', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/v1/greeting')
      .expect(200);

    expect(response.body).toEqual({ text: 'hello' });
  });

  it('serves a controller declared as version 2 at /api/v2, next to v1', async () => {
    const response = await request(app.getHttpServer() as App)
      .get('/api/v2/greeting')
      .expect(200);

    expect(response.body).toEqual({ message: 'hello', language: 'en' });
  });

  it('does not answer at the old unversioned or doubled prefixes', async () => {
    await request(app.getHttpServer() as App)
      .get('/api/greeting')
      .expect(404);
    await request(app.getHttpServer() as App)
      .get('/api/v1/v2/greeting')
      .expect(404);
  });

  it('lists each version under its own path in the OpenAPI document', () => {
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());

    expect(Object.keys(document.paths).sort()).toEqual(['/api/v1/greeting', '/api/v2/greeting']);
  });
});
