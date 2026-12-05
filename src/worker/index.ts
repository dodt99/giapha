import { createApp } from './app';
import { betterAuthProvider } from './auth';

export default createApp({ auth: betterAuthProvider });
