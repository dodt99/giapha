import { createApp } from './app';
import { betterAuthProvider } from './auth';
import { scheduledBackup } from './scheduled';

const app = createApp({ auth: betterAuthProvider });

export default {
  fetch: app.fetch,
  async scheduled(controller, env) {
    await scheduledBackup(env, new Date(controller.scheduledTime));
  },
} satisfies ExportedHandler<Env>;
