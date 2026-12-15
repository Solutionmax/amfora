import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { useTestDatabase } from "../../../test-support/test-db";

const database = useTestDatabase();

let prisma: typeof import("../../shared/prisma").prisma;
let service: import("./service").AppService;

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  const { AppService } = await import("./service");
  service = new AppService();
});

after(async () => {
  delete process.env.APP_URL;
  await prisma?.$disconnect();
  database.cleanup();
});

const serverUrl = async () => (await service.getAllConfigs()).find((config) => config.key === "serverUrl");

test("settings show the address the server is installed on, not the stored placeholder", async () => {
  process.env.APP_URL = "https://share.example.test/";
  const config = await serverUrl();
  assert.equal(config?.value, "https://share.example.test");
  assert.equal(config?.lockedByServer, true);
});

test("without an installed address the settings leave it to the page to fill in", async () => {
  delete process.env.APP_URL;
  const config = await serverUrl();
  assert.equal(config?.value, "");
});
