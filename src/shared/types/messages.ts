import type { CaptureDebugState, Job, ObservedCapture, RuntimeStats } from '../models/job';

export const MESSAGE_TYPE = {
  PING: 'ping',
  GET_RUNTIME_STATE: 'get_runtime_state',
  GET_JOBS: 'get_jobs',
  RAW_CAPTURE_OBSERVED: 'raw_capture_observed'
} as const;

export interface PingRequest {
  type: typeof MESSAGE_TYPE.PING;
}

export interface RuntimeStateRequest {
  type: typeof MESSAGE_TYPE.GET_RUNTIME_STATE;
}

export interface JobsRequest {
  type: typeof MESSAGE_TYPE.GET_JOBS;
}

export interface RawCaptureObservedRequest {
  type: typeof MESSAGE_TYPE.RAW_CAPTURE_OBSERVED;
  payload: ObservedCapture;
}

export type RuntimeRequest = PingRequest | RuntimeStateRequest | JobsRequest | RawCaptureObservedRequest;

export interface PingResponse {
  ok: true;
  source: 'background';
}

export interface RuntimeStateResponse {
  ok: true;
  autoHoverEnabled: boolean;
  stats: RuntimeStats;
  debug: CaptureDebugState;
}

export interface JobsResponse {
  ok: true;
  jobs: Job[];
}

export interface CaptureObservedResponse {
  ok: true;
  accepted: boolean;
}

export type RuntimeResponse = PingResponse | RuntimeStateResponse | JobsResponse | CaptureObservedResponse;
