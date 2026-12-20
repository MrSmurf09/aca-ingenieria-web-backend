// libraries
import http from 'node:http';
import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

// Lets the test decide when the slow request ends.
let releaseSlowRequest: () => void = () => undefined;

@Controller()
class SlowController {
  @Get('slow')
  async slow(): Promise<{ done: true }> {
    await new Promise<void>((resolve) => {
      releaseSlowRequest = resolve;
    });
    return { done: true };
  }
}

@Module({ controllers: [SlowController] })
class SlowModule {}

const get = (port: number) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    http
      .get({ port, path: '/slow', agent: false }, (response) => {
        let body = '';
        response.on('data', (chunk: Buffer) => (body += chunk.toString()));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
      })
      .on('error', reject);
  });

// AC9: closing the app (what a SIGTERM does after the drain delay) lets a request already running finish.
describe('Graceful shutdown drain', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [SlowModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
  });

  it('completes an in-flight request with 200 while the app closes', async () => {
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    const inFlight = get(port);
    await new Promise((resolve) => setTimeout(resolve, 50));

    const closing = app.close();
    releaseSlowRequest();

    await expect(inFlight).resolves.toEqual({ status: 200, body: '{"done":true}' });
    await closing;
  });
});
