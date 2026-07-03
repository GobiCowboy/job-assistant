import type { RuntimeStats } from '../models/job';

export const MESSAGE_TYPE = {
  PING: 'ping',
  GET_RUNTIME_STATE: 'get_runtime_state'
} as const;

export interface PingRequest {
  type: typeof MESSAGE_TYPE.PING;
}

export interface RuntimeStateRequest {
  type: typeof MESSAGE_TYPE.GET_RUNTIME_STATE;
}

export type RuntimeRequest = PingRequest | RuntimeStateRequest;

export interface PingResponse {
  ok: true;
  source: 'background';
}

export interface RuntimeStateResponse {
  ok: true;
  autoHoverEnabled: boolean;
  stats: RuntimeStats;
}

export type RuntimeResponse = PingResponse | RuntimeStateResponse;

