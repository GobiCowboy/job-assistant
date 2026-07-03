import type { CaptureDebugState, Job, ObservedCapture, RuntimeStats } from '../models/job';

export const MESSAGE_TYPE = {
  PING: 'ping',
  GET_RUNTIME_STATE: 'get_runtime_state',
  GET_JOBS: 'get_jobs',
  CLEAR_ALL_DATA: 'clear_all_data',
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

export interface ClearAllDataRequest {
  type: typeof MESSAGE_TYPE.CLEAR_ALL_DATA;
}

export interface RawCaptureObservedRequest {
  type: typeof MESSAGE_TYPE.RAW_CAPTURE_OBSERVED;
  payload: ObservedCapture;
}

export type RuntimeRequest =
  | PingRequest
  | RuntimeStateRequest
  | JobsRequest
  | ClearAllDataRequest
  | RawCaptureObservedRequest;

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

export interface ClearAllDataResponse {
  ok: true;
  cleared: true;
}

export type RuntimeResponse =
  | PingResponse
  | RuntimeStateResponse
  | JobsResponse
  | CaptureObservedResponse
  | ClearAllDataResponse;
