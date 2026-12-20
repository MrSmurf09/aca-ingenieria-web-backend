import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as path from 'path';

const isCompiled = path.extname(__filename) === '.js';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.HOST_DB || 'localhost',
  port: Number(process.env.PORT_DB) || 5432,
  username: process.env.USER_NAME_DB || 'root',
  password: process.env.PASSWORD_DB || 'root',
  database: process.env.NAME_DB || 'base_db',
  entities: [path.resolve(__dirname, '..', '..', 'repositories', '**', 'entities', '*.entity.{ts,js}')],
  migrations: [path.resolve(__dirname, '..', '..', 'infrastructure', '**', 'migrations', isCompiled ? '*.js' : '*.ts')],
});
