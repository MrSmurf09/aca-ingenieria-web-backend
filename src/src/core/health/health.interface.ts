// libraries
import { ApiProperty } from '@nestjs/swagger';

export class HealthResponse {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';
}

export class ReadyResponse {
  @ApiProperty({ example: 'ready' })
  status!: 'ready';

  @ApiProperty({ example: 'up', description: 'Whether the database connection is working.' })
  database!: 'up';

  @ApiProperty({ example: 'up', description: 'Whether Redis (queues and cache) answers PING.' })
  redis!: 'up';
}

export class UnavailableResponse {
  @ApiProperty({
    example: 'unavailable',
    enum: ['unavailable', 'shutting-down'],
    description: '`shutting-down` while the app drains requests before stopping.',
  })
  status!: 'unavailable' | 'shutting-down';

  @ApiProperty({
    example: 'down',
    description: 'Whether the database connection is working (`up`/`down`).',
    required: false,
  })
  database?: 'up' | 'down';

  @ApiProperty({ example: 'down', description: 'Whether Redis answers PING.', required: false })
  redis?: 'up' | 'down';
}
