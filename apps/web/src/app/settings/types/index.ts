export type GroupFormData = {
  configs: Record<string, string | number>;
};

export type ConfigType = "text" | "number" | "boolean" | "bigint";

export type Config = {
  key: string;
  value: string;
  group: string;
  description?: string;
  type: ConfigType;
  /** The server configuration forces this value (an environment variable): shown, not editable. */
  lockedByServer?: boolean;
  /** What the server takes for a number setting. */
  min?: number;
  max?: number;
};
