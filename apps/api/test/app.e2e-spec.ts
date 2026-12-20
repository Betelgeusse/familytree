import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

// Requiere la base de datos: corre con `docker compose exec api pnpm test:e2e`.
describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health', () => {
    return request(app.getHttpServer()).get('/api/health').expect(200).expect({ status: 'ok', db: 'ok' });
  });

  it('GET /api/auth/me sin sesión → 401', () => {
    return request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('dev-login abre sesión y /me la reconoce', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/dev-login').send({ email: 'e2e@example.com', name: 'E2E' }).expect(200);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.email).toBe('e2e@example.com');
    await agent.post('/api/auth/logout').expect(204);
  });
});
