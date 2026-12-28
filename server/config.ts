import { z } from "zod";
const config = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  COOKIE_SECRET: z.string().trim().min(32),
  ORIGIN: z
    .url({ protocol: /^https?$/ })
    .refine((value) => URL.parse(value)?.origin === value),
});
/** Parse the environment before opening any sockets. */
export function loadConfig(env: NodeJS.ProcessEnv): z.infer<typeof config> {
  return config.parse(env);
}
