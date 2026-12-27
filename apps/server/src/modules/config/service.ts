import { prisma } from "../../shared/prisma";
import { settingInUse } from "./settings";

/** What "no limit" for one file is for the code that compares sizes. */
export const NO_FILE_LIMIT = String(Number.MAX_SAFE_INTEGER);

export class ConfigService {
  /** The value that counts, see settingInUse. For maxFileSize "no limit" is a size no file reaches. */
  async getValue(key: string): Promise<string> {
    const config = await prisma.appConfig.findUnique({
      where: { key },
    });

    if (!config) {
      throw new Error(`Configuration ${key} not found`);
    }

    const value = settingInUse(key, config.value);
    return key === "maxFileSize" && value === "0" ? NO_FILE_LIMIT : value;
  }

  /** What to reserve for an upload that does not say its size: the most one file may be, nothing when there is no limit. */
  async unknownFileSize(): Promise<bigint> {
    const limit = await this.getValue("maxFileSize");
    return limit === NO_FILE_LIMIT ? 0n : BigInt(limit);
  }

  async setValue(key: string, value: string): Promise<void> {
    await prisma.appConfig.update({
      where: { key },
      data: { value },
    });
  }

  async validatePasswordAuthDisable(): Promise<boolean> {
    const enabledProviders = await prisma.authProvider.findMany({
      where: { enabled: true },
    });

    return enabledProviders.length > 0;
  }

  async validateAllProvidersDisable(): Promise<boolean> {
    const passwordAuthEnabled = await this.getValue("passwordAuthEnabled");
    return passwordAuthEnabled === "true";
  }

  async getGroupConfigs(group: string) {
    const configs = await prisma.appConfig.findMany({
      where: { group },
    });

    return configs.reduce((acc, curr) => {
      let value: any = curr.value;

      switch (curr.type) {
        case "number":
          value = Number(value);
          break;
        case "boolean":
          value = value === "true";
          break;
        case "json":
          value = JSON.parse(value);
          break;
        case "bigint":
          value = BigInt(value);
          break;
      }

      return { ...acc, [curr.key]: value };
    }, {});
  }
}
