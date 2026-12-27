import { execFileSync } from "node:child_process";

const IMAGE = process.env.AMFORA_TEST_MINIO_IMAGE || "ghcr.io/solutionmax/amfora:2.4.0";
const ACCESS = "storage-test";
const CODE = `${ACCESS}-${process.pid}`;
const BUCKET = "stored-bytes";
const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8", stdio: "pipe" }).trim();

/** Whether the image with the real store is on this machine. Tests that need it are skipped otherwise. */
export const hasStoreImage = (() => {
  try {
    docker("image", "inspect", IMAGE);
    return true;
  } catch {
    return false;
  }
})();

/**
 * A throw-away store on a free port of this machine, with an empty bucket, and the settings of the
 * server pointed at it. Call it before anything that reads those settings is imported.
 */
export async function startStore() {
  const container = docker(
    ...["run", "--rm", "--detach", "--publish", "127.0.0.1::9000"],
    ...["--env", `MINIO_ROOT_USER=${ACCESS}`, "--env", `MINIO_ROOT_PASSWORD=${CODE}`],
    // The storage server is called silo since 2.6.1 and minio before.
    ...["--entrypoint", "sh", IMAGE, "-c", 'exec "$(command -v silo || command -v minio)" server /data --address :9000']
  );
  const stop = () => docker("rm", "--force", "--volumes", container);
  try {
    const port = docker("port", container, "9000/tcp").split(":").pop()!;
    Object.assign(process.env, {
      ENABLE_S3: "true",
      S3_ENDPOINT: "127.0.0.1",
      S3_PORT: port,
      S3_USE_SSL: "false",
      S3_REGION: "us-east-1",
      S3_ACCESS_KEY: ACCESS,
      S3_SECRET_KEY: CODE,
      S3_BUCKET_NAME: BUCKET,
      S3_FORCE_PATH_STYLE: "true",
    });
    const { CreateBucketCommand, S3Client } = await import("@aws-sdk/client-s3");
    const client = new S3Client({
      endpoint: `http://127.0.0.1:${port}`,
      region: "us-east-1",
      credentials: { accessKeyId: ACCESS, secretAccessKey: CODE },
      forcePathStyle: true,
    });
    for (let tries = 0; ; tries += 1) {
      try {
        await client.send(new CreateBucketCommand({ Bucket: BUCKET }));
        break;
      } catch (error) {
        if (tries > 100) throw error;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }
    client.destroy();
  } catch (error) {
    stop();
    throw error;
  }
  return {
    /**
     * What lies on its disk: whole files and parts of uploads. Not the store's own settings, and not
     * the place where it puts what was deleted, which it clears by itself every five minutes.
     */
    filesOnDisk: () =>
      docker(
        ...["exec", container, "find", `/data/${BUCKET}`, "/data/.minio.sys/multipart", "/data/.minio.sys/tmp"],
        ...["-type", "f", "-not", "-path", "*/tmp/.trash/*"]
      )
        .split("\n")
        .filter(Boolean)
        .sort(),
    stop,
  };
}
