/**
 * Database Configuration Module
 *
 * Re-exports database-specific configuration with proper typing.
 * Supports both TCP connections and Unix socket connections for
 * internal container communication.
 */

import { config } from './index.js';

export interface DatabaseConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  /** Unix socket path when host starts with '/' */
  socketPath: string | undefined;
}

export const databaseConfig: DatabaseConfig = {
  host: config.database.host,
  port: config.database.port,
  name: config.database.name,
  user: config.database.user,
  password: config.database.password,
  socketPath: config.database.socketPath,
};

/**
 * Determines if the database connection should use Unix sockets.
 * Unix sockets provide lower latency for same-machine connections.
 */
export function isUnixSocketConnection(): boolean {
  return databaseConfig.socketPath !== undefined;
}

/**
 * Returns connection string suitable for debugging (password redacted).
 */
export function getConnectionInfo(): string {
  if (isUnixSocketConnection()) {
    return `postgresql://${databaseConfig.user}:***@${databaseConfig.socketPath}/${databaseConfig.name}`;
  }
  return `postgresql://${databaseConfig.user}:***@${databaseConfig.host}:${databaseConfig.port}/${databaseConfig.name}`;
}
