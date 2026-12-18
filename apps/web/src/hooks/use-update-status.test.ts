import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";

import apiInstance from "@/config/api";
import type { CornerNotice, UpdateStatus } from "@/http/endpoints/update";
import { useUpdateStatus } from "./use-update-status";

const AVAILABLE: CornerNotice = { level: "available", version: "2.6.1", dismissId: "update.available.2.6.1" };
const REQUIRED: CornerNotice = { level: "required", version: "2.6.1", dismissId: null };

const statusWith = (notices: CornerNotice[]): UpdateStatus => ({
  currentVersion: "2.6.0",
  latestVersion: "2.6.1",
  notes: "",
  releasedAt: "",
  updateAvailable: true,
  checkedAt: null,
  checkError: null,
  canApply: true,
  applying: false,
  checkEnabled: true,
  level: "available",
  security: null,
  updated: null,
  notices,
});

type Answer = (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>;

const ok = (config: InternalAxiosRequestConfig, data: unknown): AxiosResponse => ({
  data,
  status: 200,
  statusText: "OK",
  headers: {},
  config,
});

const refused = (config: InternalAxiosRequestConfig, status: number, error: string) =>
  Promise.reject(
    new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, {
      ...ok(config, { error }),
      status,
    })
  );

/** An answer the test gives when it wants: `arrived` resolves, with the function that answers, once the request is there. */
function held(data: unknown): { answer: Answer; arrived: Promise<() => void> } {
  let arrive: (release: () => void) => void = () => undefined;
  const arrived = new Promise<() => void>((resolve) => (arrive = resolve));
  const answer: Answer = (config) => new Promise((resolve) => arrive(() => resolve(ok(config, data))));
  return { answer, arrived };
}

/** Every request of the store goes to these instead of a server. */
function answerWith(answers: { get: Answer; post: Answer }) {
  apiInstance.defaults.adapter = (config) => (config.method === "post" ? answers.post(config) : answers.get(config));
}

const originalAdapter = apiInstance.defaults.adapter;
afterEach(() => {
  apiInstance.defaults.adapter = originalAdapter;
  useUpdateStatus.setState({ status: null, closed: [] });
});

test("a status read on its way while a notice is closed does not bring it back", async () => {
  const read = held(statusWith([AVAILABLE]));
  answerWith({ get: read.answer, post: async (config) => ok(config, { id: AVAILABLE.dismissId }) });

  // A read starts before the click, the close goes through, then the old read lands.
  const reading = useUpdateStatus.getState().load();
  const answerRead = await read.arrived;
  await useUpdateStatus.getState().dismiss(AVAILABLE.dismissId!);
  answerRead();
  await reading;

  assert.deepEqual(useUpdateStatus.getState().status?.notices, []);
});

test("a closed notice is gone at once, a required one never leaves", async () => {
  useUpdateStatus.setState({ status: statusWith([AVAILABLE, REQUIRED]) });
  const close = held({ id: AVAILABLE.dismissId });
  answerWith({ get: async (config) => ok(config, statusWith([REQUIRED])), post: close.answer });

  const closing = useUpdateStatus.getState().dismiss(AVAILABLE.dismissId!);
  assert.deepEqual(useUpdateStatus.getState().status?.notices, [REQUIRED], "before the server answers");
  (await close.arrived)();
  await closing;

  assert.deepEqual(useUpdateStatus.getState().closed, [AVAILABLE.dismissId]);
});

test("when the server refuses, the notice comes back and the error reaches the caller", async () => {
  useUpdateStatus.setState({ status: statusWith([AVAILABLE]) });
  answerWith({
    get: async (config) => ok(config, statusWith([AVAILABLE])),
    post: (config) => refused(config, 400, "This notice is not shown right now."),
  });

  await assert.rejects(useUpdateStatus.getState().dismiss(AVAILABLE.dismissId!), (error: unknown) => {
    assert.ok(error instanceof AxiosError);
    assert.equal(error.response?.status, 400);
    return true;
  });
  assert.deepEqual(useUpdateStatus.getState().closed, []);

  // The read the refusal started; asking again joins it.
  await useUpdateStatus.getState().load();
  assert.deepEqual(useUpdateStatus.getState().status?.notices, [AVAILABLE]);
});
